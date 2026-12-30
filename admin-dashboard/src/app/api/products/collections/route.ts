import { NextResponse } from "next/server";
import { StoreError, UserError, errorResponse } from "@/lib/api-error";
import { COLLECTIONS, isCollectionKey } from "@/lib/collections";
import { wcFetch } from "@/lib/woocommerce";

export const maxDuration = 60;

/** Small, because the WordPress host struggles with large batches. */
const MAX_PRODUCTS = 20;

/** Adds products to, or removes them from, Outlet or Best Sellers. Their other categories are kept. */
export async function POST(req: Request) {
  try {
    const { ids, collection, on } = (await req.json()) as { ids?: number[]; collection?: unknown; on?: boolean };
    if (!isCollectionKey(collection) || !Array.isArray(ids) || ids.length === 0 || ids.length > MAX_PRODUCTS) {
      throw new UserError("Choose between 1 and 20 products.");
    }
    const { slug } = COLLECTIONS[collection];
    const [category] = await wcFetch<Array<{ id: number; slug: string }>>("/products/categories", {
      params: { slug, hide_empty: false },
    });
    if (category?.slug !== slug) throw new StoreError(`Category "${slug}" not found`);

    const products = await wcFetch<Array<{ id: number; categories: Array<{ id: number }> }>>("/products", {
      params: { include: ids.join(","), per_page: 100, status: "any", _fields: "id,categories" },
    });
    const result = await wcFetch<{
      update?: Array<{ id: number; categories?: Array<{ id: number }>; error?: unknown }>;
    }>("/products/batch", {
      method: "POST",
      body: {
        update: products.map((p) => {
          const others = p.categories.map((c) => c.id).filter((id) => id !== category.id);
          return { id: p.id, categories: (on ? [...others, category.id] : others).map((id) => ({ id })) };
        }),
      },
    });
    const saved = (result.update || []).filter((p) => !p.error && p.categories);
    if (saved.length < ids.length) console.error("[admin-dashboard] Collection update incomplete", result);
    return NextResponse.json({
      products: saved.map((p) => ({ id: p.id, categoryIds: p.categories!.map((c) => c.id) })),
      failed: ids.length - saved.length,
    });
  } catch (err) {
    return errorResponse(err, "The products could not be updated.");
  }
}
