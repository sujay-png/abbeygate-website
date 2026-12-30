import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { mapCoupon, type WcCoupon } from "@/lib/coupon";
import { PRODUCT_FIELDS, mapOrder, mapPost, mapProduct, type RawWpPost, type WcOrder, type WcProduct } from "@/lib/mappers";
import { wcFetch } from "@/lib/woocommerce";
import { decodeHtml, hasWpAppAuth, wpFetch } from "@/lib/wp-rest";
import { DEFAULT_ORDER_STATUSES } from "@/data/order-statuses";
import type { AdminState } from "@/types/admin";

type WcTerm = { id: number; name: string; slug: string; parent?: number; count?: number };

async function fetchProducts(status: "any" | "trash"): Promise<WcProduct[]> {
  const all: WcProduct[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = await wcFetch<WcProduct[]>("/products", {
      params: { per_page: 100, page, status, orderby: "date", order: "desc", _fields: PRODUCT_FIELDS },
    });
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

async function fetchAttributes() {
  const groups = await wcFetch<WcTerm[]>("/products/attributes");
  return Promise.all(
    groups.map(async (a) => ({
      id: a.id,
      name: a.name,
      terms: (
        await wcFetch<WcTerm[]>(`/products/attributes/${a.id}/terms`, { params: { per_page: 100 } })
      ).map((t) => decodeHtml(t.name)),
    })),
  );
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

    const [products, binned, categories, attributes, orders, statuses, coupons, posts] = await Promise.all([
      fetchProducts("any"),
      section("the Bin", fetchProducts("trash"), []),
      section(
        "categories",
        wcFetch<WcTerm[]>("/products/categories", { params: { per_page: 100, hide_empty: false } }),
        [],
      ),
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
    ]);

    const data: AdminState & { unavailable: string[] } = {
      products: [...products, ...binned].map(mapProduct),
      categories: categories
        .filter((c) => c.slug !== "uncategorized")
        .map((c) => ({
          id: c.id,
          name: decodeHtml(c.name),
          slug: c.slug,
          parentId: c.parent || 0,
          count: c.count || 0,
        })),
      attributes,
      orders: orders.filter((o) => o.status !== "checkout-draft").map(mapOrder),
      orderStatuses: statuses.length
        ? statuses
            .map((s) => ({ slug: s.slug.replace(/^wc-/, ""), name: s.name }))
            .filter((s) => s.slug !== "checkout-draft")
        : DEFAULT_ORDER_STATUSES,
      coupons: coupons.map((c) => mapCoupon(c)),
      posts: posts.filter((p) => p.slug !== "hello-world").map(mapPost),
      canEditMedia,
      unavailable,
    };
    return NextResponse.json(data);
  } catch (err) {
    return errorResponse(err, "The website could not be reached.");
  }
}
