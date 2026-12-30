import { createHmac, timingSafeEqual } from "node:crypto";
import { ADMIN_URL } from "@/lib/site";
import { wcFetch } from "@/lib/woocommerce";

const DELIVERY_URL = `${ADMIN_URL}/api/webhooks/order`;

const webhookSecret = () =>
  createHmac("sha256", process.env.SESSION_SECRET || "").update("order-webhook").digest("hex");

/** WooCommerce signs every delivery, so nobody else can trigger alerts. */
export function isFromStore(body: string, signature: string | null): boolean {
  if (!signature || !process.env.SESSION_SECRET) return false;
  const given = Buffer.from(signature, "base64");
  const expected = createHmac("sha256", webhookSecret()).update(body, "utf8").digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Asks WooCommerce to tell this panel about new orders. Runs when a device turns alerts on, and
 * switches the webhook back on if WooCommerce disabled it. Other webhooks are never touched.
 */
export async function ensureOrderWebhook(): Promise<void> {
  const hooks = await wcFetch<Array<{ id: number; delivery_url: string }>>("/webhooks", { params: { per_page: 100 } });
  const existing = hooks.find((hook) => hook.delivery_url === DELIVERY_URL);
  if (existing) {
    await wcFetch(`/webhooks/${existing.id}`, { method: "PUT", body: { status: "active", secret: webhookSecret() } });
    return;
  }
  await wcFetch("/webhooks", {
    method: "POST",
    body: {
      name: "Admin panel new order alerts",
      topic: "order.created",
      delivery_url: DELIVERY_URL,
      secret: webhookSecret(),
      status: "active",
    },
  });
}
