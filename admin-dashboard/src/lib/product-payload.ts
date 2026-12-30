import { UserError } from "@/lib/api-error";

export type ProductInput = {
  name?: string;
  sku?: string;
  price?: number;
  stockQty?: number;
  lowStockAt?: number;
  description?: string;
  status?: "publish" | "draft";
  categoryIds?: number[];
  attributes?: Array<{ id: number; name: string; options: string[] }>;
  /** A media library ID, or null to remove the main photo. */
  photoId?: number | null;
};

type Current = {
  images?: Array<{ id: number }>;
  attributes?: Array<{ id: number; name: string; options?: string[]; visible?: boolean; variation?: boolean }>;
};

const paragraphs = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/\n/g, "<br />")}</p>`)
    .join("\n");

const isAmount = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Builds a WooCommerce update holding only what was sent, so nothing else on the product changes. */
export function productPayload(input: ProductInput, current: Current = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new UserError("Enter a product name.");
    out.name = input.name.trim();
  }
  if (input.sku !== undefined) out.sku = input.sku.trim();
  if (input.price !== undefined) {
    if (!isAmount(input.price)) throw new UserError("Enter a valid price.");
    out.regular_price = input.price.toFixed(2);
  }
  if (input.stockQty !== undefined) {
    if (!isAmount(input.stockQty) || !Number.isInteger(input.stockQty)) {
      throw new UserError("Stock must be a whole number of 0 or more.");
    }
    out.manage_stock = true;
    out.stock_quantity = input.stockQty;
  }
  if (input.lowStockAt !== undefined) {
    if (!isAmount(input.lowStockAt) || !Number.isInteger(input.lowStockAt)) {
      throw new UserError("The low stock level must be a whole number of 0 or more.");
    }
    out.low_stock_amount = input.lowStockAt;
  }
  if (input.description !== undefined) out.short_description = paragraphs(input.description);
  if (input.status === "publish" || input.status === "draft") out.status = input.status;
  if (input.categoryIds) out.categories = input.categoryIds.map((id) => ({ id: Number(id) }));
  if (input.attributes) {
    const before = current.attributes || [];
    const edited = new Map(input.attributes.map((a) => [a.id, a]));
    out.attributes = [
      ...before.filter((a) => !edited.has(a.id)),
      ...input.attributes
        .filter((a) => a.options.length > 0)
        .map((a) => ({ visible: true, variation: false, ...before.find((b) => b.id === a.id), ...a })),
    ];
  }
  if (input.photoId !== undefined) {
    const others = (current.images || []).slice(1).map((i) => ({ id: i.id }));
    out.images = input.photoId === null ? others : [{ id: input.photoId }, ...others];
  }
  return out;
}
