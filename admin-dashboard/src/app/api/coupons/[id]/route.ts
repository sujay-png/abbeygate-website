import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { checkCoupon, mapCoupon, toWcCoupon, type CouponInput, type WcCoupon } from "@/lib/coupon";
import { wcFetch } from "@/lib/woocommerce";

type Context = { params: Promise<{ id: string }> };

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const input = (await req.json()) as CouponInput;
    const problem = checkCoupon(input);
    if (problem) throw new UserError(problem);
    const updated = await wcFetch<WcCoupon>(`/coupons/${id}`, { method: "PUT", body: toWcCoupon(input) });
    return NextResponse.json(mapCoupon(updated));
  } catch (err) {
    return errorResponse(err, "The coupon could not be saved.");
  }
}

export async function DELETE(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    await wcFetch(`/coupons/${id}`, { method: "DELETE", params: { force: true } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The coupon could not be deleted.");
  }
}
