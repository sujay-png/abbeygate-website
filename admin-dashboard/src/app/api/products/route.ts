import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { mapProduct, type WcProduct } from "@/lib/mappers";
import { productPayload, type ProductInput } from "@/lib/product-payload";
import { wcFetch } from "@/lib/woocommerce";

export async function POST(req: Request) {
  try {
    const input = (await req.json()) as ProductInput;
    if (!input.name || input.price === undefined) throw new UserError("Enter a product name and price.");
    const created = await wcFetch<WcProduct>("/products", {
      method: "POST",
      body: { status: "draft", ...productPayload(input) },
    });
    return NextResponse.json(mapProduct(created), { status: 201 });
  } catch (err) {
    return errorResponse(err, "The product could not be added.");
  }
}
