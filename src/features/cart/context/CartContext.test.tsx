import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { CartProvider, useCart, CartItem } from './CartContext';
import * as idb from '@/lib/idb';

// Mock IDB to prevent actual IndexedDB access in JSDOM
vi.mock('@/lib/idb', () => ({
  get: vi.fn(),
  set: vi.fn(),
}));

// Mock cloud cart sync to prevent Next.js cookies() outside request scope in JSDOM
vi.mock('@/features/cart/services/cart-sync', () => ({
  getCloudCart: vi.fn().mockResolvedValue(null),
  syncCartToCloud: vi.fn().mockResolvedValue(undefined),
}));

const { getCurrentPrices, getCartShippingRules } = vi.hoisted(() => ({
  getCurrentPrices: vi.fn(),
  getCartShippingRules: vi.fn(),
}));
vi.mock('@/features/cart/services/cart-prices', () => ({ getCurrentPrices, getCartShippingRules }));
import { DEFAULT_SHIPPING_RULES } from '@/features/products/utils/shipping';

const mockTiers = [
  { min: 1, max: 24, price: 10, noCustomisationPrice: 9.48 },
  { min: 25, max: 49, price: 8, noCustomisationPrice: 7.48 },
  { min: 50, max: null, price: 6, noCustomisationPrice: 5.48 },
];

describe('CartContext & pricedItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (idb.get as any).mockResolvedValue([]);
    getCurrentPrices.mockResolvedValue({});
    getCartShippingRules.mockResolvedValue(DEFAULT_SHIPPING_RULES);
  });

  it('replaces stored prices with current ones, including for saved baskets without price breaks', async () => {
    (idb.get as any).mockResolvedValue([
      { key: 'old', productId: '4185', name: 'Old price', price: 4.58, basePrice: 4.58, priceTiers: [{ min: 1, max: null, price: 4.58 }], quantity: 10 },
      { key: 'saved', productId: '4185', name: 'Saved basket', price: 4.58, quantity: 50 },
    ]);
    getCurrentPrices.mockResolvedValue({
      '4185': {
        basePrice: 8.99 / 1.2,
        priceTiers: [
          { min: 1, max: 49, price: 9.09, noCustomisationPrice: 8.99 / 1.2 },
          { min: 50, max: null, price: 4.33, noCustomisationPrice: 3.81 },
        ],
        isGifts: false,
        categorySlugs: ['pocket-diaries'],
      },
    });

    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
    await waitFor(() => expect(result.current.pricedItems[1]?.unitPrice).toBe(3.81));

    // 10 x £8.99 inc VAT is £89.90, so £74.92 ex VAT (not 10 x a rounded £7.49).
    expect(result.current.pricedItems.map((i) => i.lineTotal)).toEqual([74.92, 190.5]);
    expect(getCurrentPrices).toHaveBeenCalledTimes(1);
  });

  it('hydrates cart from IDB', async () => {
    (idb.get as any).mockResolvedValue([
      { key: 'item-1', name: 'Saved Item', price: 10, quantity: 1 }
    ]);
    
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
    
    await waitFor(() => {
      expect(result.current.items).toHaveLength(1);
    });
    
    expect(result.current.items[0].name).toBe('Saved Item');
  });

  it('derives pricedItems correctly for bulk group tiers', async () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });

    // Wait for hydration
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Add two items that belong to the same colour group
    act(() => {
      result.current.addItem({
        key: 'item-1',
        productId: '1',
        name: 'Item 1',
        image: 'img.jpg',
        price: 10,
        basePrice: 10,
        quantity: 15, // line quantity
        priceTiers: mockTiers,
        colourGroupId: 'group-A'
      });
    });

    act(() => {
      result.current.addItem({
        key: 'item-2',
        productId: '2',
        name: 'Item 2',
        image: 'img.jpg',
        price: 10,
        basePrice: 10,
        quantity: 10, // line quantity
        priceTiers: mockTiers,
        colourGroupId: 'group-A'
      });
    });

    await waitFor(() => expect(result.current.items).toHaveLength(2));

    // Total quantity in group is 25. That hits the [25, 49] tier where price = 8.
    // So BOTH items should be priced at 8 per unit minus the 0.52 customization fee logic if applicable.
    // Wait, by default `isGifts` is false, and since customization is NOT enabled here, the 0.52 fee is SUBTRACTED.
    // Base tier price = 8, unitPrice = 8 - 0.52 = 7.48.
    expect(result.current.pricedItems[0].unitPrice).toBe(7.48);
    expect(result.current.pricedItems[0].lineTotal).toBe(7.48 * 15);
    expect(result.current.pricedItems[0].groupQuantity).toBe(25);

    expect(result.current.pricedItems[1].unitPrice).toBe(7.48);
    expect(result.current.pricedItems[1].lineTotal).toBe(74.8);
    expect(result.current.pricedItems[1].groupQuantity).toBe(25);
  });

  it('handles legacy items with no basePrice or priceTiers', async () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.addItem({
        key: 'legacy-1',
        productId: '1',
        name: 'Legacy',
        image: 'img.jpg',
        price: 12.5,
        quantity: 2,
        // no basePrice, no priceTiers
      });
    });

    await waitFor(() => expect(result.current.items).toHaveLength(1));

    expect(result.current.pricedItems[0].unitPrice).toBe(12.5);
    expect(result.current.pricedItems[0].lineTotal).toBe(25);
  });

  it('subtracts customisation fee when customization is disabled', async () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.addItem({
        key: 'item-1',
        productId: '1',
        name: 'Item 1',
        image: 'img.jpg',
        price: 10,
        basePrice: 10,
        quantity: 10,
        priceTiers: mockTiers,
        customization: { enabled: false } as any
      });
    });

    await waitFor(() => expect(result.current.items).toHaveLength(1));

    // Base price is 10. Tier 1 (1-24) is 10. Customisation disabled removes 0.60.
    // Wait, the fee logic in calculateProductPrice:
    // If not isGifts and customizationEnabled is false, unitPrice = tierPrice - 0.60
    expect(result.current.pricedItems[0].unitPrice).toBe(10 - 0.52);
    expect(result.current.pricedItems[0].lineTotal).toBe(94.8);
  });

  it('charges separate setup fees for ungrouped customised products to match checkout quote', async () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.addItem({
        key: 'diary-1-custom',
        productId: '101',
        name: 'Diary',
        image: 'img.jpg',
        price: 8,
        basePrice: 8,
        quantity: 25,
        priceTiers: mockTiers,
        customization: { enabled: true, choice: 'Embossed', position: 'Center', logoPreviewUrl: 'data:same' } as any,
      });
      result.current.addItem({
        key: 'notebook-2-custom',
        productId: '202',
        name: 'Notebook',
        image: 'img2.jpg',
        price: 8,
        basePrice: 8,
        quantity: 25,
        priceTiers: mockTiers,
        customization: { enabled: true, choice: 'Embossed', position: 'Center', logoPreviewUrl: 'data:same' } as any,
      });
    });

    await waitFor(() => expect(result.current.items).toHaveLength(2));

    expect(result.current.pricedItems[0].setupFee).toBe(48);
    expect(result.current.pricedItems[1].setupFee).toBe(48);
  });
});
