import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const payload = {
      name: String(body.name || "").trim(),
      sku: String(body.sku || "").trim(),
      regular_price: String(body.price ?? "0"),
      ...(body.stockQty === null || body.stockQty === undefined
        ? {}
        : {
            manage_stock: true,
            stock_quantity: Number(body.stockQty),
            low_stock_amount: Number(body.lowStockAt ?? 10),
          }),
      status: body.status === "publish" ? "publish" : "draft",
      short_description: String(body.description || ""),
      categories: body.categoryId ? [{ id: Number(body.categoryId) }] : undefined,
      brands: body.brandId ? [{ id: Number(body.brandId) }] : undefined,
      attributes: Array.isArray(body.wcAttributes) ? body.wcAttributes : undefined,
    };

    const created = await wcFetch<{ id: number }>("/products", {
      method: "POST",
      body: payload,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create product" },
      { status: 500 },
    );
  }
}
