import { describe, it, expect } from 'vitest';
import { calculateShipping, DEFAULT_SHIPPING_RULES, getShippingRule, mergeShippingRules } from './shipping';
import type { StoreProduct } from '../types/store-product';

function createMockProduct(overrides: Partial<StoreProduct>): StoreProduct {
  return {
    id: 1,
    name: 'Sample Product',
    slug: 'sample-product',
    permalink: '',
    sku: '',
    short_description: '',
    description: '',
    on_sale: false,
    prices: {
      price: '10',
      regular_price: '10',
      sale_price: '10',
      currency_code: 'GBP',
      currency_symbol: '£',
      currency_minor_unit: 2,
    },
    price_html: '',
    images: [],
    categories: [],
    tags: [],
    attributes: [],
    is_purchasable: true,
    is_in_stock: true,
    average_rating: '5',
    review_count: 0,
    ...overrides,
  };
}

describe('shipping calculations', () => {
  it('charges £6.19 under 1kg, £7.21 under 5kg, and £15.75 under 20kg using real product weights', () => {
    const notebook = createMockProduct({
      id: 337,
      name: 'Chelsea Leather A5 Notebook, Black',
      weight: '0.243',
      categories: [{ id: 19, name: 'A5 Notebooks', slug: 'a5-notebooks', link: '' }],
    });

    // 3 * 0.243 = 0.729 kg (< 1 kg)
    expect(calculateShipping([{ product: notebook, quantity: 3 }])).toEqual({
      cost: 6.19,
      label: 'Shipping (Under 1kg)',
    });

    // 10 * 0.243 = 2.43 kg (1–5 kg)
    expect(calculateShipping([{ product: notebook, quantity: 10 }])).toEqual({
      cost: 7.21,
      label: 'Shipping (Under 5kg)',
    });

    // 50 * 0.243 = 12.15 kg (5–20 kg)
    expect(calculateShipping([{ product: notebook, quantity: 50 }])).toEqual({
      cost: 15.75,
      label: 'Shipping (Under 20kg)',
    });
  });

  it('charges calculated weight rate between 20kg and 160kg (up to 16 boxes)', () => {
    const a5Dpp = createMockProduct({
      id: 957,
      name: 'Richmond A5 Desk Diary, Day Per Page, Red',
      weight: '0.5',
      categories: [{ id: 164, name: 'A5 Diaries', slug: 'a5-diaries', link: '' }],
    });

    // 60 * 0.5 = 30 kg, 3 boxes
    const res = calculateShipping([{ product: a5Dpp, quantity: 60 }]);
    expect(res.label).toBe('Shipping (Calculated)');
    expect(res.cost).toBeCloseTo(21.60, 1);
  });

  it('switches to £96 per pallet when weight exceeds 160kg or boxes exceed 16', () => {
    const quartoWtv = createMockProduct({
      id: 1024,
      name: 'Graphic Prints Quarto Diary, Week to View, Full Colour',
      weight: '0.6',
      categories: [{ id: 170, name: 'Quarto Diaries', slug: 'quarto-diaries', link: '' }],
    });

    // 340 * 0.6 = 204 kg (> 160 kg), 17 boxes (> 16 boxes), 1 pallet
    const res = calculateShipping([{ product: quartoWtv, quantity: 340 }]);
    expect(res).toEqual({ cost: 96, label: 'Shipping (1 Pallet)' });
  });

  it('falls back to per-unit category weight when a product has no WooCommerce weight set', () => {
    const ecoProduct = createMockProduct({
      id: 1344,
      name: 'Ocean Clean Eco A5 Notebook, Sage Green',
      categories: [
        { id: 19, name: 'A5 Notebooks', slug: 'a5-notebooks', link: '' },
        { id: 173, name: 'Eco Friendly Notebooks', slug: 'eco-friendly-notebooks', link: '' },
      ],
    });

    const rule = getShippingRule(ecoProduct);
    expect(rule).toEqual({ unitsPerBox: 30, boxWeight: 7.46, boxesPerPallet: 84 });

    // 100 * (7.46 / 30) = 24.87 kg -> calculated rate
    const res100 = calculateShipping([{ product: ecoProduct, quantity: 100 }]);
    expect(res100.label).toBe('Shipping (Calculated)');
    expect(res100.cost).toBeCloseTo(18.61, 1);
  });

  it('handles lightweight custom gifts without a category rule using real product weight', () => {
    const cardHolder = createMockProduct({
      id: 3618,
      name: 'Dorchester Multi Purpose Card Holder, Black',
      weight: '0.016',
      categories: [{ id: 178, name: 'Card Holders', slug: 'card-holders', link: '' }],
    });

    // 10 * 0.016 = 0.16 kg (< 1 kg)
    expect(calculateShipping([{ product: cardHolder, quantity: 10 }])).toEqual({
      cost: 6.19,
      label: 'Shipping (Under 1kg)',
    });
  });

  it('respects editable rules from WordPress', () => {
    const customRules = mergeShippingRules({ tier1Price: 8.5, palletPrice: 110, maxParcelBoxes: 12 });
    expect(customRules.tier1Price).toBe(8.5);
    expect(customRules.palletPrice).toBe(110);
    expect(customRules.tier2Price).toBe(DEFAULT_SHIPPING_RULES.tier2Price);

    const cardHolder = createMockProduct({ id: 3618, weight: '0.016' });
    expect(calculateShipping([{ product: cardHolder, quantity: 1 }], [], customRules)).toEqual({
      cost: 8.5,
      label: 'Shipping (Under 1kg)',
    });
  });

  it('applies free shipping for abbeygate100 coupon', () => {
    const a4Product = createMockProduct({
      id: 1804,
      name: 'Richmond A4 Desk Diary, Day Per Page, Red',
      weight: '1.1',
      categories: [{ id: 172, name: 'A4 Diaries', slug: 'a4-diaries', link: '' }],
    });

    const res = calculateShipping([{ product: a4Product, quantity: 100 }], ['abbeygate100']);
    expect(res).toEqual({ cost: 0, label: 'Shipping (Free with Coupon)' });
  });
});
