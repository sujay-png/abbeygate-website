import { NextResponse } from "next/server";

/** A failed call to the store. The detail is for server logs only and must never reach the screen. */
export class StoreError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly code = "",
  ) {
    super(message);
  }
}

/** A message written for the person using the dashboard. */
export class UserError extends Error {}

const KNOWN: Record<string, string> = {
  product_invalid_sku: "Another product already uses this SKU. Check the Bin too.",
  woocommerce_rest_product_not_unique_sku: "Another product already uses this SKU. Check the Bin too.",
  woocommerce_rest_coupon_code_already_exists: "A coupon with this code already exists.",
  term_exists: "That name already exists.",
  woocommerce_rest_term_exists: "That name already exists.",
};

export function errorResponse(err: unknown, fallback: string) {
  if (err instanceof UserError) return NextResponse.json({ error: err.message }, { status: 400 });
  console.error("[admin-dashboard]", fallback, err);
  const known = err instanceof StoreError ? KNOWN[err.code] : undefined;
  return NextResponse.json({ error: known || `${fallback} Please try again.` }, { status: known ? 400 : 502 });
}
