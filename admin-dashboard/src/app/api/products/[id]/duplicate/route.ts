import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { mapProduct, type WcProduct } from "@/lib/mappers";
import { wcFetch } from "@/lib/woocommerce";

/** WooCommerce's own copy, so photos, options, tags and quantity-break prices come along. */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await context.params).id);
    const { id: copyId } = await wcFetch<{ id: number }>(`/products/${id}/duplicate`, { method: "POST" });
    return NextResponse.json(mapProduct(await wcFetch<WcProduct>(`/products/${copyId}`)), { status: 201 });
  } catch (err) {
    return errorResponse(err, "The product could not be copied.");
  }
}
