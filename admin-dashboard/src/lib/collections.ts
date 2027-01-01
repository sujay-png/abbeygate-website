/** Two WooCommerce categories that the storefront turns into special pages. */
export const COLLECTIONS = {
  // The storefront takes 50% off products in this category. A second, unused "Outlet" category also exists.
  outlet: { slug: "outlet", label: "Outlet" },
  bestSellers: { slug: "collection-best-sellers", label: "Best Sellers" },
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;

export const isCollectionKey = (value: unknown): value is CollectionKey =>
  typeof value === "string" && value in COLLECTIONS;

/**
 * Categories the storefront's code relies on, so the panel only lets these be renamed:
 * those with their own page (src/data/category-routes.ts), and those read by slug for
 * pricing (foil-blocked), recommendations and filters.
 */
const WEBSITE_CATEGORY_IDS = new Set([
  17, 18, 19, 39, 43, 44, 45, 47, 48, 49, 50, 51, 52, 53, 54, 55, 140, 153, 159, 164, 170, 172, 173, 176, 177, 178, 179,
  181, 182, 183,
]);
const WEBSITE_CATEGORY_SLUGS = new Set<string>([
  ...Object.values(COLLECTIONS).map((c) => c.slug),
  "uncategorized",
  "foil-blocked",
  "dpp",
  "wtv",
  "desk-diaries",
]);

export const usedByWebsite = (category: { id: number; slug: string }) =>
  WEBSITE_CATEGORY_IDS.has(category.id) || WEBSITE_CATEGORY_SLUGS.has(category.slug);
