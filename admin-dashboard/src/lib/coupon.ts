import type { Coupon } from "@/types/admin";

export type CouponInput = {
  code: string;
  type: "percent" | "fixed";
  value: number;
  minSpend: number;
  /** 0 means unlimited. */
  usageLimit: number;
  /** YYYY-MM-DD, or "" for no end date. */
  expiry: string;
};

export type WcCoupon = {
  id: number;
  code: string;
  discount_type: string;
  amount: string;
  minimum_amount?: string;
  usage_limit?: number | null;
  usage_count?: number;
  date_expires?: string | null;
};

/** Returns a message when the storefront checkout would reject or misprice this coupon. */
export function checkCoupon(input: CouponInput): string | null {
  // Same pattern as the storefront checkout (src/features/checkout/services/quote.ts).
  if (!/^[A-Z0-9_-]{1,50}$/i.test(input.code)) {
    return "Use only letters, numbers, dashes and underscores in the code, with no spaces.";
  }
  if (!Number.isFinite(input.value) || input.value <= 0) return "Enter a discount above 0.";
  if (input.type === "percent" && input.value > 100) return "A percentage discount cannot be more than 100.";
  if (!Number.isFinite(input.minSpend) || input.minSpend < 0) return "Minimum spend cannot be below 0.";
  if (!Number.isInteger(input.usageLimit) || input.usageLimit < 0) return "Number of uses must be a whole number.";
  if (input.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(input.expiry)) return "Enter a valid end date.";
  return null;
}

export function toWcCoupon(input: CouponInput) {
  return {
    code: input.code.trim().toLowerCase(),
    discount_type: input.type === "percent" ? "percent" : "fixed_cart",
    amount: input.value.toFixed(2),
    minimum_amount: input.minSpend.toFixed(2),
    // WooCommerce reads 0 as unlimited and "" as no end date.
    usage_limit: input.usageLimit,
    date_expires: input.expiry ? `${input.expiry}T23:59:59` : "",
  };
}

export function mapCoupon(c: WcCoupon, now = new Date()): Coupon {
  const usageLimit = Number(c.usage_limit || 0);
  const usedCount = Number(c.usage_count || 0);
  const expired = Boolean(c.date_expires && new Date(c.date_expires) <= now);
  return {
    id: String(c.id),
    code: c.code.toUpperCase(),
    type: c.discount_type === "percent" ? "percent" : "fixed",
    value: Number(c.amount || 0),
    minSpend: Number(c.minimum_amount || 0),
    usageLimit,
    usedCount,
    expiry: c.date_expires ? c.date_expires.slice(0, 10) : "",
    state: expired ? "ended" : usageLimit > 0 && usedCount >= usageLimit ? "used-up" : "active",
  };
}
