import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { checkCoupon, mapCoupon, toWcCoupon, type CouponInput, type WcCoupon } from "@/lib/coupon";
import { wcFetch } from "@/lib/woocommerce";

export async function POST(req: Request) {
  try {
    const input = (await req.json()) as CouponInput;
    const problem = checkCoupon(input);
    if (problem) throw new UserError(problem);
    const created = await wcFetch<WcCoupon>("/coupons", { method: "POST", body: toWcCoupon(input) });
    return NextResponse.json(mapCoupon(created), { status: 201 });
  } catch (err) {
    return errorResponse(err, "The coupon could not be created.");
  }
}
