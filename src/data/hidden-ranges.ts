/**
 * Ranges temporarily hidden from the storefront.
 *
 * The products stay published in WooCommerce: we only stop the website from
 * listing, linking to or serving them. To bring a range back, remove its entry
 * here and redeploy (or revalidate the "products" cache tag).
 *
 * Windsor: hidden Dec 2026, planned to come back in a mid-year relaunch.
 */
export type HiddenRange = {
  /** Lowercase keyword matched against WooCommerce category slugs (e.g. "windsor" matches "windsor-collection"). */
  keyword: string;
  /** WooCommerce category IDs for the range. */
  categoryIds: number[];
  /** Site paths for the range's collection pages. */
  paths: string[];
};

export const HIDDEN_RANGES: HiddenRange[] = [
  { keyword: 'windsor', categoryIds: [140], paths: ['/collection/windsor'] },
];

const HIDDEN_CATEGORY_IDS = new Set(HIDDEN_RANGES.flatMap((r) => r.categoryIds));
const HIDDEN_KEYWORDS = HIDDEN_RANGES.map((r) => r.keyword);
const HIDDEN_PATHS = new Set(HIDDEN_RANGES.flatMap((r) => r.paths));

export function isHiddenCategory(category: { id?: number; slug?: string }): boolean {
  if (typeof category.id === 'number' && HIDDEN_CATEGORY_IDS.has(category.id)) return true;
  const slug = category.slug?.toLowerCase() ?? '';
  return HIDDEN_KEYWORDS.some((k) => slug.includes(k));
}

/** True if the product belongs to a hidden range. */
export function isHiddenProduct(product: { categories?: { id?: number; slug?: string }[] } | null | undefined): boolean {
  return Boolean(product?.categories?.some(isHiddenCategory));
}

export function isHiddenCategoryId(id: number): boolean {
  return HIDDEN_CATEGORY_IDS.has(id);
}

export function isHiddenPath(path: string): boolean {
  const normalized = path.replace(/\/+$/, '') || '/';
  return HIDDEN_PATHS.has(normalized);
}
