import { createHash } from 'crypto';
import { woocommerceApi } from '@/lib/woocommerce/client';
import { getStripeClient } from '@/lib/stripe/client';
import { getRedisClient } from '@/lib/redis';
import { invalidateCustomerOrdersCache } from '@/features/account/services/orders';
import { getCheckoutSession, updateCheckoutSession } from './session';

/** What the order confirmation page knows about an order; the key / client secret prove the caller placed it. */
export type GuestOrderProof = {
  orderId?: string;
  orderKey?: string;
  stripeIntentId?: string;
  stripeClientSecret?: string;
};

type LinkableOrder = {
  id: number;
  order_key: string;
  customer_id: number;
  meta_data?: Array<{ key: string; value: unknown }>;
};

/** Assigns an unowned order to the customer. True when the customer owns the order afterwards. */
async function assignOrder(order: LinkableOrder, customerId: number): Promise<boolean> {
  const owner = Number(order.customer_id);
  if (owner !== 0) return owner === customerId;

  await woocommerceApi.request(`orders/${order.id}`, {
    method: 'PUT',
    body: { customer_id: customerId },
  });
  await invalidateCustomerOrdersCache(customerId);
  return true;
}

/**
 * Links a guest order to a customer, if the proof checks out and nobody else owns the order.
 * Never throws: failing to link must not stop the customer from signing in.
 */
export async function linkGuestOrder(
  customerId: number,
  customerEmail: string,
  { orderId, orderKey, stripeIntentId, stripeClientSecret }: GuestOrderProof,
): Promise<boolean> {
  let linked = false;

  if (orderId && orderKey) {
    try {
      const order = await woocommerceApi.request<LinkableOrder>(
        `orders/${encodeURIComponent(orderId)}`,
        { revalidate: false },
      );
      if (order?.order_key === orderKey) linked = await assignOrder(order, customerId);
    } catch (err) {
      console.error('Failed to link order to customer:', err);
    }
  }

  // The payment can finish before its WooCommerce order exists, so also link through Stripe.
  if (!linked && stripeIntentId && stripeClientSecret) {
    try {
      const intent = await getStripeClient().paymentIntents.retrieve(stripeIntentId);
      if (intent.client_secret !== stripeClientSecret) return linked;

      const checkoutSessionId = intent.metadata?.checkoutSessionId;
      if (checkoutSessionId) {
        const session = await getCheckoutSession(checkoutSessionId);
        if (session && !Number(session.customerId)) {
          await updateCheckoutSession(checkoutSessionId, { customerId });
          // An order created from now on is assigned to this customer.
          linked = !session.orderId;
        }
      }

      // The account email can differ from the one used at checkout.
      const emails = new Set(
        [customerEmail, intent.receipt_email].map((e) => e?.trim().toLowerCase()).filter((e): e is string => !!e),
      );
      for (const email of emails) {
        const orders = await woocommerceApi.request<LinkableOrder[]>(
          `orders?search=${encodeURIComponent(email)}`,
          { revalidate: false },
        );
        const order = orders.find((o) =>
          o.meta_data?.some((m) => m.key === '_stripe_intent_id' && m.value === stripeIntentId),
        );
        if (order) return await assignOrder(order, customerId);
      }
    } catch (err) {
      console.error('Failed to link Stripe order to customer:', err);
    }
  }

  return linked;
}

// --- Orders waiting for a password reset ---
// The reset email may be opened in another tab or on another device, so the order is remembered
// on the server against the email address, for as long as a WordPress reset link is valid.

const PENDING_TTL_SECONDS = 24 * 60 * 60;

function pendingKey(email: string) {
  return `checkout:pending-order-link:${createHash('sha256').update(email.trim().toLowerCase()).digest('hex')}`;
}

/** Remembers an order so it is linked when the owner of `email` next signs in or resets their password. */
export async function savePendingOrderLink(email: string, proof: GuestOrderProof): Promise<boolean> {
  const field = proof.orderId && proof.orderKey
    ? `order:${proof.orderId}`
    : proof.stripeIntentId && proof.stripeClientSecret
      ? `stripe:${proof.stripeIntentId}`
      : null;
  const redis = getRedisClient();
  if (!field || !redis) return false;

  try {
    const key = pendingKey(email);
    await redis.hset(key, { [field]: proof });
    await redis.expire(key, PENDING_TTL_SECONDS);
    return true;
  } catch (err) {
    console.error('Failed to remember order for password reset:', err);
    return false;
  }
}

/**
 * Links every order remembered for this customer's email. Call only once the customer has
 * authenticated. Orders that could not be linked stay until they expire, so a later sign-in retries.
 */
export async function linkPendingOrders(customerId: number, email: string): Promise<number> {
  const redis = getRedisClient();
  if (!redis || !email) return 0;

  try {
    const key = pendingKey(email);
    const pending = await redis.hgetall<Record<string, GuestOrderProof>>(key);
    let count = 0;
    for (const [field, proof] of Object.entries(pending ?? {})) {
      if (await linkGuestOrder(customerId, email, proof)) {
        count += 1;
        await redis.hdel(key, field);
      }
    }
    return count;
  } catch (err) {
    console.error('Failed to link remembered orders:', err);
    return 0;
  }
}
