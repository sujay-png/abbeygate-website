import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;
    const updated = await wcFetch(`/coupons/${id}`, {
      method: "PUT",
      body,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update coupon" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const deleted = await wcFetch(`/coupons/${id}`, {
      method: "DELETE",
      params: { force: true },
    });
    return NextResponse.json(deleted);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete coupon" },
      { status: 500 },
    );
  }
}
