import { cache } from "react";
import { storeFetch, storeFetchWithHeaders } from "@/lib/woocommerce/store-api";
import { getWooStoreUrl } from "@/lib/woocommerce/config";
import type {
  StoreProduct,
  StoreCategory,
  StoreAttribute,
  StoreAttributeTerm,
} from "../types/store-product";
import { withPlainName } from "../utils/product-name";
import { woocommerceApi } from "@/lib/woocommerce/client";
import { isHiddenCategoryId, isHiddenProduct } from "@/data/hidden-ranges";
import type { CategoryRoute } from "@/data/category-routes";

export type ProductListOptions = {
  categoryId?: number | string;
  tagId?: number;
  page?: number;
  perPage?: number;
  search?: string;
  slug?: string;
  featured?: boolean;
};

export async function getStoreProducts(
  options: ProductListOptions = {},
): Promise<{ products: StoreProduct[]; total: number; totalPages: number }> {
  const { categoryId, tagId, page = 1, perPage = 100, search, slug } = options;

  const params: Record<string, string | number> = {
    page,
    per_page: perPage,
  };

  if (categoryId) params.category = categoryId;
  if (tagId) params.tag = tagId;
  if (search) params.search = search;
  if (slug) params.slug = slug;
  if (options.featured !== undefined) params.featured = String(options.featured);

  const { data, total, totalPages } = await storeFetchWithHeaders<StoreProduct[]>(
    "/products",
    { params, revalidate: 86400, tags: ["products"] },
  );

  // Temporarily hidden ranges (e.g. Windsor) stay in WooCommerce but are never listed.
  const products = (data || []).filter((p) => !isHiddenProduct(p)).map(withPlainName);
  return { products, total, totalPages };
}

/** Fetch the full published product catalog across Store API pages (cached per request & ISR). */
export const getAllStoreProducts = cache(async (perPage = 100): Promise<StoreProduct[]> => {
  try {
    const first = await getStoreProducts({ page: 1, perPage });
    const totalPages = Math.max(first.totalPages || 1, 1);

    if (totalPages <= 1) {
      return first.products || [];
    }

    const restPromises = Array.from({ length: totalPages - 1 }, (_, i) =>
      getStoreProducts({ page: i + 2, perPage }),
    );
    const settledRest = await Promise.allSettled(restPromises);
    const restProducts = settledRest
      .filter((res): res is PromiseFulfilledResult<Awaited<ReturnType<typeof getStoreProducts>>> => res.status === 'fulfilled')
      .flatMap((res) => res.value.products || []);

    return [...(first.products || []), ...restProducts];
  } catch (error) {
    console.error("Failed to fetch full product catalog:", error);
    return [];
  }
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Expands canonical category IDs to also catch accidental same-parent WooCommerce duplicates
 * (matching normalized name or `-2`/`-3` duplicate slug suffixes under the same parent).
 */
export function expandCategoryIdsWithDuplicates(
  categoryIds: number[],
  categories: Pick<StoreCategory, 'id' | 'name' | 'slug' | 'parent'>[],
): number[] {
  const expanded = new Set(categoryIds);
  for (const id of categoryIds) {
    const target = categories.find((c) => c.id === id);
    if (!target) continue;
    const normalizedTargetName = target.name.trim().toLowerCase();
    const dupSlugRegex = new RegExp(`^${escapeRegExp(target.slug)}-\\d+$`);
    for (const candidate of categories) {
      if (candidate.parent !== target.parent) continue;
      if (
        candidate.name.trim().toLowerCase() === normalizedTargetName ||
        dupSlugRegex.test(candidate.slug)
      ) {
        expanded.add(candidate.id);
      }
    }
  }
  return Array.from(expanded);
}

/** Fetch category products from the cached full catalog (skipping synthetic placeholder IDs >= 990000). */
export async function getAllStoreProductsByCategory(
  categoryId: number | string,
  options: { maxPages?: number; perPage?: number } = {},
): Promise<StoreProduct[]> {
  const { maxPages = 5, perPage = 100 } = options;

  try {
    const rawIds = String(categoryId)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const validIds = rawIds.filter((id) => id < 990000);
    if (validIds.length === 0) {
      return [];
    }

    const [categories, allCatalog] = await Promise.all([
      getStoreCategories().catch(() => [] as StoreCategory[]),
      getAllStoreProducts(),
    ]);
    const resolvedIds = expandCategoryIdsWithDuplicates(validIds, categories);

    if (allCatalog.length > 0) {
      const idSet = new Set(resolvedIds);
      return allCatalog.filter((p) => p.categories?.some((c) => idSet.has(c.id)));
    }

    const queryCategory = resolvedIds.join(',');
    const first = await getStoreProducts({ categoryId: queryCategory, page: 1, perPage });
    const lastPage = Math.min(first.totalPages || 1, maxPages);

    if (lastPage <= 1) {
      return first.products || [];
    }

    const restPromises = Array.from({ length: lastPage - 1 }, (_, i) =>
      getStoreProducts({ categoryId: queryCategory, page: i + 2, perPage }),
    );

    const settledRest = await Promise.allSettled(restPromises);
    const restProducts = settledRest
      .filter((res): res is PromiseFulfilledResult<Awaited<ReturnType<typeof getStoreProducts>>> => res.status === 'fulfilled')
      .flatMap((res) => res.value.products || []);

    return [...(first.products || []), ...restProducts];
  } catch (error) {
    console.error(`Failed to fetch category products for ${categoryId}:`, error);
    throw error;
  }
}

/** Products listed on a category page, including the parent-category fallback some routes use. */
export async function getRouteProducts(
  route: Pick<CategoryRoute, 'categoryId' | 'categorySlug' | 'fallbackExcludeCategoryIds'>,
): Promise<StoreProduct[]> {
  if (route.categorySlug) {
    const catalog = await getAllStoreProducts();
    // An empty catalogue means the request failed; throw so the last good page keeps being served.
    if (catalog.length === 0) throw new Error(`No catalogue available for category "${route.categorySlug}"`);
    return catalog.filter((p) => p.categories?.some((c) => c.slug === route.categorySlug));
  }

  const products = await getAllStoreProductsByCategory(route.categoryId);
  if (products.length > 0 || !route.fallbackExcludeCategoryIds) return products;

  const { parentCategoryId, excludeCategoryIds } = route.fallbackExcludeCategoryIds;
  const parentProducts = await getAllStoreProductsByCategory(parentCategoryId);
  return parentProducts.filter((p) => !p.categories?.some((c) => excludeCategoryIds.includes(c.id)));
}

export const getStoreProductBySlug = cache(async (
  slug: string,
): Promise<StoreProduct | null> => {
  try {
    const allCatalog = await getAllStoreProducts();
    const fromCatalog = allCatalog.find((p) => p.slug === slug);
    if (fromCatalog) return fromCatalog;

    const products = await storeFetch<StoreProduct[]>("/products", {
      params: { slug },
      revalidate: 86400,
      tags: ["products", `product-${slug}`],
    });
    if (!products || products.length === 0) return null;
    const product = products[0] ?? null;
    return product && !isHiddenProduct(product) ? withPlainName(product) : null;
  } catch (error) {
    console.error(`Error in getStoreProductBySlug("${slug}"):`, error);
    return null;
  }
});

export const getStoreProductById = cache(async (
  id: number,
): Promise<StoreProduct> => {
  const allCatalog = await getAllStoreProducts();
  const fromCatalog = allCatalog.find((p) => p.id === id);
  if (fromCatalog) return fromCatalog;

  return withPlainName(await storeFetch<StoreProduct>(`/products/${id}`, {
    revalidate: 86400,
    tags: ["products", `product-${id}`],
  }));
});

export async function getStoreCategories(): Promise<StoreCategory[]> {
  return storeFetch<StoreCategory[]>("/products/categories", {
    params: { per_page: 100 },
    revalidate: 86400,
    tags: ["categories"],
  });
}

export const getStoreCategoryById = cache(async (
  id: number,
): Promise<StoreCategory | null> => {
  if (!Number.isFinite(id) || id <= 0 || id >= 990000) return null;
  try {
    const categories = await getStoreCategories();
    const match = categories.find((c) => c.id === id);
    if (match) return match;

    return await storeFetch<StoreCategory>(`/products/categories/${id}`, {
      revalidate: 86400,
      tags: ["categories", `category-${id}`],
    });
  } catch (error) {
    return null;
  }
});

export const getStoreAttributes = cache(async (): Promise<StoreAttribute[]> => {
  return storeFetch<StoreAttribute[]>("/products/attributes", {
    revalidate: 86400,
    tags: ["attributes"],
  });
});

export const getStoreAttributeTerms = cache(async (
  attributeId: number,
): Promise<StoreAttributeTerm[]> => {
  return storeFetch<StoreAttributeTerm[]>(
    `/products/attributes/${attributeId}/terms`,
    {
      params: { per_page: 100 },
      revalidate: 86400,
      tags: ["attributes", `attribute-${attributeId}`],
    },
  );
});

export async function getFeaturedStoreProducts(
  limit = 4,
): Promise<StoreProduct[]> {
  // Rely exclusively on the Best Sellers category (ID 159)
  const { products } = await getStoreProducts({ perPage: limit, categoryId: 159 });
  return (products || []).slice(0, limit);
}

/** Prefer WooCommerce-generated thumbnails over full-size PNGs. */
export function getProductImageUrl(
  product: StoreProduct,
  size: "thumb" | "full" = "thumb",
): string {
  const image = product.images[0];
  if (!image) return "";
  if (size === "full") return image.src;
  return image.thumbnail || image.src;
}

export type CustomTab = {
  title: string;
  id: string;
  content: string;
};

/** Fetch custom product tabs (e.g., YIKES Custom Product Tabs) via the authenticated v3 API. */
export type RestProductMetaRecord = {
  id: number;
  name?: string;
  regular_price?: string;
  categories?: { id: number; name: string; slug: string }[];
  upsell_ids?: number[];
  cross_sell_ids?: number[];
  meta_data?: { key: string; value: unknown }[];
};

/**
 * Fetch lightweight REST v3 product metadata (tier pricing, hex values, custom tabs, linked products)
 * across the catalog in 3 cached pages so builds and category/PDP renders don't spam WooCommerce.
 */
export const getAllRestProducts = cache(async (): Promise<RestProductMetaRecord[]> => {
  if (!process.env.WOOCOMMERCE_CONSUMER_KEY || !process.env.WOOCOMMERCE_CONSUMER_SECRET) {
    return [];
  }

  try {
    const pages = [1, 2, 3];
    const results: RestProductMetaRecord[] = [];
    for (const page of pages) {
      const pageItems = await woocommerceApi.request<RestProductMetaRecord[]>('/products', {
        params: {
          per_page: 100,
          page,
          _fields: 'id,name,regular_price,categories,upsell_ids,cross_sell_ids,meta_data',
        },
        revalidate: 86400,
        tags: ['products'],
      });
      if (!Array.isArray(pageItems) || pageItems.length === 0) break;
      results.push(...pageItems.map(withPlainName));
      if (pageItems.length < 100) break;
    }
    return results;
  } catch (error) {
    console.warn('Failed to fetch REST product catalog meta:', error);
    return [];
  }
});

/**
 * Authenticated v3 product record (meta_data holds B2B King tiers, custom tabs, and linked product IDs).
 * Reads from the cached catalog batch first, falling back to single-product REST if absent.
 */
export const getRestProductMeta = cache(async (
  productId: number,
): Promise<RestProductMetaRecord | null> => {
  try {
    const allRest = await getAllRestProducts();
    const fromBatch = allRest.find((p) => p.id === productId);
    if (fromBatch) return fromBatch;

    return await woocommerceApi.request(`/products/${productId}`, {
      revalidate: 86400,
      tags: ["products", `product-${productId}`],
    });
  } catch (error) {
    console.warn(`Failed to fetch REST product meta for ${productId}:`, error);
    return null;
  }
});

/** The page title and description set in the admin panel or by its spreadsheet upload. Blank when not set. */
export async function getProductSeo(productId: number): Promise<{ title: string; description: string }> {
  const product = await getRestProductMeta(productId);
  const read = (key: string) => String(product?.meta_data?.find((m) => m.key === key)?.value ?? '').trim();
  return { title: read('abbeygate_seo_title'), description: read('abbeygate_seo_description') };
}

export const getProductCustomTabs = cache(async (
  productId: number,
): Promise<CustomTab[]> => {
  try {
    const product = await getRestProductMeta(productId);
    const tabsMeta = product?.meta_data?.find(meta => meta.key === 'yikes_woo_products_tabs');
    
    if (tabsMeta && Array.isArray(tabsMeta.value)) {
      return tabsMeta.value;
    }
  } catch (error) {
    console.error(`Failed to fetch custom tabs for product ${productId}:`, error);
  }
  return [];
});

export type SitemapProduct = {
  id: number;
  slug: string;
  modified?: string;
};

/**
 * Lightweight, dynamically paginated product fetch for XML sitemap generation.
 * Queries the public WP REST endpoint for only the required fields (id, slug, modified)
 * so we avoid transferring massive image/description payloads and capture genuine modified dates.
 */
export async function getSitemapProducts(): Promise<SitemapProduct[]> {
  const storeUrl = getWooStoreUrl();
  try {
    const page1Url = new URL(`${storeUrl}/wp-json/wp/v2/product`);
    page1Url.searchParams.set("per_page", "100");
    page1Url.searchParams.set("page", "1");
    page1Url.searchParams.set("status", "publish");
    page1Url.searchParams.set("_fields", "id,slug,modified,status,product_cat");

    const res1 = await fetch(page1Url.toString(), { next: { revalidate: 3600 } });
    if (!res1.ok) {
      throw new Error(`Failed to fetch products page 1: ${res1.status}`);
    }

    const totalPages = parseInt(res1.headers.get("x-wp-totalpages") || "1", 10);
    const page1Products = (await res1.json()) as Array<{
      id: number;
      slug: string;
      modified: string;
      status?: string;
      product_cat?: number[];
    }>;

    const allWpProducts = [...page1Products];

    if (totalPages > 1) {
      const restPromises = [];
      for (let page = 2; page <= totalPages; page++) {
        const pageUrl = new URL(page1Url.toString());
        pageUrl.searchParams.set("page", String(page));
        restPromises.push(
          fetch(pageUrl.toString(), { next: { revalidate: 3600 } })
            .then(async (res) => {
              if (!res.ok) return [];
              return (await res.json()) as typeof page1Products;
            })
            .catch(() => [])
        );
      }
      const restResults = await Promise.all(restPromises);
      for (const pageItems of restResults) {
        allWpProducts.push(...pageItems);
      }
    }

    const uniqueBySlug = new Map<string, SitemapProduct>();
    for (const p of allWpProducts) {
      const inHiddenRange = Array.isArray(p.product_cat) && p.product_cat.some(isHiddenCategoryId);
      if (p.slug && (!p.status || p.status === "publish") && !inHiddenRange) {
        uniqueBySlug.set(p.slug, {
          id: p.id,
          slug: p.slug,
          modified: p.modified,
        });
      }
    }

    if (uniqueBySlug.size > 0) {
      return Array.from(uniqueBySlug.values());
    }
  } catch (error) {
    console.error("Failed to fetch sitemap products via WP REST API, falling back to Store API:", error);
  }

  // Fallback: Dynamically paginate through storeFetchWithHeaders
  try {
    const first = await getStoreProducts({ perPage: 100, page: 1 });
    const totalPages = Math.max(first.totalPages, 1);
    const restPromises = [];
    for (let page = 2; page <= totalPages; page++) {
      restPromises.push(getStoreProducts({ perPage: 100, page }));
    }
    const rest = await Promise.all(restPromises);
    const allStoreProducts = [first.products, ...rest.flatMap((r) => r.products)].flat();

    const uniqueMap = new Map<string, SitemapProduct>();
    for (const p of allStoreProducts) {
      if (p.slug) {
        uniqueMap.set(p.slug, {
          id: p.id,
          slug: p.slug,
        });
      }
    }
    return Array.from(uniqueMap.values());
  } catch (fallbackError) {
    console.error("Fallback store products fetch also failed:", fallbackError);
    return [];
  }
}

