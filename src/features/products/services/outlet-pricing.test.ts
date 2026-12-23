import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./store-products', () => ({ getAllRestProducts: vi.fn(), getRestProductMeta: vi.fn() }));
vi.mock('@/lib/woocommerce/store-api', () => ({ storeFetch: vi.fn() }));
vi.mock('@/lib/woocommerce/client', () => ({ woocommerceFetch: vi.fn() }));
vi.mock('./shipping-rules', async () => {
  const { DEFAULT_SHIPPING_RULES } = await import('../utils/shipping');
  return { getShippingRules: vi.fn(async () => DEFAULT_SHIPPING_RULES) };
});

import { createCheckoutQuote } from '@/features/checkout/services/quote';
import { buildWooOrderLineItems } from '@/features/checkout/utils/woo-order-lines';
import { getCurrentPrices } from '@/features/cart/services/cart-prices';
import { storeFetch } from '@/lib/woocommerce/store-api';
import { applyOutletDiscount, roundToPence } from '../utils/outlet';
import { calculateProductPrice, getBasePriceRange, parsePriceTiersFromMeta } from '../utils/pricing';
import { getListingPrices } from '../utils/product-helpers';
import type { StoreProduct } from '../types/store-product';
import { getProductPriceRangeMap, getProductPricingFromProduct } from './pricing';
import { getAllRestProducts, getRestProductMeta } from './store-products';

/** Live WooCommerce price tables for SG-BK-F-31-E-P (ex VAT). */
const META = [
  { key: 'b2bking_product_pricetiers_group_b2c', value: '1:8.92;25:4.89;50:4.04;100:3.44;250:2.89;500:2.50;750:2.47;1000:2.29;' },
  { key: '_uv_printing_tiered_price', value: '1:14.14;25:8.46;50:7.01;100:6.17;250:5.27;500:4.87;750:4.78;1000:4.54;' },
  { key: '_without_customisation_tiered_price', value: '1:6.25;25:4.37;50:3.52;100:2.92;250:2.37;500:1.98;750:1.95;1000:1.77;' },
];
const ORIGINAL = [{ id: 19, name: 'A5 Notebooks', slug: 'a5-notebooks', link: '' }];
const OUTLET = [...ORIGINAL, { id: 999, name: 'Outlet', slug: 'outlet', link: '' }];

function setProduct(categories: typeof ORIGINAL, { meta = META, price = '7.50' } = {}) {
  const minor = String(Math.round(Number(price) * 100));
  const product = {
    id: 1276, name: 'Lewes A5 Notebook, Feint Ruled, Black', slug: 'lewes-a5', sku: 'SG-BK-F-31-E-P', weight: '0.3',
    is_purchasable: true, is_in_stock: true, categories, tags: [], attributes: [], images: [],
    prices: { price: minor, regular_price: minor, sale_price: minor, currency_minor_unit: 2 },
  } as unknown as StoreProduct;
  const rest = { id: 1276, regular_price: price, categories, meta_data: meta };
  vi.mocked(storeFetch).mockResolvedValue(product);
  vi.mocked(getRestProductMeta).mockResolvedValue(rest);
  vi.mocked(getAllRestProducts).mockResolvedValue([rest]);
  return product;
}

/** Every place that prices the product, for one order. */
async function priceEverywhere(product: StoreProduct, quantity: number, choice?: string, cornerEdges?: string) {
  const input = { quantity, customizationEnabled: Boolean(choice), blockingType: choice, cornerEdgePrice: cornerEdges ? 0.48 : 0, isGifts: false };
  const pdp = await getProductPricingFromProduct(product);
  const basket = (await getCurrentPrices(['1276']))['1276'];
  const quote = await createCheckoutQuote({
    items: [{ productId: '1276', quantity, ...(choice && { customization: { enabled: true, choice, cornerEdges } }) }],
  });
  return {
    page: calculateProductPrice({ ...input, basePrice: pdp.basePrice, tiers: pdp.tiers }),
    basket: calculateProductPrice({ ...input, basePrice: basket.basePrice, tiers: basket.priceTiers }),
    line: quote.lines[0],
    order: buildWooOrderLineItems(quote.lines, quote.discount)[0],
    quote,
  };
}

beforeEach(() => {
  vi.stubEnv('WOOCOMMERCE_CONSUMER_KEY', 'x');
  vi.stubEnv('WOOCOMMERCE_CONSUMER_SECRET', 'x');
});

describe('Outlet: the four mandatory sign-off scenarios', () => {
  it.each([
    // name, quantity, branding, set-up, unit ex VAT, was, line total, line VAT
    ['1. 1–24, no customisation', 10, undefined, 0, 3.13, 6.25, 31.3, 6.26],
    ['2. 1–24, with customisation', 10, 'Foil blocked', 48, 5.8, 8.92, 106, 21.2],
    ['3. 25+, no customisation', 25, undefined, 0, 2.19, 4.37, 54.75, 10.95],
    ['4. 25+, with customisation', 25, 'Foil blocked', 48, 2.71, 4.89, 115.75, 23.15],
  ])('%s', async (_name, quantity, choice, setup, unit, was, lineTotal, lineVat) => {
    const { page, basket, line, order, quote } = await priceEverywhere(setProduct(OUTLET), quantity, choice);

    expect(page.unitPrice).toBe(unit);
    expect(page.standardUnitPrice).toBe(was);
    expect(basket).toEqual(page);
    expect(line.unitPrice).toBe(unit);
    expect(line.lineTotal).toBe(lineTotal);
    expect(lineTotal).toBeCloseTo(unit * quantity + setup, 6);
    expect(quote.vat).toBeCloseTo(lineVat + roundToPence(quote.shipping.cost * 0.2), 6);
    // The order, and so the confirmation email, carries the quoted amount and the offer wording.
    expect(order.subtotal).toBe(lineTotal.toFixed(2));
    expect(order.total).toBe(lineTotal.toFixed(2));
    expect(order.meta_data).toContainEqual({ key: 'Outlet', value: '50% off product price' });
  });
});

describe('Outlet: customisation stays at full price', () => {
  it.each(['Foil blocked', 'Embossed', 'UV Print'])('%s costs the same as on a standard product at every price break', async (choice) => {
    const outlet = (await getProductPricingFromProduct(setProduct(OUTLET))).tiers;
    const standard = (await getProductPricingFromProduct(setProduct(ORIGINAL))).tiers;
    const branded = (t: (typeof outlet)[number]) => (choice === 'UV Print' ? t.uvPrice! : t.price);

    outlet.forEach((tier, i) => {
      expect(tier.min).toBe(standard[i].min);
      expect(branded(tier) - tier.noCustomisationPrice!).toBeCloseTo(branded(standard[i]) - standard[i].noCustomisationPrice!, 9);
      expect(tier.noCustomisationPrice).toBeCloseTo(standard[i].noCustomisationPrice! / 2, 9);
    });
    // 1–24 logo cost £2.67, then £0.52 from 25 units.
    expect(outlet[0].price - outlet[0].noCustomisationPrice!).toBeCloseTo(2.67, 9);
    expect(outlet[1].price - outlet[1].noCustomisationPrice!).toBeCloseTo(0.52, 9);
  });

  it('charges corner edges in full', async () => {
    const { page, line } = await priceEverywhere(setProduct(OUTLET), 25, 'Foil blocked', 'Gold');
    expect(page.unitPrice).toBe(3.19); // 2.185 + 0.52 + 0.48 = 3.185
    expect(line.lineTotal).toBe(127.75);
  });
});

describe('Outlet: rounding', () => {
  it("matches the client's worked VAT example", () => {
    const [tier] = applyOutletDiscount([{ min: 1, max: null, price: 1.77 + 2.665, noCustomisationPrice: 1.77 }]);
    const { unitPrice } = calculateProductPrice({ quantity: 1, basePrice: 1, tiers: [tier], customizationEnabled: true, blockingType: 'Foil blocked', isGifts: false });
    expect(tier.noCustomisationPrice).toBe(0.885);
    expect(unitPrice).toBe(3.55);
    expect(roundToPence(unitPrice * 0.2)).toBe(0.71);
    expect(roundToPence(unitPrice * 1.2)).toBe(4.26);
  });

  it('rounds half pennies up, even where the number is stored slightly low', async () => {
    const { page, line } = await priceEverywhere(setProduct(OUTLET), 1000, 'Foil blocked');
    expect(page.unitPrice).toBe(1.41); // 0.885 + 0.52 = 1.405
    expect(line.lineTotal).toBe(1458); // 1,000 × £1.41 + £48 set-up
  });

  it('prices every break the same on the page, in the basket, in the quote and on the order', async () => {
    const product = setProduct(OUTLET);
    for (const quantity of [1, 24, 25, 49, 50, 99, 100, 249, 250, 499, 500, 749, 750, 999, 1000]) {
      for (const choice of [undefined, 'Foil blocked', 'Embossed', 'UV Print']) {
        const { page, basket, line, order } = await priceEverywhere(product, quantity, choice);
        const setup = !choice ? 0 : choice === 'UV Print' ? 24 : 48;
        expect(basket.unitPrice).toBe(page.unitPrice);
        expect(line.unitPrice).toBe(page.unitPrice);
        expect(line.lineTotal).toBeCloseTo(page.unitPrice * quantity + setup, 6);
        expect(Number(order.total)).toBe(line.lineTotal);
      }
    }
  });
});

describe('Outlet: listing pages', () => {
  it('shows the product-page price, with the standard price as "was"', async () => {
    const product = setProduct(OUTLET);
    const range = (await getProductPriceRangeMap())[1276];
    expect(getListingPrices({ ...product, base_price_range: range })).toEqual({
      amount: 3.13, standardAmount: 6.25, minAmount: 0.89, standardMinAmount: 1.77, minAmountQuantity: 1000,
    });
    const { tiers } = await getProductPricingFromProduct(product);
    const at = (quantity: number) => calculateProductPrice({ quantity, basePrice: 0, tiers, customizationEnabled: false, isGifts: false }).unitPrice;
    expect([at(1), at(1000)]).toEqual([range.single, range.bulk]);
  });
});

describe('Outlet: controlled by the category alone', () => {
  it('applies when added, and restores the standard price when removed', async () => {
    const unit = async (categories: typeof ORIGINAL) => (await priceEverywhere(setProduct(categories), 1)).line.unitPrice;
    expect(await unit(ORIGINAL)).toBe(6.25);
    expect(await unit(OUTLET)).toBe(3.13);
    expect(await unit(ORIGINAL)).toBe(6.25);
  });

  it('follows changes to the standard price while in Outlet (£10 → £5, £12 → £6, then £12)', async () => {
    const at = async (categories: typeof ORIGINAL, exVat: string) => {
      const meta = [
        { key: 'b2bking_product_pricetiers_group_b2c', value: `1:${exVat};` },
        { key: '_without_customisation_tiered_price', value: `1:${exVat};` },
      ];
      return (await priceEverywhere(setProduct(categories, { meta, price: String(Number(exVat) * 1.2) }), 1)).line.unitPrice;
    };
    expect(await at(OUTLET, '10.00')).toBe(5);
    expect(await at(OUTLET, '12.00')).toBe(6);
    expect(await at(ORIGINAL, '12.00')).toBe(12);
  });

  it('leaves standard products exactly as they were', async () => {
    const product = setProduct(ORIGINAL);
    const { tiers, basePrice } = await getProductPricingFromProduct(product);
    expect(tiers).toEqual(parsePriceTiersFromMeta(META, 6.25));
    expect((await getProductPriceRangeMap())[1276]).toEqual(getBasePriceRange(tiers, basePrice));
    const { page, order } = await priceEverywhere(product, 25, 'Foil blocked');
    expect(page.unitPrice).toBe(4.89);
    expect(page).not.toHaveProperty('standardUnitPrice');
    expect(order.meta_data).not.toContainEqual(expect.objectContaining({ key: 'Outlet' }));
  });
});
