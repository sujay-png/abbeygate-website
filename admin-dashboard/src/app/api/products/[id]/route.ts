import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;

    const payload: Record<string, unknown> = {};
    if (body.name !== undefined) payload.name = String(body.name).trim();
    if (body.sku !== undefined) payload.sku = String(body.sku).trim();
    if (body.price !== undefined) payload.regular_price = String(body.price);
    if (body.description !== undefined) payload.short_description = String(body.description);
    if (body.status !== undefined) payload.status = String(body.status);
    if (body.stockQty !== undefined) {
      payload.manage_stock = true;
      payload.stock_quantity = Number(body.stockQty);
      payload.stock_status = Number(body.stockQty) > 0 ? "instock" : "outofstock";
    }
    if (body.lowStockAt !== undefined) payload.low_stock_amount = Number(body.lowStockAt);
    if (body.categoryId) {
      // The dashboard edits the first category only. Keep the rest, which drive the storefront menus.
      const current = await wcFetch<{ categories?: Array<{ id: number }> }>(`/products/${id}`);
      const others = (current.categories || []).slice(1).map((c) => c.id);
      payload.categories = [...new Set([Number(body.categoryId), ...others])].map((cid) => ({ id: cid }));
    }
    if (body.brandId) payload.brands = [{ id: Number(body.brandId) }];
    if (Array.isArray(body.wcAttributes)) payload.attributes = body.wcAttributes;

    const updated = await wcFetch(`/products/${id}`, {
      method: "PUT",
      body: payload,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const force = url.searchParams.get("force") === "true";
    const deleted = await wcFetch(`/products/${id}`, {
      method: "DELETE",
      params: { force },
    });
    return NextResponse.json(deleted);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete product" },
      { status: 500 },
    );
  }
}
