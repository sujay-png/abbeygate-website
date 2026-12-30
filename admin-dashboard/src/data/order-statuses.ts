import type { OrderStatusOption } from "@/types/admin";

/**
 * Exact WooCommerce order statuses used by Abbeygate England
 * (mirrored from root src/lib/woocommerce/orders.ts).
 * Used only when the live list cannot be read.
 */
export const DEFAULT_ORDER_STATUSES: OrderStatusOption[] = [
  { slug: "pending", name: "Pending payment" },
  { slug: "processing", name: "Processing" },
  { slug: "on-hold", name: "On hold" },
  { slug: "with-sales", name: "With Sales" },
  { slug: "awaiting-artwork", name: "Awaiting Artwork" },
  { slug: "in-production", name: "In Production" },
  { slug: "awaiting-despatch", name: "Awaiting Despatch" },
  { slug: "shipped-tracking", name: "Shipped Tracking" },
  { slug: "completed", name: "Completed" },
  { slug: "cancelled", name: "Cancelled" },
  { slug: "refunded", name: "Refunded" },
  { slug: "failed", name: "Failed" },
];

export const ACTIVE_ORDER_SLUGS = new Set([
  "pending",
  "processing",
  "on-hold",
  "with-sales",
  "awaiting-artwork",
  "in-production",
  "awaiting-despatch",
]);

/** "awaiting-artwork" -> "Awaiting Artwork" */
export function formatOrderStatus(slug: string, options?: OrderStatusOption[]): string {
  const match = options?.find((o) => o.slug === slug);
  if (match?.name) return match.name;
  return slug
    .replace(/^wc-/, "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getOrderStatusTone(
  slug: string,
): "success" | "warning" | "danger" | "teal" | "neutral" {
  const clean = slug.replace(/^wc-/, "");
  if (clean === "completed") return "success";
  if (clean === "shipped-tracking") return "teal";
  if (clean === "cancelled" || clean === "refunded" || clean === "failed") return "danger";
  if (
    clean === "pending" ||
    clean === "on-hold" ||
    clean === "with-sales" ||
    clean === "awaiting-artwork"
  ) {
    return "warning";
  }
  return "neutral";
}
