import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCoupon, mapCoupon, toWcCoupon, type CouponInput } from "./coupon.ts";

const base: CouponInput = { code: "SPRING-15", type: "percent", value: 15, minSpend: 0, usageLimit: 0, expiry: "" };

test("rejects coupons the storefront checkout would refuse", () => {
  assert.equal(checkCoupon(base), null);
  assert.match(checkCoupon({ ...base, code: "SPRING 15" })!, /no spaces/);
  assert.match(checkCoupon({ ...base, value: 120 })!, /100/);
  assert.match(checkCoupon({ ...base, value: 0 })!, /above 0/);
});

test("an end date lasts to the end of that day, and blanks clear old limits", () => {
  assert.equal(toWcCoupon({ ...base, expiry: "2027-01-31" }).date_expires, "2027-01-31T23:59:59");
  assert.equal(toWcCoupon(base).date_expires, "");
  assert.equal(toWcCoupon(base).usage_limit, 0);
  assert.equal(toWcCoupon({ ...base, type: "fixed" }).discount_type, "fixed_cart");
});

test("shows whether the coupon still works at checkout", () => {
  const wc = { id: 1, code: "a", discount_type: "percent", amount: "10" };
  const now = new Date("2027-01-31T12:00:00");
  assert.equal(mapCoupon(wc, now).state, "active");
  assert.equal(mapCoupon({ ...wc, date_expires: "2027-01-31T23:59:59" }, now).state, "active");
  assert.equal(mapCoupon({ ...wc, date_expires: "2027-01-31T00:00:00" }, now).state, "ended");
  assert.equal(mapCoupon({ ...wc, usage_limit: 5, usage_count: 5 }, now).state, "used-up");
});
