import { decodeHtml } from "@/lib/wp-rest";
import { wcFetch } from "@/lib/woocommerce";
import type { Category } from "@/types/admin";

type WcTerm = { id: number; name: string; slug: string; parent?: number; count?: number };

export async function fetchCategories(): Promise<Category[]> {
  const terms = await wcFetch<WcTerm[]>("/products/categories", { params: { per_page: 100, hide_empty: false } });
  return terms
    .filter((c) => c.slug !== "uncategorized")
    .map((c) => ({
      id: c.id,
      name: decodeHtml(c.name),
      slug: c.slug,
      parentId: c.parent || 0,
      count: c.count || 0,
    }));
}

export async function fetchAttributes() {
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
