import type { Product } from "@/types/admin";

/** WooCommerce's own default when a product has no low stock level of its own. */
export const DEFAULT_LOW_STOCK = 2;

export function formatGBP(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}

/** UK time, whichever country the reader is in. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

export function getStockMeta(product: Pick<Product, "stockQty" | "lowStockAt">) {
  if (product.stockQty === null) {
    return { key: "untracked" as const, label: "No stock figure", tone: "neutral" as const };
  }
  if (product.stockQty <= 0) return { key: "out" as const, label: "Out of stock", tone: "danger" as const };
  if (product.stockQty <= (product.lowStockAt ?? DEFAULT_LOW_STOCK)) {
    return { key: "low" as const, label: "Low stock", tone: "warning" as const };
  }
  return { key: "ok" as const, label: "In stock", tone: "success" as const };
}
