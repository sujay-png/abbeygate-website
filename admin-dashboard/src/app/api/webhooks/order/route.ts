import { NextResponse } from "next/server";
import { listDevices } from "@/lib/push/devices";
import { buildOrderAlert } from "@/lib/push/order-alert";
import { isFromStore } from "@/lib/push/order-webhook";
import { sendToDevices } from "@/lib/push/send";

/** Called by WooCommerce when an order is placed. Open to the internet, so the signature is checked. */
export async function POST(req: Request) {
  const body = await req.text();
  // WooCommerce's unsigned test call when the webhook is first saved.
  if (/^webhook_id=\d+$/.test(body)) return NextResponse.json({ ok: true });
  if (!isFromStore(body, req.headers.get("x-wc-webhook-signature"))) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  try {
    const alert = buildOrderAlert(JSON.parse(body));
    const sent = alert ? await sendToDevices(await listDevices(), alert) : 0;
    return NextResponse.json({ ok: true, sent });
  } catch (err) {
    // WooCommerce turns a webhook off after repeated failures, so a missed alert is only logged.
    console.error("[push] order alert failed:", err);
    return NextResponse.json({ ok: true, sent: 0 });
  }
}
