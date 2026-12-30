import { DEFAULT_LOW_STOCK } from "@/lib/format";
import { SEO_META } from "@/lib/product-payload";
import { decodeHtml } from "@/lib/wp-rest";
import type { Order, Product, WpPost } from "@/types/admin";

export type WcProduct = {
  id: number;
  name: string;
  sku?: string;
  price?: string;
  regular_price?: string;
  stock_quantity?: number | null;
  low_stock_amount?: number | null;
  stock_status?: string;
  status?: string;
  short_description?: string;
  images?: Array<{ id: number; src: string }>;
  categories?: Array<{ id: number }>;
  attributes?: Array<{ id: number; name: string; options?: string[] }>;
  meta_data?: Array<{ id: number; key: string; value: unknown }>;
};

export const PRODUCT_FIELDS =
  "id,name,sku,price,regular_price,stock_quantity,low_stock_amount,stock_status,status,short_description,images,categories,attributes";

/** Paragraphs and line breaks only. Anything richer would be lost if it were edited as plain text. */
const isSimpleText = (html: string) => !/<(?!\/?p>|br\s*\/?>)/i.test(html);

function toText(html: string): string {
  return decodeHtml(
    html
      .replace(/<br\s*\/?>\s*/gi, "\n")
      .replace(/<\/p>\s*/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  );
}

export function mapProduct(p: WcProduct): Product {
  const price = Number(p.regular_price || p.price || "0");
  const short = p.short_description || "";
  return {
    id: p.id,
    name: decodeHtml(p.name || "(no name)"),
    sku: p.sku || "",
    price: Number.isFinite(price) ? price : 0,
    stockQty:
      typeof p.stock_quantity === "number" ? p.stock_quantity : p.stock_status === "outofstock" ? 0 : null,
    lowStockAt: typeof p.low_stock_amount === "number" ? p.low_stock_amount : DEFAULT_LOW_STOCK,
    categoryIds: (p.categories || []).map((c) => c.id),
    attributes: Object.fromEntries((p.attributes || []).map((a) => [a.name, a.options || []])),
    status: p.status === "publish" ? "publish" : p.status === "trash" ? "trash" : "draft",
    description: toText(short),
    descriptionLocked: !isSimpleText(short),
    image: p.images?.[0]?.src || "",
    photos: (p.images || []).filter((i) => i.id > 0).map((i) => ({ id: i.id, src: i.src })),
  };
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export type WcOrder = {
  id: number;
  number?: string;
  date_created?: string;
  status: string;
  total?: string;
  billing?: { first_name?: string; last_name?: string; company?: string; email?: string };
  line_items?: Array<{ quantity?: number }>;
  meta_data?: Array<{ key?: string; value?: unknown }>;
};

export const APC = "APC UK";

/** Reads the Shipment Tracking plugin's record, which stores built-in couriers as slugs ("apc-uk"). */
function readTracking(order: WcOrder) {
  const items = order.meta_data?.find((m) => m.key === "_wc_shipment_tracking_items")?.value;
  const last = Array.isArray(items) ? (items.at(-1) as Record<string, unknown> | undefined) : undefined;
  if (!last) return { trackingId: "", carrier: "", trackingNumber: "", trackingLink: "", shippedDate: "" };
  const builtIn = String(last.tracking_provider || "");
  const shipped = Number(last.date_shipped);
  return {
    trackingId: String(last.tracking_id || ""),
    carrier: builtIn ? (/^apc[- ]uk$/i.test(builtIn) ? APC : builtIn) : String(last.custom_tracking_provider || ""),
    trackingNumber: String(last.tracking_number || ""),
    trackingLink: String(last.custom_tracking_link || ""),
    shippedDate: shipped ? formatDateShort(new Date(shipped * 1000).toISOString()) : "",
  };
}

export function mapOrder(o: WcOrder): Order {
  const name = [o.billing?.first_name, o.billing?.last_name].filter(Boolean).join(" ");
  return {
    id: String(o.number || o.id),
    wpId: o.id,
    customer: o.billing?.company || name || "Customer",
    email: o.billing?.email || "",
    date: formatDateShort(o.date_created),
    items: (o.line_items || []).reduce((sum, li) => sum + Number(li.quantity || 0), 0),
    total: Number(o.total || 0),
    status: o.status,
    ...readTracking(o),
  };
}

export type RawWpPost = {
  id: number;
  slug: string;
  status?: string;
  date?: string;
  title?: { raw?: string; rendered?: string };
  excerpt?: { raw?: string; rendered?: string };
  content?: { raw?: string; rendered?: string };
  meta?: Record<string, unknown>;
  _embedded?: { "wp:featuredmedia"?: Array<{ source_url?: string }> };
};

export function mapPost(p: RawWpPost): WpPost {
  const content = p.content?.raw ?? p.content?.rendered ?? "";
  return {
    id: p.id,
    title: decodeHtml((p.title?.raw ?? p.title?.rendered ?? "").replace(/<[^>]+>/g, "")),
    slug: p.slug,
    excerpt: toText(p.excerpt?.raw ?? p.excerpt?.rendered ?? ""),
    content,
    // Designed layouts would be damaged by a simple editor, so their body stays read-only here.
    contentLocked: /<!-- wp:|<(svg|section|article|header|figure|style|script|iframe|table|div)\b|\[\w+/i.test(content),
    status: p.status === "publish" ? "publish" : "draft",
    date: formatDateShort(p.date),
    image: p._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "",
    seo:
      p.meta && SEO_META.seoTitle in p.meta
        ? {
            title: String(p.meta[SEO_META.seoTitle] ?? ""),
            description: String(p.meta[SEO_META.seoDescription] ?? ""),
          }
        : null,
  };
}
