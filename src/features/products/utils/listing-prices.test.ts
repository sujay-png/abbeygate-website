import { describe, it, expect } from 'vitest';
import type { StoreProduct } from '../types/store-product';
import { calculateProductPrice, getBasePriceRange, getTierUnitPrice, parsePriceTiersFromMeta } from './pricing';
import { countProductsForTerm, getListingPrices, productMatchesFilters, sortProducts } from './product-helpers';

const meta = (b2b: string, noCustomisation?: string) => [
  { key: 'b2bking_product_pricetiers_group_b2c', value: b2b },
  ...(noCustomisation ? [{ key: '_without_customisation_tiered_price', value: noCustomisation }] : []),
];

describe('getBasePriceRange', () => {
  it('runs from the largest to the smallest threshold using no-customisation prices', () => {
    const tiers = parsePriceTiersFromMeta(meta('1:8.92;25:4.89;1000:2.29;', '1:6.25;25:4.37;1000:1.77;'), 4.075);
    expect(getBasePriceRange(tiers, 4.075)).toEqual({ bulk: 1.77, bulkQuantity: 1000, single: 6.25 });
  });

  it('matches the product page unit price without customisation', () => {
    const tiers = parsePriceTiersFromMeta(meta('1:8.24;25:3.74;1000:1.89;', '1:6.66;25:3.22;1000:1.37;'), 6.658);
    const range = getBasePriceRange(tiers, 6.658)!;
    expect(range.single).toBe(getTierUnitPrice(1, tiers, 6.658, false, true));
    expect(range.bulk).toBe(getTierUnitPrice(5000, tiers, 6.658, false, true));
  });

  it('falls back to the standard tiers, then to the base price', () => {
    const tiers = parsePriceTiersFromMeta(meta('1:4.58;50:2.29;100:1.88;'), 3.82);
    expect(getBasePriceRange(tiers, 3.82)).toEqual({ bulk: 1.88, bulkQuantity: 100, single: 4.58 });
    expect(getBasePriceRange([], 3.82)).toEqual({ bulk: 3.82, bulkQuantity: 1, single: 3.82 });
    expect(getBasePriceRange([], 0)).toBeNull();
  });
});

describe('gift pricing', () => {
  const tiers = parsePriceTiersFromMeta(meta('1:7.49;25:4.20;1000:1.90;', '1:5.83;25:3.68;1000:1.38;'), 5.825);
  const unitPrice = (quantity: number, options: { isGifts: boolean; customizationEnabled: boolean }) =>
    calculateProductPrice({ quantity, basePrice: 5.825, tiers, blockingType: 'Foil blocked', ...options }).unitPrice;

  it('charges gifts the listed no-customisation price, even if customisation is flagged', () => {
    expect(unitPrice(1000, { isGifts: true, customizationEnabled: false })).toBe(1.38);
    expect(unitPrice(25, { isGifts: true, customizationEnabled: true })).toBe(3.68);
  });

  it('still charges other products for customisation', () => {
    expect(unitPrice(25, { isGifts: false, customizationEnabled: true })).toBe(4.2);
    expect(unitPrice(25, { isGifts: false, customizationEnabled: false })).toBe(3.68);
  });
});

describe('listing prices', () => {
  const product = (id: number, price: string, single?: number) =>
    ({ id, prices: { price, currency_minor_unit: 2 }, base_price_range: single ? { bulk: 1, bulkQuantity: 1000, single } : undefined }) as unknown as StoreProduct;

  it('uses the range when known and the ex-VAT store price otherwise', () => {
    expect(getListingPrices(product(1, '489', 6.25))).toEqual({ amount: 6.25, minAmount: 1, minAmountQuantity: 1000 });
    expect(getListingPrices(product(2, '1200'))).toEqual({ amount: 10 });
  });

  it('sorts by the price that is displayed', () => {
    const sorted = sortProducts([product(1, '489', 6.25), product(2, '600', 5)], 'price-low');
    expect(sorted.map((p) => p.id)).toEqual([2, 1]);
  });
});

describe('Features filter', () => {
  const tagged = (id: number, ...slugs: string[]) =>
    ({
      id,
      attributes: [{ id: 7, name: 'Features', taxonomy: 'pa_features', terms: slugs.map((slug) => ({ id: 1, name: slug, slug })) }],
    }) as unknown as StoreProduct;
  const products = [tagged(1, 'elastic-strap', 'pen-holder'), tagged(2, 'elastic-strap'), tagged(3, 'pen-holder')];
  const match = (...filter_features: string[]) =>
    products.filter((p) => productMatchesFilters(p, { filter_features })).map((p) => p.id);

  it('shows every product with a single feature', () => {
    expect(match('elastic-strap')).toEqual([1, 2]);
  });

  it('requires all features when several are selected', () => {
    expect(match('elastic-strap', 'pen-holder')).toEqual([1]);
    expect(countProductsForTerm(products, 'pa_features', 'pen-holder', { filter_features: ['elastic-strap'] }, 'filter_features')).toBe(1);
  });
});
