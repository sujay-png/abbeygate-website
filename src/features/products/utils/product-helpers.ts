import type { StoreProduct, ProductFilters, FilterParamKey } from "../types/store-product";
import { FILTER_TAXONOMY_MAP, MATCH_ALL_TAXONOMIES } from "../types/store-product";
import { getParentColourSlug } from "./color-helpers";
import { applyOutletToRange, isOutletProduct } from "./outlet";
import { detectProductBounds } from "./detect-product-bounds";
import type { ProductImageBounds } from "./corner-clips";

export function getProductPhysicalDimensionsMm(product: StoreProduct): { width: number; height: number } {
  const sizeAttribute = product.attributes?.find((attr: any) =>
    attr.taxonomy === 'pa_size' || attr.slug === 'pa_size' || attr.name?.toLowerCase() === 'size'
  );
  const terms: string[] = [];
  if (sizeAttribute) {
    if (Array.isArray((sizeAttribute as any).terms)) {
      (sizeAttribute as any).terms.forEach((t: any) => {
        if (t?.slug) terms.push(String(t.slug).toLowerCase());
        if (t?.name) terms.push(String(t.name).toLowerCase());
      });
    }
    if (Array.isArray((sizeAttribute as any).options)) {
      (sizeAttribute as any).options.forEach((o: any) => {
        if (o) terms.push(String(o).toLowerCase());
      });
    }
    if (typeof (sizeAttribute as any).value === 'string') {
      terms.push((sizeAttribute as any).value.toLowerCase());
    }
  }

  const nameLower = (product.name || '').toLowerCase();
  const slugLower = (product.slug || '').toLowerCase();
  const allText = [nameLower, slugLower, ...terms].join(' ');

  if (allText.includes('a4')) {
    return { width: 210, height: 297 };
  }
  if (allText.includes('quarto')) {
    return { width: 210, height: 260 };
  }
  if (allText.includes('pocket')) {
    return { width: 90, height: 140 };
  }
  if (allText.includes('slim')) {
    return { width: 80, height: 170 };
  }

  // Default fallback (e.g. A5)
  return { width: 148, height: 210 };
}

export function sanitizeImageUrl(url?: string | null): string {
  if (!url) return '';
  return url.replace(/ /g, '%20');
}

/** Check if product is a bi-colour diary / notebook (e.g. Dorchester Bicolour, SKU NB-BK / NB-BL) */
export function isBicolourProduct(product?: { sku?: string; name?: string; slug?: string } | null): boolean {
  if (!product) return false;
  const sku = (product.sku || '').toUpperCase();
  const name = (product.name || '').toLowerCase();
  const slug = (product.slug || '').toLowerCase();
  
  if (sku.startsWith('NB-BK') || sku.startsWith('NB-BL') || sku.startsWith('NB-')) {
    if (name.includes('bicolour') || name.includes('bi-color') || name.includes('bicolor') || slug.includes('bicolour') || slug.includes('bi-color') || slug.includes('bicolor')) {
      return true;
    }
  }
  return name.includes('bicolour') || name.includes('bi-color') || name.includes('bicolor') || slug.includes('bicolour') || slug.includes('bi-color') || slug.includes('bicolor');
}

/** Check if product is a Horizon diary (e.g. Dorchester Horizon, SKU HZ-BK) */
export function isHorizonProduct(product?: { sku?: string; name?: string; slug?: string } | null): boolean {
  if (!product) return false;
  const sku = (product.sku || '').toUpperCase();
  const name = (product.name || '').toLowerCase();
  const slug = (product.slug || '').toLowerCase();

  return sku.startsWith('HZ-') || name.includes('horizon') || slug.includes('horizon');
}
export function productMatchesFilters(
  product: StoreProduct,
  filters: ProductFilters,
): boolean {
  for (const [param, taxonomy] of Object.entries(FILTER_TAXONOMY_MAP) as [
    FilterParamKey,
    string,
  ][]) {
    const selected = filters[param];
    if (!selected?.length) continue;

    const productSlugs = product.attributes
      .filter((attr) => attr.taxonomy === taxonomy)
      .flatMap((attr) => attr.terms.map((t) => t.slug));

    const matchMode = MATCH_ALL_TAXONOMIES.has(taxonomy) ? "every" : "some";
    const hasMatch = selected[matchMode]((s) => {
      let normSelected = taxonomy === 'pa_collection' ? s.toLowerCase().replace(/-collection$/, '') : s.toLowerCase();
      if (taxonomy === 'pa_colour') {
        normSelected = getParentColourSlug(normSelected);
      }
      return productSlugs.some((ps) => {
        let normProductSlug = taxonomy === 'pa_collection' ? ps.toLowerCase().replace(/-collection$/, '') : ps.toLowerCase();
        if (taxonomy === 'pa_colour') {
          normProductSlug = getParentColourSlug(normProductSlug);
        }
        return normProductSlug === normSelected;
      });
    });
    if (!hasMatch) return false;
  }

  return true;
}

export function countProductsForTerm(
  products: StoreProduct[],
  taxonomy: string,
  termSlug: string,
  filters: ProductFilters,
  currentFilterKey: FilterParamKey,
): number {
  let normTermSlug = taxonomy === 'pa_collection' ? termSlug.toLowerCase().replace(/-collection$/, '') : termSlug.toLowerCase();
  if (taxonomy === 'pa_colour') {
    normTermSlug = getParentColourSlug(normTermSlug);
  }

  return products.filter((product) => {
    const productSlugs = product.attributes
      .filter((attr) => attr.taxonomy === taxonomy)
      .flatMap((attr) => attr.terms.map((t) => t.slug));

    const matchesTerm = productSlugs.some((ps) => {
      let normPs = taxonomy === 'pa_collection' ? ps.toLowerCase().replace(/-collection$/, '') : ps.toLowerCase();
      if (taxonomy === 'pa_colour') {
        normPs = getParentColourSlug(normPs);
      }
      return normPs === normTermSlug;
    });

    if (!matchesTerm) return false;

    for (const [param, tax] of Object.entries(FILTER_TAXONOMY_MAP) as [
      FilterParamKey,
      string,
    ][]) {
      // Match-all taxonomies (Features) keep their other selections applied, so counts show how far each extra feature narrows the list.
      if (param === currentFilterKey && !MATCH_ALL_TAXONOMIES.has(tax)) continue;
      const selected = filters[param];
      if (!selected?.length) continue;

      const slugs = product.attributes
        .filter((attr) => attr.taxonomy === tax)
        .flatMap((attr) => attr.terms.map((t) => t.slug));

      const matchMode = MATCH_ALL_TAXONOMIES.has(tax) ? "every" : "some";
      const hasMatch = selected[matchMode]((s) => {
        let normSelected = tax === 'pa_collection' ? s.toLowerCase().replace(/-collection$/, '') : s.toLowerCase();
        if (tax === 'pa_colour') {
          normSelected = getParentColourSlug(normSelected);
        }
        return slugs.some((slug) => {
          let normSlug = tax === 'pa_collection' ? slug.toLowerCase().replace(/-collection$/, '') : slug.toLowerCase();
          if (tax === 'pa_colour') {
            normSlug = getParentColourSlug(normSlug);
          }
          return normSlug === normSelected;
        });
      });

      if (!hasMatch) return false;
    }

    return true;
  }).length;
}

export function parseFiltersFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): ProductFilters {
  const filters: ProductFilters = {};

  for (const key of Object.keys(FILTER_TAXONOMY_MAP) as FilterParamKey[]) {
    const value = params[key];
    if (!value) continue;
    const raw = Array.isArray(value) ? value[0] : value;
    filters[key] = raw.split(",").map((s) => s.trim()).filter(Boolean);
  }

  return filters;
}

export function filtersToSearchParams(filters: ProductFilters): URLSearchParams {
  const params = new URLSearchParams();

  for (const [key, values] of Object.entries(filters) as [FilterParamKey, string[]][]) {
    if (values?.length) {
      params.set(key, values.join(","));
    }
  }

  return params;
}

export function stripHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, "")
    // Decode ampersands first in case of double-encoding (e.g. &amp;#8216;)
    .replace(/&amp;/gi, "&")
    .replace(/&#038;/g, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, " ")
    .replace(/&#8211;?/g, "–")
    .replace(/&#8212;?/g, "—")
    .replace(/&#8216;?/g, "'")
    .replace(/&#8217;?/g, "'")
    .replace(/&#8220;?/g, '"')
    .replace(/&#8221;?/g, '"')
    .replace(/&#39;?/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns CSS transform values needed to normalise a product image on the PLP.
 *
 * Rules (verified against WooCommerce media assets):
 *  - All Luggage Tags (Chelsea, Windsor, Dorchester) are already horizontal 1200×1200
 *    with consistent padding → keep unrotated (rotate 0, imagePadding 4).
 *  - All Key Fobs (Oval & Rectangle) already have the split-ring on the LEFT →
 *    keep unflipped (scaleX 1) so PLP matches PDP.
 *
 * imagePadding: extra CSS padding (%) to apply to the image container to visually
 * normalise the product size relative to other items on the PLP. A larger padding
 * makes the product appear smaller (i.e. consistent with products that naturally
 * have more whitespace in their photos).
 *
 * Note: This ONLY affects CSS rendering on the PLP; the original image URLs fed
 * into the customiser (PDP) are untouched, so bounding-box calculations remain accurate.
 */
export type ProductImageTransform = {
  rotate: 0 | 90 | -90 | 180;
  scaleX: 1 | -1;
  /** Extra padding (%) added to the image container to normalise visual product scale on PLP */
  imagePadding: number;
};

export function getProductImageTransform(product: StoreProduct): ProductImageTransform {
  const nameLower = product.name.toLowerCase();
  const categorySlugs = product.categories.map(c => c.slug.toLowerCase());

  const hasCategory = (...slugs: string[]) => slugs.some(s => categorySlugs.includes(s));
  const nameIncludes = (...terms: string[]) => terms.every(t => nameLower.includes(t));

  // All luggage tags (Chelsea, Windsor, Dorchester) are shot horizontal on 1200×1200 canvases
  if (hasCategory('luggage-tags', 'luggage-tag') || nameIncludes('luggage')) {
    return { rotate: 0, scaleX: 1, imagePadding: 4 };
  }

  return { rotate: 0, scaleX: 1, imagePadding: 0 };
}


export function getProductBaseAmount(product: StoreProduct): number {
  if (!product?.prices?.price) return 0;
  const minorUnit = product.prices.currency_minor_unit ?? 2;
  const parsed = parseInt(product.prices.price, 10);
  if (Number.isNaN(parsed)) return 0;
  const price = parsed / Math.pow(10, minorUnit);
  // product.prices.price is inc-VAT by default, return ex-VAT for internal logic
  return price / 1.2;
}

/** Ex-VAT prices for a listing card: `minAmount` at the largest quantity threshold, `amount` at the smallest. */
export function getListingPrices(
  product: StoreProduct,
): {
  amount: number;
  minAmount?: number;
  minAmountQuantity?: number;
  /** Outlet only: the standard prices to show as "was". */
  standardAmount?: number;
  standardMinAmount?: number;
} {
  const range = product.base_price_range;
  if (range) {
    return {
      amount: range.single,
      minAmount: range.bulk,
      minAmountQuantity: range.bulkQuantity,
      ...(range.standardSingle !== undefined && {
        standardAmount: range.standardSingle,
        standardMinAmount: range.standardBulk,
      }),
    };
  }

  const amount = getProductBaseAmount(product);
  if (!isOutletProduct(product)) return { amount };
  const outlet = applyOutletToRange({ bulk: amount, bulkQuantity: 1, single: amount });
  return { amount: outlet.single, standardAmount: amount };
}

export function getLogoAnchorsFromMm(widthMm: number, heightMm: number) {
  const aspectRatio = widthMm / Math.max(heightMm, 1);
  
  // Studio product photography standard frames books to occupy ~79% of the square canvas (y: 10.0% to 89.0%)
  const visualHeight = 79;
  const visualWidth = Math.min(visualHeight * aspectRatio, 80);
  
  const whiteSpaceX = (100 - visualWidth) / 2;
  const whiteSpaceY = (100 - visualHeight) / 2;
  
  // Inner margin from the edge of the book (e.g. 6% of container)
  const margin = 6;
  
  return {
    safeLeft: whiteSpaceX + margin,
    safeRight: 100 - (whiteSpaceX + margin),
    safeTop: whiteSpaceY + margin,
    safeBottom: 100 - (whiteSpaceY + margin),
    bookLeft: whiteSpaceX,
    bookRight: 100 - whiteSpaceX,
    bookTop: whiteSpaceY,
    bookBottom: 100 - whiteSpaceY,
  };
}

export function getLogoAnchors(product: StoreProduct) {
  const { width, height } = getProductPhysicalDimensionsMm(product);
  return getLogoAnchorsFromMm(width, height);
}

const boundingBoxCache = new Map<string, ProductImageBounds | null>();

/** Must match the server's working resolution so both paths agree exactly. */
const DETECT_MAX_DIM = 800;

/**
 * Detect the product's edges and corners in its main image (percentages).
 * Server-side detection via the image proxy is preferred; if that fails the
 * same algorithm runs in the browser on a canvas.
 */
export async function getImageBoundingBox(imageUrl: string): Promise<ProductImageBounds | null> {
  if (boundingBoxCache.has(imageUrl)) {
    return boundingBoxCache.get(imageUrl) ?? null;
  }

  // Fetch via our proxy to avoid CORS issues with external domains.
  // The proxy returns a base64 data URL which can be drawn to canvas without CORS errors.
  let srcToLoad = imageUrl;
  if (imageUrl.startsWith('http')) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`/api/proxy-image?url=${encodeURIComponent(imageUrl)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        if (json.bounds) {
          boundingBoxCache.set(imageUrl, json.bounds);
          return json.bounds;
        }
        if (json.dataUrl) srcToLoad = json.dataUrl;
      }
    } catch {
      // fall through and try loading directly
    }
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      const scale = Math.min(1, DETECT_MAX_DIM / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return resolve(null);
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      let bounds: ProductImageBounds | null = null;
      try {
        const { data } = ctx.getImageData(0, 0, w, h);
        bounds = detectProductBounds(data, w, h, 4);
      } catch (e) {
        console.error('Canvas error:', e);
      }
      boundingBoxCache.set(imageUrl, bounds);
      resolve(bounds);
    };
    img.onerror = () => resolve(null);
    img.src = srcToLoad;
  });
}

export function getProductTypeWeight(product: StoreProduct): number {
  let keywords = product.categories.map(c => c.name.toLowerCase());
  keywords.push(product.name.toLowerCase());
  
  const typeAttr = product.attributes.find(a => a.taxonomy === 'pa_product_type' || a.taxonomy === 'pa_product-type');
  if (typeAttr) {
    keywords = keywords.concat(typeAttr.terms.map(t => t.name.toLowerCase()));
  }

  const hasKeyword = (keyword: string) => keywords.some(k => k.includes(keyword));

  if (hasKeyword('diar')) return 1;
  if (hasKeyword('notebook')) return 2;
  if (hasKeyword('passport')) return 3;
  if (hasKeyword('luggage')) return 4;
  if (hasKeyword('card')) return 5;
  if (hasKeyword('key')) return 6;
  
  return 99;
}

export function getCollectionWeight(product: StoreProduct): number {
  let keywords: string[] = [];
  
  const collectionAttr = product.attributes.find(a => a.taxonomy === 'pa_collection');
  if (collectionAttr) {
    keywords = keywords.concat(collectionAttr.terms.map(t => t.name.toLowerCase()));
  }
  
  keywords = keywords.concat(product.categories.map(c => c.name.toLowerCase()));
  keywords.push(product.name.toLowerCase());

  const hasKeyword = (k: string) => keywords.some(kw => kw.includes(k));

  if (hasKeyword('chelsea')) return 1;
  if (hasKeyword('windsor')) return 2;
  if (hasKeyword('apple')) return 3;
  if (hasKeyword('ocean')) return 4;
  if (hasKeyword('dorchester')) return 5;
  if (hasKeyword('harrogate')) return 6;
  if (hasKeyword('richmond')) return 7;
  if (hasKeyword('lewes')) return 8;

  return 99;
}

export function sortProductsCommercially(products: StoreProduct[]): StoreProduct[] {
  return [...products].sort((a, b) => {
    // 1. Product Type
    const weightA = getProductTypeWeight(a);
    const weightB = getProductTypeWeight(b);
    if (weightA !== weightB) {
      return weightA - weightB;
    }

    // 2. Collection / Material
    const collWeightA = getCollectionWeight(a);
    const collWeightB = getCollectionWeight(b);
    if (collWeightA !== collWeightB) {
      return collWeightA - collWeightB;
    }

    // 3. Name (Alphabetical, to group variants)
    return a.name.localeCompare(b.name);
  });
}

export type SortOption = 
  | 'date-new' 
  | 'date-old' 
  | 'price-low' 
  | 'price-high' 
  | 'bestselling';

export function sortProducts(products: StoreProduct[], sort: SortOption = 'bestselling'): StoreProduct[] {
  const sorted = [...products];

  switch (sort) {
    case 'price-low':
      return sorted.sort((a, b) => {
        const priceA = getListingPrices(a).amount;
        const priceB = getListingPrices(b).amount;
        return priceA - priceB;
      });
    case 'price-high':
      return sorted.sort((a, b) => {
        const priceA = getListingPrices(a).amount;
        const priceB = getListingPrices(b).amount;
        return priceB - priceA;
      });
    case 'date-old':
      // Assuming lower ID is older
      return sorted.sort((a, b) => a.id - b.id);
    case 'bestselling':
      // Fallback to commercial sort which groups by logical product type/collection
      return sortProductsCommercially(products);
    case 'date-new':
    default:
      // Assuming higher ID is newer
      return sorted.sort((a, b) => b.id - a.id);
  }
}

