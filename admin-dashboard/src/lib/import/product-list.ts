import { FIELDS, currentValue, toCsv, type FieldKey, type LiveProduct } from "./product-import.ts";

/** What the panel does not already hold about each product. */
export const DETAIL_FIELDS = [
  "weight",
  "hex",
  "tiersPlain",
  "tiersBlocking",
  "tiersDigital",
  "shortDescription",
  "description",
  "specification",
  "delivery",
  "quality",
  "seoTitle",
  "seoDescription",
] satisfies FieldKey[];

export type ProductDetails = { id: number; values: string[] };

/** "#" keeps a colour code such as 003366 as text in Excel. Uploads ignore it. */
const hashed = (hex: string) => hex.replace(/#?\b([0-9a-f]{6})\b/gi, "#$1");

export const productDetails = (product: LiveProduct): ProductDetails => ({
  id: product.id,
  values: DETAIL_FIELDS.map((field) => {
    const value = currentValue(product, field);
    return field === "hex" ? hashed(value) : value;
  }),
});

export interface ListedProduct {
  id: number;
  sku: string;
  name: string;
  price: number;
  stockQty: number | null;
  lowStockAt: number;
  status: string;
  attributes: Record<string, string[]>;
  photos: Array<{ src: string }>;
  /** Category names with their parents, e.g. "Notebooks > A5 Notebooks". */
  categories: string[];
}

const STATUS: Record<string, string> = { publish: "Live", draft: "Draft", trash: "Bin" };

/** Excel reads a cell that starts with one of these as a formula. Uploads turn "•" back into "- ". */
const safe = (value: string) => value.trim().replace(/^[ \t]*-[ \t]+/gm, "• ").replace(/^(?=[=+@-])/, "'");

/** Everything about each product, under the same headings that an upload uses. */
export function productListCsv(products: ListedProduct[], details: ProductDetails[]): string {
  const byId = new Map(details.map((d) => [d.id, d.values]));
  const options = [...new Set(["Colour", "Size", "Layout", "Collection", ...products.flatMap((p) => Object.keys(p.attributes))])];
  const heading = (field: FieldKey) => FIELDS[field].headers[0];
  return toCsv([
    [
      "SKU",
      heading("name"),
      heading("price"),
      heading("stock"),
      heading("lowStock"),
      "Status",
      "Categories",
      ...options,
      ...DETAIL_FIELDS.map(heading),
      "Photos",
    ],
    ...products.map((p) => [
      p.sku,
      safe(p.name),
      p.price > 0 ? p.price.toFixed(2) : "",
      p.stockQty ?? "",
      p.lowStockAt,
      STATUS[p.status] ?? p.status,
      safe(p.categories.join(", ")),
      ...options.map((name) => safe((p.attributes[name] || []).join(", "))),
      ...(byId.get(p.id) ?? DETAIL_FIELDS.map(() => "")).map(safe),
      p.photos.map((photo) => photo.src).join("\n"),
    ]),
  ]);
}
