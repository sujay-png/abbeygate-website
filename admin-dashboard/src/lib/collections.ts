/** Two WooCommerce categories that the storefront turns into special pages. */
export const COLLECTIONS = {
  // The storefront takes 50% off products in this category. A second, unused "Outlet" category also exists.
  outlet: { slug: "outlet", label: "Outlet" },
  bestSellers: { slug: "collection-best-sellers", label: "Best Sellers" },
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;

export const isCollectionKey = (value: unknown): value is CollectionKey =>
  typeof value === "string" && value in COLLECTIONS;
