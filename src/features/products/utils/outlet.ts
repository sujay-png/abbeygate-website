import type { BasePriceRange, PriceTier, StoreProduct } from '../types/store-product';

/**
 * Outlet pricing. A product is in Outlet when it is assigned to the WooCommerce category with this
 * slug, and nothing else: the discount is worked out each time prices are read and is never written
 * back, so WooCommerce always holds the standard price and removing the category restores it.
 */
export const OUTLET_CATEGORY_SLUG = 'outlet';
export const OUTLET_PATH = '/outlet';
export const OUTLET_DISCOUNT_RATE = 0.5;
/** The offer covers the product only, never branding, so always say "product price". */
export const OUTLET_OFFER = '50% off product price';

export function isOutletCategory(category: { slug?: string }): boolean {
  return category.slug?.toLowerCase() === OUTLET_CATEGORY_SLUG;
}

export function isOutletProduct(product?: Pick<StoreProduct, 'categories'> | { categories?: { slug?: string }[] } | null): boolean {
  return Boolean(product?.categories?.some(isOutletCategory));
}

/** Rounds half up to whole pence. The epsilon stops 1.405 (stored as 1.40499…) rounding down. */
export function roundToPence(amount: number): number {
  return Math.round((amount + 1e-9) * 100) / 100;
}

/**
 * Takes 50% of the product price off every price in the table. Branded prices are product plus
 * branding, so removing the same amount from them leaves the branding charge at its full price.
 * Prices stay unrounded here; `finalUnitPrice` rounds once, after any extras are added.
 */
export function applyOutletDiscount(tiers: PriceTier[]): PriceTier[] {
  return tiers.map((tier) => {
    const reduction = (tier.noCustomisationPrice ?? tier.price) * OUTLET_DISCOUNT_RATE;
    return {
      ...tier,
      price: tier.price - reduction,
      ...(tier.uvPrice !== undefined && { uvPrice: tier.uvPrice - reduction }),
      ...(tier.noCustomisationPrice !== undefined && { noCustomisationPrice: tier.noCustomisationPrice - reduction }),
      outletReduction: reduction,
    };
  });
}

/** Selling price for a combined ex-VAT unit amount. Outlet prices are rounded here; others are unchanged. */
export function finalUnitPrice(amount: number, tier?: Pick<PriceTier, 'outletReduction'>): number {
  return tier?.outletReduction !== undefined ? roundToPence(amount) : amount;
}

/** The "was" price for a combined ex-VAT unit amount, or undefined when the product is not in Outlet. */
export function standardUnitPrice(amount: number, tier?: Pick<PriceTier, 'outletReduction'>): number | undefined {
  return tier?.outletReduction !== undefined ? roundToPence(amount + tier.outletReduction) : undefined;
}

/** Listing prices for an Outlet product, keeping the standard prices to show as "was". */
export function applyOutletToRange(range: BasePriceRange): BasePriceRange {
  return {
    ...range,
    bulk: roundToPence(range.bulk * (1 - OUTLET_DISCOUNT_RATE)),
    single: roundToPence(range.single * (1 - OUTLET_DISCOUNT_RATE)),
    standardBulk: range.bulk,
    standardSingle: range.single,
  };
}
