import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { mapProduct, type WcProduct } from "@/lib/mappers";
import { productPayload, type ProductInput } from "@/lib/product-payload";
import { wcFetch } from "@/lib/woocommerce";

type Context = { params: Promise<{ id: string }> };

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const input = (await req.json()) as ProductInput;
    // Extra photos and options that the form does not show must survive the save.
    const current =
      input.photoId !== undefined || input.attributes ? await wcFetch<WcProduct>(`/products/${id}`) : {};
    const updated = await wcFetch<WcProduct>(`/products/${id}`, {
      method: "PUT",
      body: productPayload(input, current),
    });
    return NextResponse.json(mapProduct(updated));
  } catch (err) {
    return errorResponse(err, "The product could not be saved.");
  }
}

/** Moves the product to the Bin. Permanent deletion is deliberately not offered here. */
export async function DELETE(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    await wcFetch(`/products/${id}`, { method: "DELETE", params: { force: false } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The product could not be moved to the Bin.");
  }
}
