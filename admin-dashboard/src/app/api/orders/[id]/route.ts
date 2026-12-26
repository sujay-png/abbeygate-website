import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      status?: string;
      carrier?: string;
      trackingNumber?: string;
    };

    const payload: Record<string, unknown> = {};
    if (body.status) payload.status = body.status;

    if (body.trackingNumber !== undefined) {
      payload.meta_data = [
        { key: "tracking_carrier", value: body.carrier || "" },
        { key: "tracking_number", value: body.trackingNumber || "" },
      ];
    }

    const updated = await wcFetch(`/orders/${id}`, {
      method: "PUT",
      body: payload,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update order" },
      { status: 500 },
    );
  }
}
