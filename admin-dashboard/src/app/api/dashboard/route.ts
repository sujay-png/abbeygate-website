import { NextResponse } from "next/server";
import { StoreError, errorResponse } from "@/lib/api-error";
import { mapCoupon, type WcCoupon } from "@/lib/coupon";
import { PRODUCT_FIELDS, mapOrder, mapPost, mapProduct, type RawWpPost, type WcOrder, type WcProduct } from "@/lib/mappers";
import { mapInbox, type RawInbox } from "@/lib/inbox";
import { fetchAttributes, fetchCategories } from "@/lib/store-lists";
import { wcFetch } from "@/lib/woocommerce";
import { hasWpAppAuth, wpFetch } from "@/lib/wp-rest";
import { DEFAULT_ORDER_STATUSES } from "@/data/order-statuses";
import type { AdminState, Inbox } from "@/types/admin";

async function fetchProducts(status: "any" | "trash"): Promise<WcProduct[]> {
  const load = (page: number) =>
    wcFetch<WcProduct[]>("/products", {
      params: { per_page: 100, page, status, orderby: "date", order: "desc", _fields: PRODUCT_FIELDS },
    });
  // Each page takes WordPress about two seconds, so the usual number is loaded together.
  const together = status === "any" ? 3 : 1;
  const pages = await Promise.all(Array.from({ length: together }, (_, i) => load(i + 1)));
  for (let page = together + 1; page <= 20 && pages[pages.length - 1].length === 100; page += 1) {
    pages.push(await load(page));
  }
  // A product added while loading can push another onto two pages.
  return [...new Map(pages.flat().map((p) => [p.id, p])).values()];
}

async function fetchInbox(): Promise<Inbox | null> {
  if (!hasWpAppAuth()) return null;
  try {
    return mapInbox(await wpFetch<RawInbox>("/staff/inbox", { namespace: "headless/v1" }));
  } catch (err) {
    // The WordPress snippet (wordpress/staff-inbox.php) is not switched on.
    if (err instanceof StoreError && err.status === 404) return null;
    throw err;
  }
}

export async function GET() {
  try {
    const unavailable: string[] = [];
    /** Reports a failed section by name, so an outage never looks like an empty list. */
    const section = async <T,>(label: string, run: Promise<T>, fallback: T): Promise<T> => {
      try {
        return await run;
      } catch (err) {
        console.error(`[admin-dashboard] Could not load ${label}`, err);
        unavailable.push(label);
        return fallback;
      }
    };
    const canEditMedia = hasWpAppAuth();

    const [products, binned, categories, attributes, orders, statuses, coupons, posts, inbox] = await Promise.all([
      fetchProducts("any"),
      section("the Bin", fetchProducts("trash"), []),
      section("categories", fetchCategories(), []),
      section("product options", fetchAttributes(), []),
      section(
        "orders",
        wcFetch<WcOrder[]>("/orders", { params: { per_page: 100, orderby: "date", order: "desc" } }),
        [],
      ),
      wcFetch<Array<{ slug: string; name: string }>>("/reports/orders/totals").catch(() => []),
      section("coupons", wcFetch<WcCoupon[]>("/coupons", { params: { per_page: 100 } }), []),
      section(
        "blog posts",
        wpFetch<RawWpPost[]>("/posts", {
          params: canEditMedia
            ? { _embed: "wp:featuredmedia", per_page: 100, status: "publish,draft,pending,future", context: "edit" }
            : { _embed: "wp:featuredmedia", per_page: 100 },
        }),
        [],
      ),
      section("enquiries and tickets", fetchInbox(), null),
    ]);

    const data: AdminState & { unavailable: string[] } = {
      products: [...products, ...binned].map(mapProduct),
      categories,
      attributes,
      orders: orders.filter((o) => o.status !== "checkout-draft").map(mapOrder),
      orderStatuses: statuses.length
        ? statuses
            .map((s) => ({ slug: s.slug.replace(/^wc-/, ""), name: s.name }))
            .filter((s) => s.slug !== "checkout-draft")
        : DEFAULT_ORDER_STATUSES,
      coupons: coupons.map((c) => mapCoupon(c)),
      posts: posts.filter((p) => p.slug !== "hello-world").map(mapPost),
      inbox,
      canEditMedia,
      unavailable,
    };
    return NextResponse.json(data);
  } catch (err) {
    return errorResponse(err, "The website could not be reached.");
  }
}
