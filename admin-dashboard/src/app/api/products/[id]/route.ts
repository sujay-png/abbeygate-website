import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { mapProduct, type WcProduct } from "@/lib/mappers";
import { productPayload, readSeo, type ProductInput } from "@/lib/product-payload";
import { wcFetch } from "@/lib/woocommerce";

type Context = { params: Promise<{ id: string }> };

/** The Google text, loaded only when a product is opened because it would slow down the product list. */
export async function GET(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    return NextResponse.json(readSeo(await wcFetch<WcProduct>(`/products/${id}`, { params: { _fields: "meta_data" } })));
  } catch (err) {
    return errorResponse(err, "The Google text could not be loaded.");
  }
}

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const input = (await req.json()) as ProductInput;
    // Options that the form does not show must survive the save.
    const needsCurrent = input.attributes || input.seoTitle !== undefined || input.seoDescription !== undefined;
    const current = needsCurrent ? await wcFetch<WcProduct>(`/products/${id}`) : {};
    const updated = await wcFetch<WcProduct>(`/products/${id}`, {
      method: "PUT",
      body: productPayload(input, current),
    });
    return NextResponse.json(mapProduct(updated));
  } catch (err) {
    return errorResponse(err, "The product could not be saved.");
  }
}

/** Moves the product to the Bin. With ?forever=1 it deletes for good, but only a product already in the Bin. */
export async function DELETE(req: Request, context: Context) {
  const forever = new URL(req.url).searchParams.get("forever") === "1";
  try {
    const id = Number((await context.params).id);
    if (forever) {
      const { status } = await wcFetch<{ status: string }>(`/products/${id}`, { params: { _fields: "status" } });
      if (status !== "trash") throw new UserError("Only products in the Bin can be deleted for good.");
    }
    await wcFetch(`/products/${id}`, { method: "DELETE", params: { force: forever } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(
      err,
      forever ? "The product could not be deleted." : "The product could not be moved to the Bin.",
    );
  }
}
