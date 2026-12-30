import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { APC, mapOrder, type WcOrder } from "@/lib/mappers";
import { wcFetch } from "@/lib/woocommerce";

type OrderUpdate = {
  status?: string;
  tracking?: { carrier: string; number: string; link?: string; replaces?: string };
};

const TRACKING_API = "wc-shipment-tracking/v3";

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await context.params).id);
    const { status, tracking } = (await req.json()) as OrderUpdate;

    // Tracking goes first, so it is already on the order if the status change sends an email.
    if (tracking) {
      const number = tracking.number.trim();
      const carrier = tracking.carrier.trim();
      const link = tracking.link?.trim() || "";
      if (number && !carrier) throw new UserError("Enter the courier's name.");
      if (link && !/^https?:\/\//i.test(link)) throw new UserError("The tracking link must start with https://");
      const path = `/orders/${id}/shipment-trackings`;
      if (number) {
        await wcFetch(path, {
          method: "POST",
          namespace: TRACKING_API,
          body: {
            tracking_number: number,
            ...(carrier === APC
              ? { tracking_provider: APC }
              : { custom_tracking_provider: carrier, ...(link ? { custom_tracking_link: link } : {}) }),
          },
        });
      }
      if (tracking.replaces && /^[a-f0-9]{1,32}$/i.test(tracking.replaces)) {
        await wcFetch(`${path}/${tracking.replaces}`, { method: "DELETE", namespace: TRACKING_API });
      }
    }
    const order = status
      ? await wcFetch<WcOrder>(`/orders/${id}`, { method: "PUT", body: { status } })
      : await wcFetch<WcOrder>(`/orders/${id}`);
    return NextResponse.json(mapOrder(order));
  } catch (err) {
    return errorResponse(err, "The order could not be updated.");
  }
}
