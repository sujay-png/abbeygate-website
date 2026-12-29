import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      code: string;
      type: "percent" | "fixed";
      value: number;
      minSpend?: number;
      usageLimit?: number;
      expiry?: string;
      categoryId?: number;
      customerEmail?: string;
    };

    const payload: Record<string, unknown> = {
      code: body.code.trim().toLowerCase(),
      discount_type: body.type === "percent" ? "percent" : "fixed_cart",
      amount: String(body.value),
      minimum_amount: body.minSpend ? String(body.minSpend) : "0",
      usage_limit: body.usageLimit || undefined,
      date_expires: body.expiry ? `${body.expiry}T23:59:59` : undefined,
      product_categories: body.categoryId ? [body.categoryId] : undefined,
      email_restrictions: body.customerEmail ? [body.customerEmail.trim()] : undefined,
    };

    const created = await wcFetch("/coupons", {
      method: "POST",
      body: payload,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create coupon" },
      { status: 500 },
    );
  }
}
