import { getStoreAttributes, getStoreAttributeTerms } from './store-products';
import { getProductPriceRangeMap } from './pricing';
import type { StoreProduct, StoreAttribute, StoreAttributeTerm, StoreProductAttribute } from '../types/store-product';
import { RELATED_COLOUR_MAP } from '../utils/search-helpers';
import { getParentColour } from '../utils/color-helpers';
import { OUTLET_CATEGORY_SLUG } from '../utils/outlet';

const FILTER_TAXONOMIES = ['pa_collection', 'pa_colour', 'pa_layout', 'pa_size', 'pa_features'];

// Categories excluded from the synthetic "Product Type" filter because they are
// container/promotional/overlapping subcategories (e.g. Desk Diaries and Deluxe
// overlap with Diaries; Best Sellers is a promo grouping).
const EXCLUDED_PRODUCT_TYPE_IDS = new Set([
  176, // Custom Gifts (parent container)
  159, // Best Sellers (promotional grouping)
  165, // Desk Diaries (subcategory overlapping Diaries)
  208, // Deluxe (edition subcategory overlapping Diaries)
]);
const EXCLUDED_PRODUCT_TYPE_SLUGS = new Set([
  'custom-gifts',
  'collection-best-sellers',
  'best-sellers',
  'desk-diaries',
  'deluxe',
  OUTLET_CATEGORY_SLUG,
]);

/**
 * Start fetching filter attributes + terms. Results are cached per request, so calling this
 * alongside the product fetch lets getFilterDataForProducts reuse the in-flight requests.
 */
export function preloadFilterAttributes(): void {
  getStoreAttributes()
    .then((attributes) =>
      attributes
        .filter((a) => FILTER_TAXONOMIES.includes(a.taxonomy))
        .forEach((a) => void getStoreAttributeTerms(a.id).catch(() => {})),
    )
    .catch(() => {});
}

/**
 * Normalize and map colour terms on a product to canonical parent colours.
 * Products in Abbeygate's catalog are grouped by parent colour (e.g. 'Blue', 'Green', 'Red')
 * rather than displaying separate filter terms for sub-shades like 'Aqua', 'Lime', or 'Burgundy'.
 */
export function normalizeColourTerms(product: StoreProduct): StoreProductAttribute['terms'] | null {
  const colourAttr = (product.attributes || []).find(
    (a) => a.taxonomy === 'pa_colour' || a.name?.toLowerCase() === 'colour'
  );
  if (!colourAttr || !colourAttr.terms || colourAttr.terms.length === 0) {
    return null;
  }

  const decomposed = decomposeComboTerms(colourAttr.terms);
  const parentTermsMap = new Map<string, StoreProductAttribute['terms'][0]>();

  for (const term of decomposed) {
    const parent = getParentColour(term.slug) || getParentColour(term.name);
    if (parent) {
      if (!parentTermsMap.has(parent.slug)) {
        parentTermsMap.set(parent.slug, {
          id: parent.id,
          name: parent.name,
          slug: parent.slug,
        });
      }
    } else {
      if (!parentTermsMap.has(term.slug)) {
        parentTermsMap.set(term.slug, term);
      }
    }
  }

  return Array.from(parentTermsMap.values());
}

function toTitleCase(str: string): string {
  return str.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function splitRawColorToSingleTerms(rawColor: string): StoreProductAttribute['terms'] {
  // Split on hyphens, slashes, or ' and ' (e.g. 'Black-Red', 'Black / Green', 'Blue- Royal Blue')
  const parts = rawColor
    .split(/[\/\-]|\band\b/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const terms: StoreProductAttribute['terms'] = [];

  for (const part of parts) {
    const titleCased = toTitleCase(part.toLowerCase());
    const cleanSlug = titleCased
      .toLowerCase()
      .replace(/[\s/]+/g, '-')
      .replace(/[^a-z0-9-]/g, '');

    if (!cleanSlug || seen.has(cleanSlug)) continue;
    seen.add(cleanSlug);

    terms.push({
      id: 1000 + (cleanSlug.charCodeAt(0) || 0) * 10 + terms.length,
      name: titleCased,
      slug: cleanSlug,
    });
  }

  return terms;
}

function decomposeComboTerms(terms: StoreProductAttribute['terms']): StoreProductAttribute['terms'] {
  const result: StoreProductAttribute['terms'] = [];
  const seen = new Set<string>();

  for (const term of terms) {
    if (term.name.includes('/') || (term.name.includes('-') && !term.name.toLowerCase().includes('grain'))) {
      const splitTerms = splitRawColorToSingleTerms(term.name);
      for (const st of splitTerms) {
        if (!seen.has(st.slug)) {
          seen.add(st.slug);
          result.push(st);
        }
      }
    } else {
      if (!seen.has(term.slug)) {
        seen.add(term.slug);
        result.push(term);
      }
    }
  }

  return result;
}

export function extractSizeTerms(product: StoreProduct): StoreProductAttribute['terms'] {
  // 1. Existing pa_size attribute on the product
  const existingAttr = (product.attributes || []).find(
    (a) => a.taxonomy === 'pa_size' || a.name?.toLowerCase() === 'size'
  );
  if (existingAttr && existingAttr.terms?.length > 0) {
    return existingAttr.terms;
  }

  // 2. Check product name & categories
  const nameLower = (product.name || '').toLowerCase();
  const catNames = (product.categories || []).map((c) => c.name.toLowerCase()).join(' ');
  const combined = `${nameLower} ${catNames}`;

  // Match sizes in order of specificity (word boundary check)
  if (/\b(quarto)\b/i.test(combined)) {
    return [{ id: 98, name: 'Quarto', slug: 'quarto' }];
  }
  if (/\b(pocket)\b/i.test(combined)) {
    return [{ id: 99, name: 'Pocket', slug: 'pocket' }];
  }
  if (/\b(slim)\b/i.test(combined)) {
    return [{ id: 102, name: 'Slim', slug: 'slim' }];
  }
  if (/\b(a4)\b/i.test(combined)) {
    return [{ id: 95, name: 'A4', slug: 'a4' }];
  }
  if (/\b(a5)\b/i.test(combined)) {
    return [{ id: 96, name: 'A5', slug: 'a5' }];
  }
  if (/\b(a6)\b/i.test(combined)) {
    return [{ id: 97, name: 'A6', slug: 'a6' }];
  }

  return [];
}

export function extractColourTerms(product: StoreProduct): StoreProductAttribute['terms'] {
  // 1. Existing pa_colour attribute if present
  const existingAttr = (product.attributes || []).find(
    (a) => a.taxonomy === 'pa_colour' || a.name?.toLowerCase() === 'colour'
  );
  if (existingAttr && existingAttr.terms?.length > 0) {
    const cleaned = normalizeColourTerms(product);
    if (cleaned && cleaned.length > 0) {
      return cleaned;
    }
  }

  // 2. Extract from product name: Abbeygate products strictly use "<Title>, <Colour>" format
  const name = product.name || '';
  const nameParts = name.split(',');
  if (nameParts.length > 1) {
    const rawColor = nameParts[nameParts.length - 1].trim();
    // Exclude parts that describe layout or paper specifications
    const isLayoutOrSpec = /view|page|ruled|paper|grid|plain/i.test(rawColor);
    if (!isLayoutOrSpec && rawColor.length > 0 && rawColor.length < 35) {
      const splitTerms = splitRawColorToSingleTerms(rawColor);
      const parentTermsMap = new Map<string, StoreProductAttribute['terms'][0]>();
      for (const term of splitTerms) {
        const parent = getParentColour(term.slug) || getParentColour(term.name);
        if (parent) {
          if (!parentTermsMap.has(parent.slug)) {
            parentTermsMap.set(parent.slug, {
              id: parent.id,
              name: parent.name,
              slug: parent.slug,
            });
          }
        } else {
          if (!parentTermsMap.has(term.slug)) {
            parentTermsMap.set(term.slug, term);
          }
        }
      }
      return Array.from(parentTermsMap.values());
    }
  }

  return [];
}

/**
 * Strip a Store API product down to what listing pages render, filter and sort on.
 * The raw payload carries every gallery image (with srcsets), long descriptions and
 * HATEOAS links, which bloats the page payload sent to the browser several times over.
 */
export function toListingProduct(product: StoreProduct): StoreProduct {
  const image = product.images[0];
  const sizeTerms = extractSizeTerms(product);
  const colourTerms = extractColourTerms(product);

  const existingOtherAttrs = (product.attributes || []).filter(
    (a) =>
      a.taxonomy !== 'pa_size' &&
      a.name?.toLowerCase() !== 'size' &&
      a.taxonomy !== 'pa_colour' &&
      a.name?.toLowerCase() !== 'colour'
  );

  const finalAttrs = [...existingOtherAttrs];
  if (sizeTerms.length > 0) {
    const origSizeAttr = (product.attributes || []).find(
      (a) => a.taxonomy === 'pa_size' || a.name?.toLowerCase() === 'size'
    );
    finalAttrs.push({
      id: origSizeAttr?.id ?? 2,
      name: origSizeAttr?.name ?? 'Size',
      taxonomy: 'pa_size',
      has_variations: origSizeAttr?.has_variations ?? false,
      terms: sizeTerms,
    });
  }
  if (colourTerms.length > 0) {
    const origColourAttr = (product.attributes || []).find(
      (a) => a.taxonomy === 'pa_colour' || a.name?.toLowerCase() === 'colour'
    );
    finalAttrs.push({
      id: origColourAttr?.id ?? 1,
      name: origColourAttr?.name ?? 'Colour',
      taxonomy: 'pa_colour',
      has_variations: origColourAttr?.has_variations ?? false,
      terms: colourTerms,
    });
  }

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    permalink: product.permalink,
    sku: product.sku,
    short_description: product.short_description,
    description: '',
    on_sale: product.on_sale,
    prices: product.prices,
    price_html: '',
    images: image
      ? [{ id: image.id, src: image.src, thumbnail: image.thumbnail, alt: image.alt, name: image.name }]
      : [],
    categories: product.categories,
    tags: product.tags,
    attributes: finalAttrs,
    is_purchasable: product.is_purchasable,
    is_in_stock: product.is_in_stock,
    average_rating: product.average_rating,
    review_count: product.review_count,
    base_price_range: product.base_price_range,
  };
}

function extractCollectionTerms(product: StoreProduct): StoreAttributeTerm[] {
  const termsMap = new Map<string, StoreAttributeTerm>();

  // 1. Existing pa_collection attributes on the product
  const existingAttr = (product.attributes || []).find(
    (a) => a.taxonomy === 'pa_collection' || a.name?.toLowerCase() === 'collection'
  );
  if (existingAttr) {
    existingAttr.terms.forEach((term) => {
      const cleanSlug = term.slug.toLowerCase().replace(/-collection$/, '');
      const cleanName = term.name.replace(/\s+Collection$/i, '').trim();
      termsMap.set(cleanSlug, { id: term.id, name: cleanName, slug: cleanSlug, count: 0 });
    });
  }

  // 2. Categories with "collection" in name or slug (excluding promotional categories like Best Sellers)
  (product.categories || []).forEach((cat) => {
    const nameLower = cat.name.toLowerCase();
    const slugLower = cat.slug.toLowerCase();
    if (cat.id === 159 || slugLower.includes('best-seller') || nameLower.includes('best seller')) {
      return;
    }
    if (nameLower.includes('collection') || slugLower.includes('collection')) {
      const cleanSlug = slugLower.replace(/-collection$/, '');
      let cleanName = cat.name.replace(/\s+Collection$/i, '').trim();
      if (cleanSlug === 'graphic-print' || cleanSlug === 'graphic-prints') {
        cleanName = 'Graphic Print';
      } else if (cleanSlug === 'conscious') {
        cleanName = 'Conscious';
      }

      if (!termsMap.has(cleanSlug)) {
        termsMap.set(cleanSlug, { id: cat.id, name: cleanName, slug: cleanSlug, count: 0 });
      }
    }
  });

  return Array.from(termsMap.values());
}

function extractLayoutTerms(product: StoreProduct): StoreAttributeTerm[] {
  const termsMap = new Map<string, StoreAttributeTerm>();

  const nameLower = (product.name || '').toLowerCase();
  const shortDescLower = (product.short_description || '').toLowerCase();

  // 1. Check title first (authoritative)
  if (nameLower.includes('week to view') || /\bwtv\b/i.test(nameLower)) {
    termsMap.set('week-to-view', { id: 108, name: 'Week To View', slug: 'week-to-view', count: 0 });
  } else if (nameLower.includes('day per page') || nameLower.includes('day a page') || /\bdpp\b/i.test(nameLower)) {
    termsMap.set('day-per-page', { id: 107, name: 'Day Per Page', slug: 'day-per-page', count: 0 });
  }

  // 2. Existing pa_layout attributes on product if not already determined by title
  if (termsMap.size === 0) {
    const existingAttr = (product.attributes || []).find(
      (a) => a.taxonomy === 'pa_layout' || a.name?.toLowerCase() === 'layout'
    );
    if (existingAttr && existingAttr.terms) {
      existingAttr.terms.forEach((t) => {
        const s = t.slug.toLowerCase();
        if (s.includes('day')) {
          termsMap.set('day-per-page', { id: 107, name: 'Day Per Page', slug: 'day-per-page', count: 0 });
        } else if (s.includes('week') || s.includes('wtv')) {
          termsMap.set('week-to-view', { id: 108, name: 'Week To View', slug: 'week-to-view', count: 0 });
        } else if (s.includes('feint') || s.includes('ruled')) {
          termsMap.set('feint-ruled', { id: 162, name: 'Feint Ruled', slug: 'feint-ruled', count: 0 });
        }
      });
    }
  }

  // 3. Fallback to short description if not found in title or attributes
  if (termsMap.size === 0) {
    if (shortDescLower.includes('week to view') || /\bwtv\b/i.test(shortDescLower)) {
      termsMap.set('week-to-view', { id: 108, name: 'Week To View', slug: 'week-to-view', count: 0 });
    } else if (shortDescLower.includes('day per page') || shortDescLower.includes('day a page') || /\bdpp\b/i.test(shortDescLower)) {
      termsMap.set('day-per-page', { id: 107, name: 'Day Per Page', slug: 'day-per-page', count: 0 });
    }
  }

  // 4. Notebooks (Feint Ruled)
  const isNotebook =
    (product.categories || []).some((c) => c.name.toLowerCase().includes('notebook')) ||
    nameLower.includes('notebook');
  if (isNotebook || nameLower.includes('feint ruled') || shortDescLower.includes('feint ruled')) {
    termsMap.set('feint-ruled', { id: 162, name: 'Feint Ruled', slug: 'feint-ruled', count: 0 });
  }

  return Array.from(termsMap.values());
}

export async function getFilterDataForProducts(rawProducts: StoreProduct[]) {
  const priceRanges = await getProductPriceRangeMap();

  // Inject synthetic 'pa_product-type', enriched 'pa_collection', enriched 'pa_layout',
  // enriched 'pa_size', and enriched 'pa_colour' so the frontend filter system can accurately
  // filter all categories, collections, layouts, sizes, and colours.
  const allProducts = rawProducts.map((product) => {
    const productTypeTerms = product.categories
      .filter(
        (cat) =>
          !EXCLUDED_PRODUCT_TYPE_IDS.has(cat.id) &&
          !EXCLUDED_PRODUCT_TYPE_SLUGS.has(cat.slug.toLowerCase()) &&
          !cat.name.toLowerCase().includes('collection')
      )
      .map((cat) => ({ id: cat.id, name: cat.name, slug: cat.slug }));

    const collectionTerms = extractCollectionTerms(product);
    const layoutTerms = extractLayoutTerms(product);
    const sizeTerms = extractSizeTerms(product);
    const colourTerms = extractColourTerms(product);

    const otherAttributes = (product.attributes || []).filter(
      (a) =>
        a.taxonomy !== 'pa_product-type' &&
        a.taxonomy !== 'pa_collection' &&
        a.name?.toLowerCase() !== 'collection' &&
        a.taxonomy !== 'pa_layout' &&
        a.name?.toLowerCase() !== 'layout' &&
        a.taxonomy !== 'pa_size' &&
        a.name?.toLowerCase() !== 'size' &&
        a.taxonomy !== 'pa_colour' &&
        a.name?.toLowerCase() !== 'colour'
    );

    const extraAttributes = [];
    if (productTypeTerms.length > 0) {
      extraAttributes.push({
        id: 999999,
        name: 'Product Type',
        taxonomy: 'pa_product-type',
        has_variations: false,
        terms: productTypeTerms,
      });
    }

    if (collectionTerms.length > 0) {
      extraAttributes.push({
        id: 5,
        name: 'Collection',
        taxonomy: 'pa_collection',
        has_variations: false,
        terms: collectionTerms,
      });
    }

    if (layoutTerms.length > 0) {
      extraAttributes.push({
        id: 6,
        name: 'Layout',
        taxonomy: 'pa_layout',
        has_variations: false,
        terms: layoutTerms,
      });
    }

    if (sizeTerms.length > 0) {
      const origSizeAttr = (product.attributes || []).find(
        (a) => a.taxonomy === 'pa_size' || a.name?.toLowerCase() === 'size'
      );
      extraAttributes.push({
        id: origSizeAttr?.id ?? 2,
        name: origSizeAttr?.name ?? 'Size',
        taxonomy: 'pa_size',
        has_variations: origSizeAttr?.has_variations ?? false,
        terms: sizeTerms,
      });
    }

    if (colourTerms.length > 0) {
      const origColourAttr = (product.attributes || []).find(
        (a) => a.taxonomy === 'pa_colour' || a.name?.toLowerCase() === 'colour'
      );
      extraAttributes.push({
        id: origColourAttr?.id ?? 1,
        name: origColourAttr?.name ?? 'Colour',
        taxonomy: 'pa_colour',
        has_variations: origColourAttr?.has_variations ?? false,
        terms: colourTerms,
      });
    }

    return {
      ...product,
      base_price_range: priceRanges[product.id] ?? product.base_price_range,
      attributes: [...otherAttributes, ...extraAttributes],
    };
  });

  let attributes: StoreAttribute[] = [];
  try {
    attributes = await getStoreAttributes();
  } catch (error) {
    console.warn('Failed to load product attributes for filters:', error);
    attributes = [];
  }

  const filterAttributes = attributes.filter((a) => FILTER_TAXONOMIES.includes(a.taxonomy));

  const attributeTerms: Record<number, StoreAttributeTerm[]> = {};
  await Promise.all(
    filterAttributes.map(async (attr) => {
      try {
        attributeTerms[attr.id] = await getStoreAttributeTerms(attr.id);
      } catch (error) {
        console.warn(`Failed to load terms for attribute ${attr.id}:`, error);
        attributeTerms[attr.id] = [];
      }
    }),
  );

  // 1. Synchronize pa_collection terms across all loaded products
  const allCollectionTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const collAttr = product.attributes.find((a) => a.taxonomy === 'pa_collection');
    if (collAttr) {
      collAttr.terms.forEach((term) => {
        if (!allCollectionTermsMap.has(term.slug)) {
          allCollectionTermsMap.set(term.slug, {
            id: term.id,
            name: term.name,
            slug: term.slug,
            count: 0,
          });
        }
      });
    }
  });

  const sortedCollectionTerms = Array.from(allCollectionTermsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const collAttr = filterAttributes.find((a) => a.taxonomy === 'pa_collection');
  if (collAttr) {
    collAttr.count = sortedCollectionTerms.length;
    attributeTerms[collAttr.id] = sortedCollectionTerms;
  } else if (sortedCollectionTerms.length > 0) {
    filterAttributes.unshift({
      id: 5,
      name: 'Collection',
      taxonomy: 'pa_collection',
      count: sortedCollectionTerms.length,
    });
    attributeTerms[5] = sortedCollectionTerms;
  }

  // 2. Synchronize pa_layout terms across all loaded products
  const allLayoutTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const lAttr = product.attributes.find((a) => a.taxonomy === 'pa_layout');
    if (lAttr) {
      lAttr.terms.forEach((term) => {
        if (!allLayoutTermsMap.has(term.slug)) {
          allLayoutTermsMap.set(term.slug, {
            id: term.id,
            name: term.name,
            slug: term.slug,
            count: 0,
          });
        }
      });
    }
  });

  const sortedLayoutTerms = Array.from(allLayoutTermsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const layoutAttr = filterAttributes.find((a) => a.taxonomy === 'pa_layout');
  if (layoutAttr) {
    layoutAttr.count = sortedLayoutTerms.length;
    attributeTerms[layoutAttr.id] = sortedLayoutTerms;
  } else if (sortedLayoutTerms.length > 0) {
    filterAttributes.push({
      id: 6,
      name: 'Layout',
      taxonomy: 'pa_layout',
      count: sortedLayoutTerms.length,
    });
    attributeTerms[6] = sortedLayoutTerms;
  }

  // 3. Synchronize pa_size terms across all loaded products
  const allSizeTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const sAttr = product.attributes.find((a) => a.taxonomy === 'pa_size');
    if (sAttr) {
      sAttr.terms.forEach((term) => {
        if (!allSizeTermsMap.has(term.slug)) {
          allSizeTermsMap.set(term.slug, {
            id: term.id,
            name: term.name,
            slug: term.slug,
            count: 0,
          });
        }
      });
    }
  });

  const sizeOrder = ['a4', 'quarto', 'a5', 'a6', 'pocket', 'slim'];
  const sortedSizeTerms = Array.from(allSizeTermsMap.values()).sort((a, b) => {
    const idxA = sizeOrder.indexOf(a.slug.toLowerCase());
    const idxB = sizeOrder.indexOf(b.slug.toLowerCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  const sizeAttr = filterAttributes.find((a) => a.taxonomy === 'pa_size');
  if (sizeAttr) {
    sizeAttr.count = sortedSizeTerms.length;
    attributeTerms[sizeAttr.id] = sortedSizeTerms;
  } else if (sortedSizeTerms.length > 0) {
    filterAttributes.push({
      id: 2,
      name: 'Size',
      taxonomy: 'pa_size',
      count: sortedSizeTerms.length,
    });
    attributeTerms[2] = sortedSizeTerms;
  }

  // 4. Synchronize pa_colour terms across all loaded products
  const allColourTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const cAttr = product.attributes.find((a) => a.taxonomy === 'pa_colour');
    if (cAttr) {
      cAttr.terms.forEach((term) => {
        if (!allColourTermsMap.has(term.slug)) {
          allColourTermsMap.set(term.slug, {
            id: term.id,
            name: term.name,
            slug: term.slug,
            count: 0,
          });
        }
      });
    }
  });

  const sortedColourTerms = Array.from(allColourTermsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const colourAttr = filterAttributes.find((a) => a.taxonomy === 'pa_colour');
  if (colourAttr) {
    colourAttr.count = sortedColourTerms.length;
    attributeTerms[colourAttr.id] = sortedColourTerms;
  } else if (sortedColourTerms.length > 0) {
    filterAttributes.push({
      id: 1,
      name: 'Colour',
      taxonomy: 'pa_colour',
      count: sortedColourTerms.length,
    });
    attributeTerms[1] = sortedColourTerms;
  }

  // 4b. Features (WooCommerce "Features" attribute): only offer terms that products on this page actually carry.
  const allFeatureTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const fAttr = product.attributes.find((a) => a.taxonomy === 'pa_features');
    fAttr?.terms.forEach((term) => {
      if (!allFeatureTermsMap.has(term.slug)) {
        allFeatureTermsMap.set(term.slug, { id: term.id, name: term.name, slug: term.slug, count: 0 });
      }
    });
  });
  const sortedFeatureTerms = Array.from(allFeatureTermsMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const featuresAttr = filterAttributes.find((a) => a.taxonomy === 'pa_features');
  if (featuresAttr) {
    featuresAttr.count = sortedFeatureTerms.length;
    attributeTerms[featuresAttr.id] = sortedFeatureTerms;
  } else if (sortedFeatureTerms.length > 0) {
    filterAttributes.push({ id: 999998, name: 'Features', taxonomy: 'pa_features', count: sortedFeatureTerms.length });
    attributeTerms[999998] = sortedFeatureTerms;
  }

  // 5. Extract unique Product Type terms from the injected fake attributes
  const allProductTypeTermsMap = new Map<string, StoreAttributeTerm>();
  allProducts.forEach((product) => {
    const ptAttr = product.attributes.find((a) => a.taxonomy === 'pa_product-type');
    if (ptAttr) {
      ptAttr.terms.forEach((term) => {
        if (!allProductTypeTermsMap.has(term.slug)) {
          allProductTypeTermsMap.set(term.slug, { id: term.id, name: term.name, slug: term.slug, count: 0 });
        }
      });
    }
  });

  if (allProductTypeTermsMap.size > 0) {
    filterAttributes.push({
      id: 999999,
      name: 'Product Type',
      taxonomy: 'pa_product-type',
      count: allProductTypeTermsMap.size,
    });
    attributeTerms[999999] = Array.from(allProductTypeTermsMap.values());
  }

  return {
    allProducts,
    filterAttributes,
    attributeTerms,
  };
}
