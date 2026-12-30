import { sendNotification } from "web-push";
import { ADMIN_URL } from "@/lib/site";
import { removeDevices } from "./devices";
import type { PushMessage } from "./order-alert";
import type { Device } from "./subscription";

const DAY_SECONDS = 24 * 60 * 60;

/** Returns how many devices accepted the alert. */
export async function sendToDevices(devices: Device[], message: PushMessage): Promise<number> {
  const publicKey = process.env.VAPID_PUBLIC_KEY || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY || "";
  const expired: string[] = [];
  const results = await Promise.all(
    devices.map(async ({ endpoint, keys }) => {
      try {
        await sendNotification({ endpoint, keys }, JSON.stringify(message), {
          vapidDetails: { subject: ADMIN_URL.replace(/^http:/, "https:"), publicKey, privateKey },
          TTL: DAY_SECONDS,
          urgency: "high",
          timeout: 10_000,
        });
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // The app was removed or alerts were turned off in the browser.
        if (status === 404 || status === 410) expired.push(endpoint);
        else console.warn("[push] send failed:", status ?? (err as Error).message);
        return false;
      }
    }),
  );
  await removeDevices(expired);
  return results.filter(Boolean).length;
}
