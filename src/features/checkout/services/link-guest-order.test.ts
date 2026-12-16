import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, redis, retrieve, getCheckoutSession, updateCheckoutSession } = vi.hoisted(() => ({
  request: vi.fn(),
  retrieve: vi.fn(),
  getCheckoutSession: vi.fn(),
  updateCheckoutSession: vi.fn(),
  redis: { store: {} as Record<string, Record<string, unknown>>, hset: vi.fn(), expire: vi.fn(), hgetall: vi.fn(), hdel: vi.fn() },
}));
vi.mock('@/lib/woocommerce/client', () => ({ woocommerceApi: { request } }));
vi.mock('@/lib/stripe/client', () => ({ getStripeClient: () => ({ paymentIntents: { retrieve } }) }));
vi.mock('@/lib/redis', () => ({ getRedisClient: () => redis }));
vi.mock('@/features/account/services/orders', () => ({ invalidateCustomerOrdersCache: vi.fn() }));
vi.mock('./session', () => ({ getCheckoutSession, updateCheckoutSession }));

import { linkGuestOrder, linkPendingOrders, savePendingOrderLink } from './link-guest-order';

const guestOrder = { id: 50, order_key: 'wc_key', customer_id: 0 };
const assigned = () => request.mock.calls.filter(([, options]) => options?.method === 'PUT');

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  redis.store = {};
  redis.hset.mockImplementation(async (key, value) => void (redis.store[key] = { ...redis.store[key], ...value }));
  redis.hgetall.mockImplementation(async (key) => redis.store[key] ?? null);
  redis.hdel.mockImplementation(async (key, field) => void delete redis.store[key][field]);
});

describe('linkGuestOrder', () => {
  it('assigns a guest order when the order key matches', async () => {
    request.mockResolvedValue(guestOrder);
    expect(await linkGuestOrder(7, 'a@example.com', { orderId: '50', orderKey: 'wc_key' })).toBe(true);
    expect(assigned()).toEqual([['orders/50', { method: 'PUT', body: { customer_id: 7 } }]]);
  });

  it('refuses a wrong key and orders owned by someone else', async () => {
    request.mockResolvedValue(guestOrder);
    expect(await linkGuestOrder(7, 'a@example.com', { orderId: '50', orderKey: 'wrong' })).toBe(false);
    request.mockResolvedValue({ ...guestOrder, customer_id: 9 });
    expect(await linkGuestOrder(7, 'a@example.com', { orderId: '50', orderKey: 'wc_key' })).toBe(false);
    expect(assigned()).toEqual([]);
  });

  it('finds a Stripe order by its checkout email once the checkout session has expired', async () => {
    retrieve.mockResolvedValue({ client_secret: 'cs', receipt_email: 'work@example.com', metadata: { checkoutSessionId: 's' } });
    getCheckoutSession.mockResolvedValue(null);
    request.mockImplementation(async (path: string) =>
      path.includes('work%40example.com') ? [{ ...guestOrder, meta_data: [{ key: '_stripe_intent_id', value: 'pi_1' }] }] : [],
    );
    expect(await linkGuestOrder(7, 'home@example.com', { stripeIntentId: 'pi_1', stripeClientSecret: 'cs' })).toBe(true);
    expect(assigned()).toHaveLength(1);
  });

  it('refuses a Stripe payment without the right client secret', async () => {
    retrieve.mockResolvedValue({ client_secret: 'cs', metadata: {} });
    expect(await linkGuestOrder(7, 'a@example.com', { stripeIntentId: 'pi_1', stripeClientSecret: 'no' })).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
});

describe('orders waiting for a password reset', () => {
  it('links the order once, ignoring email capitalisation', async () => {
    request.mockResolvedValue(guestOrder);
    expect(await savePendingOrderLink('Buyer@Example.com ', { orderId: '50', orderKey: 'wc_key' })).toBe(true);
    expect(redis.expire).toHaveBeenCalledWith(expect.any(String), 86400);
    expect(await linkPendingOrders(8, 'someone-else@example.com')).toBe(0);
    expect(await linkPendingOrders(7, 'buyer@example.com')).toBe(1);
    expect(await linkPendingOrders(7, 'buyer@example.com')).toBe(0);
  });

  it('keeps the order for the next sign-in when linking fails', async () => {
    await savePendingOrderLink('a@example.com', { orderId: '50', orderKey: 'wc_key' });
    request.mockRejectedValueOnce(new Error('down'));
    expect(await linkPendingOrders(7, 'a@example.com')).toBe(0);
    request.mockResolvedValue(guestOrder);
    expect(await linkPendingOrders(7, 'a@example.com')).toBe(1);
  });

  it('stores nothing for an ordinary reset without order proof', async () => {
    expect(await savePendingOrderLink('a@example.com', { orderId: '50' })).toBe(false);
    expect(redis.hset).not.toHaveBeenCalled();
  });
});
