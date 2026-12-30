import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { hasDeviceStore, removeDevices, saveDevice } from "@/lib/push/devices";
import { ensureOrderWebhook } from "@/lib/push/order-webhook";
import { isPushServiceUrl, parseDevice } from "@/lib/push/subscription";
import { ADMIN_URL } from "@/lib/site";

/** Only the hosted panel offers alerts, so a local copy can never add a webhook to the live store. */
const isAvailable = (req: Request) =>
  Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && hasDeviceStore()) &&
  req.headers.get("host") === new URL(ADMIN_URL).host;

export async function GET(req: Request) {
  return NextResponse.json({ publicKey: isAvailable(req) ? process.env.VAPID_PUBLIC_KEY : "" });
}

/** Turn alerts on for this browser. The app also calls this when it opens, to renew the device. */
export async function POST(req: Request) {
  try {
    const device = parseDevice(await req.json().catch(() => null));
    if (!device || !isAvailable(req)) throw new UserError("Order alerts are not available on this device.");
    if (await saveDevice(device)) {
      try {
        await ensureOrderWebhook();
      } catch (err) {
        await removeDevices([device.endpoint]);
        throw err;
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Could not turn on order alerts.");
  }
}

export async function DELETE(req: Request) {
  try {
    const { endpoint } = ((await req.json().catch(() => null)) ?? {}) as { endpoint?: unknown };
    if (isPushServiceUrl(endpoint) && hasDeviceStore()) await removeDevices([endpoint]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Could not turn off order alerts.");
  }
}
