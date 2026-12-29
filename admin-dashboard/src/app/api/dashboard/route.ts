import { NextResponse } from "next/server";
import { getStoreUrl, hasWooCredentials, stripHtml, wcFetch } from "@/lib/woocommerce";
import { decodeHtml, hasWpAppAuth, wpFetch } from "@/lib/wp-rest";
import { DEFAULT_WP_ORDER_STATUSES } from "@/data/order-statuses";
import type {
  AttributeGroup,
  Brand,
  Category,
  Coupon,
  Enquiry,
  Order,
  OrderStatusOption,
  Product,
  SupportTicket,
  TagItem,
  WpPost,
  WpPostTerm,
} from "@/types/admin";

type WcProduct = {
  id: number;
  name: string;
  sku?: string;
  price?: string;
  regular_price?: string;
  stock_quantity?: number | null;
  low_stock_amount?: number | null;
  stock_status?: string;
  status?: string;
  description?: string;
  short_description?: string;
  images?: Array<{ src: string }>;
  categories?: Array<{ id: number; name: string }>;
  brands?: Array<{ id: number; name: string }>;
  tags?: Array<{ id: number; name: string }>;
  attributes?: Array<{ name: string; options?: string[] }>;
};

type WcTerm = {
  id: number;
  name: string;
  slug: string;
  parent?: number;
  image?: { src?: string } | null;
};

type WcAttribute = { id: number; name: string; slug: string };

type WcOrder = {
  id: number;
  number?: string;
  date_created?: string;
  status: string;
  total?: string;
  billing?: { first_name?: string; last_name?: string; company?: string; email?: string };
  line_items?: Array<{ quantity?: number }>;
  meta_data?: Array<{ key?: string; value?: unknown }>;
};

type WcCoupon = {
  id: number;
  code: string;
  discount_type: string;
  amount: string;
  minimum_amount?: string;
  usage_limit?: number | null;
  usage_count?: number;
  date_expires?: string | null;
  status?: string;
  product_categories?: number[];
  email_restrictions?: string[];
};

type WcOrderTotal = { slug: string; name: string; total: number };

type RawWpPost = {
  id: number;
  slug: string;
  status?: string;
  date?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  categories?: number[];
  tags?: number[];
  _embedded?: {
    author?: Array<{ name?: string }>;
    "wp:featuredmedia"?: Array<{ source_url?: string }>;
  };
};

type RawWpTerm = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  count?: number;
};

function mapProduct(p: WcProduct): Product {
  const attrs: Record<string, string[]> = {};
  (p.attributes || []).forEach((a) => {
    if (a.name && Array.isArray(a.options)) attrs[a.name] = a.options;
  });
  const status =
    p.status === "publish" ? "publish" : p.status === "trash" ? "trash" : "draft";
  const parsedPrice = Number(p.price || p.regular_price || "0");
  return {
    id: p.id,
    name: p.name || "(no title)",
    sku: p.sku || "",
    price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
    stockQty:
      typeof p.stock_quantity === "number"
        ? p.stock_quantity
        : p.stock_status === "outofstock"
          ? 0
          : null,
    lowStockAt: typeof p.low_stock_amount === "number" ? p.low_stock_amount : 10,
    category: p.categories?.[0]?.name || "",
    brand: p.brands?.[0]?.name || "",
    tags: (p.tags || []).map((t) => t.name),
    attributes: attrs,
    status,
    description: stripHtml(p.short_description || p.description),
    image: p.images?.[0]?.src || "",
  };
}

function readTrackingMeta(order: WcOrder) {
  let carrier = "";
  let trackingNumber = "";
  let shippedDate = "";
  for (const meta of order.meta_data || []) {
    const key = String(meta.key || "").toLowerCase();
    if (key === "_wc_shipment_tracking_items" && Array.isArray(meta.value) && meta.value[0]) {
      const first = meta.value[0] as Record<string, unknown>;
      carrier = String(first.tracking_provider || first.custom_tracking_provider || "");
      trackingNumber = String(first.tracking_number || "");
      shippedDate = String(first.date_shipped || "");
      break;
    }
    if (key === "tracking_number" || key === "_tracking_number") {
      trackingNumber = String(meta.value || "");
    }
    if (key === "tracking_carrier" || key === "_tracking_provider") {
      carrier = String(meta.value || "");
    }
  }
  return { carrier, trackingNumber, shippedDate };
}

function formatDateShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export async function GET() {
  if (!hasWooCredentials()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Add WOOCOMMERCE_CONSUMER_KEY and WOOCOMMERCE_CONSUMER_SECRET to admin-dashboard/.env.local.",
      },
      { status: 400 },
    );
  }

  const storeUrl = getStoreUrl();
  const statusSlugs = DEFAULT_WP_ORDER_STATUSES.map((s) => s.slug).join(",");

  const fetchAllProducts = async (): Promise<WcProduct[]> => {
    const all: WcProduct[] = [];
    const maxPages = 10;
    for (let page = 1; page <= maxPages; page += 1) {
      const batch = await wcFetch<WcProduct[]>("/products", {
        params: {
          per_page: 100,
          page,
          status: "any",
          orderby: "date",
          order: "desc",
        },
      });
      all.push(...batch);
      if (batch.length < 100) break;
    }
    return all;
  };

  const fetchOrders = async (): Promise<WcOrder[]> => {
    try {
      return await wcFetch<WcOrder[]>("/orders", {
        params: { per_page: 100, status: statusSlugs, orderby: "date", order: "desc" },
      });
    } catch {
      return await wcFetch<WcOrder[]>("/orders", {
        params: { per_page: 100, orderby: "date", order: "desc" },
      });
    }
  };

  const [
    productsRes,
    categoriesRes,
    brandsRes,
    attributesRes,
    tagsRes,
    ordersRes,
    totalsRes,
    couponsRes,
    wpPostsRes,
    wpCatsRes,
    wpTagsRes,
  ] = await Promise.allSettled([
    fetchAllProducts(),
    wcFetch<WcTerm[]>("/products/categories", { params: { per_page: 100, hide_empty: false } }),
    wcFetch<WcTerm[]>("/products/brands", { params: { per_page: 100, hide_empty: false } }),
    wcFetch<WcAttribute[]>("/products/attributes"),
    wcFetch<WcTerm[]>("/products/tags", { params: { per_page: 100, hide_empty: false } }),
    fetchOrders(),
    wcFetch<WcOrderTotal[]>("/reports/orders/totals"),
    wcFetch<WcCoupon[]>("/coupons", { params: { per_page: 100 } }),
    wpFetch<RawWpPost[]>("/posts", {
      params: { _embed: 1, per_page: 100, status: hasWpAppAuth() ? "any" : "publish" },
    }),
    wpFetch<RawWpTerm[]>("/categories", { params: { per_page: 100, hide_empty: false } }),
    wpFetch<RawWpTerm[]>("/tags", { params: { per_page: 100, hide_empty: false } }),
  ]);

  const rawProducts = productsRes.status === "fulfilled" ? productsRes.value : [];
  const rawCategories = categoriesRes.status === "fulfilled" ? categoriesRes.value : [];
  const catNameById = new Map(rawCategories.map((c) => [c.id, c.name]));

  const categories: Category[] = rawCategories.map((c) => ({
    id: String(c.id),
    name: c.name,
    slug: c.slug,
    parent: c.parent ? catNameById.get(c.parent) || "" : "",
    image: c.image?.src || "",
  }));

  const rawBrands = brandsRes.status === "fulfilled" ? brandsRes.value : [];
  const brands: Brand[] = rawBrands.map((b) => ({
    id: String(b.id),
    name: b.name,
    slug: b.slug,
    image: b.image?.src || "",
  }));

  const rawAttrs = attributesRes.status === "fulfilled" ? attributesRes.value : [];
  const attrTermsResults = await Promise.allSettled(
    rawAttrs.slice(0, 12).map((a) =>
      wcFetch<WcTerm[]>(`/products/attributes/${a.id}/terms`, { params: { per_page: 100 } }),
    ),
  );
  const attributes: AttributeGroup[] = rawAttrs.slice(0, 12).map((a, idx) => {
    const termsRes = attrTermsResults[idx];
    const terms =
      termsRes && termsRes.status === "fulfilled" ? termsRes.value.map((t) => t.name) : [];
    return { id: String(a.id), name: a.name, slug: a.slug, terms };
  });

  const rawTags = tagsRes.status === "fulfilled" ? tagsRes.value : [];
  const tags: TagItem[] = rawTags.map((t) => ({ id: String(t.id), name: t.name, slug: t.slug }));

  const rawOrders = (ordersRes.status === "fulfilled" ? ordersRes.value : []).sort((a, b) => {
    const ta = a.date_created ? Date.parse(a.date_created) : 0;
    const tb = b.date_created ? Date.parse(b.date_created) : 0;
    return tb - ta;
  });
  const orders: Order[] = rawOrders.map((o) => {
    const fullName = [o.billing?.first_name, o.billing?.last_name].filter(Boolean).join(" ");
    const customer = o.billing?.company || fullName || "Customer";
    const items = (o.line_items || []).reduce((sum, li) => sum + Number(li.quantity || 0), 0);
    const tracking = readTrackingMeta(o);
    return {
      id: String(o.number || o.id),
      wpId: o.id,
      customer,
      email: o.billing?.email || "",
      date: formatDateShort(o.date_created),
      items,
      total: Number(o.total || 0),
      status: o.status,
      carrier: tracking.carrier,
      trackingNumber: tracking.trackingNumber,
      shippedDate: tracking.shippedDate,
    };
  });

  const orderStatuses: OrderStatusOption[] =
    totalsRes.status === "fulfilled" && totalsRes.value.length > 0
      ? totalsRes.value.map((t) => ({
          slug: t.slug.replace(/^wc-/, ""),
          name: t.name,
          total: Number(t.total ?? 0),
        }))
      : DEFAULT_WP_ORDER_STATUSES;

  const rawCoupons = couponsRes.status === "fulfilled" ? couponsRes.value : [];
  const coupons: Coupon[] = rawCoupons.map((c) => {
    const hasCat = Array.isArray(c.product_categories) && c.product_categories.length > 0;
    const hasEmail = Array.isArray(c.email_restrictions) && c.email_restrictions.length > 0;
    const assignType = hasEmail ? "customer" : hasCat ? "category" : "all";
    const assignTarget = hasEmail
      ? c.email_restrictions!.join(", ")
      : hasCat
        ? c.product_categories!.map((id) => catNameById.get(id) || `#${id}`).join(", ")
        : "All customers";
    return {
      id: String(c.id),
      code: c.code.toUpperCase(),
      type: c.discount_type === "percent" ? "percent" : "fixed",
      value: Number(c.amount || 0),
      minSpend: Number(c.minimum_amount || 0),
      assignType,
      assignTarget,
      usageLimit: Number(c.usage_limit || 0),
      usedCount: Number(c.usage_count || 0),
      expiry: c.date_expires ? c.date_expires.slice(0, 10) : "",
      active: c.status !== "draft",
    };
  });

  const rawPosts = wpPostsRes.status === "fulfilled" ? wpPostsRes.value : [];
  const posts: WpPost[] = rawPosts
    .filter((p) => p.slug !== "hello-world")
    .map((p) => ({
      id: p.id,
      title: decodeHtml(stripHtml(p.title?.rendered || "")),
      slug: p.slug,
      excerpt: decodeHtml(stripHtml(p.excerpt?.rendered || "")),
      content: stripHtml(p.content?.rendered || ""),
      status: p.status === "publish" ? "publish" : p.status === "trash" ? "trash" : "draft",
      date: formatDateShort(p.date),
      author: p._embedded?.author?.[0]?.name || "Admin",
      featuredImage: p._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "",
      categoryIds: Array.isArray(p.categories) ? p.categories : [],
      tagIds: Array.isArray(p.tags) ? p.tags : [],
    }));

  const postCategories: WpPostTerm[] = (
    wpCatsRes.status === "fulfilled" ? wpCatsRes.value : []
  ).map((c) => ({
    id: c.id,
    name: decodeHtml(c.name),
    slug: c.slug,
    description: decodeHtml(c.description || ""),
    count: Number(c.count ?? 0),
  }));

  const postTags: WpPostTerm[] = (
    wpTagsRes.status === "fulfilled" ? wpTagsRes.value : []
  ).map((t) => ({
    id: t.id,
    name: decodeHtml(t.name),
    slug: t.slug,
    description: decodeHtml(t.description || ""),
    count: Number(t.count ?? 0),
  }));

  // --- Support Tickets (check headless endpoint & WP CPTs) ---
  let tickets: SupportTicket[] = [];
  let ticketsNote: string | null = null;
  if (!process.env.WP_HEADLESS_SECRET) {
    ticketsNote =
      "Add WP_HEADLESS_SECRET to admin-dashboard/.env.local to load WordPress tickets.";
  } else {
    try {
      const tRes = await fetch(`${storeUrl}/wp-json/headless/v1/tickets`, {
        headers: { "x-headless-secret": process.env.WP_HEADLESS_SECRET },
        cache: "no-store",
      });
      if (tRes.ok) {
        const tJson = (await tRes.json()) as { tickets?: Array<Record<string, unknown>> };
        tickets = (tJson.tickets || []).map((t) => ({
          id: String(t.ticket_number || t.id || ""),
          subject: String(t.subject || "Support Ticket"),
          customer: String(t.customer_name || t.customer_email || "Customer"),
          priority: t.priority === "High" ? "High" : t.priority === "Low" ? "Low" : "Normal",
          status:
            String(t.status || "").toLowerCase().includes("resolv") ||
            String(t.status || "").toLowerCase().includes("clos")
              ? "resolved"
              : "open",
          date: formatDateShort(String(t.created_at || "")),
          note: String(t.last_message || t.description || ""),
        }));
      } else {
        ticketsNote = `WordPress tickets endpoint returned HTTP ${tRes.status} (it may require a ?customer_id= filter or an admin list route in WordPress).`;
      }
    } catch {
      ticketsNote = "Could not fetch tickets from WordPress.";
    }
  }

  // --- Enquiries (try headless route & common WP REST routes) ---
  let enquiries: Enquiry[] = [];
  let enquiriesNote: string | null = null;
  const enquiryUrls = [
    process.env.WP_HEADLESS_SECRET ? `${storeUrl}/wp-json/headless/v1/enquiries` : "",
    `${storeUrl}/wp-json/wp/v2/enquiries?per_page=50`,
    `${storeUrl}/wp-json/wp/v2/enquiry?per_page=50`,
  ].filter(Boolean);

  for (const url of enquiryUrls) {
    try {
      const headers: Record<string, string> = {};
      if (url.includes("/headless/v1/") && process.env.WP_HEADLESS_SECRET) {
        headers["x-headless-secret"] = process.env.WP_HEADLESS_SECRET;
      }
      const res = await fetch(url, { headers, cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const list = Array.isArray(json)
          ? json
          : Array.isArray(json?.enquiries)
            ? json.enquiries
            : [];
        if (list.length > 0) {
          enquiries = list.map((e: Record<string, unknown>, idx: number) => ({
            id: String(e.id || `wp-enq-${idx}`),
            name: String(e.name || e.customer_name || (e.title as { rendered?: string })?.rendered || "Enquiry"),
            company: String(e.company || ""),
            email: String(e.email || ""),
            topic: String(e.subject || e.material || e.topic || "Enquiry"),
            qty: Number(e.quantity || e.qty || 0) || null,
            status:
              String(e.status || "").toLowerCase().includes("repl")
                ? "replied"
                : String(e.status || "").toLowerCase().includes("prog")
                  ? "in-progress"
                  : "new",
            date: formatDateShort(String(e.created_at || e.date || "")),
            notes: stripHtml(String(e.message || e.notes || "")),
          }));
          break;
        }
      }
    } catch {
      // try next candidate
    }
  }
  if (enquiries.length === 0) {
    enquiriesNote =
      "WordPress currently only exposes a POST submit route for enquiries — add a GET /wp-json/headless/v1/enquiries route in WordPress to list live enquiries here.";
  }

  return NextResponse.json({
    configured: true,
    wpPostsWriteEnabled: hasWpAppAuth(),
    products: rawProducts.map(mapProduct),
    categories,
    brands,
    attributes,
    tags,
    orders,
    orderStatuses,
    coupons,
    posts,
    postCategories,
    postTags,
    enquiries,
    enquiriesNote,
    tickets,
    ticketsNote,
  });
}
