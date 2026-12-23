'use client';

import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef, ReactNode } from 'react';
import type { LogoCustomization } from '@/features/products/types/store-product';
import type { StoreProduct, PriceTier } from '@/features/products/types/store-product';
import { calculateShipping, DEFAULT_SHIPPING_RULES, type ShippingRules } from '@/features/products/utils/shipping';
import { calculateOrderVat } from '@/features/checkout/utils/woo-order-lines';
import { getCartShippingRules, getCurrentPrices, type CurrentPrices } from '../services/cart-prices';
import { calculateProductPrice, CUSTOMIZATION_MIN_QTY, getCornerEdgesPricing, isUvOnlyProduct, getBrandingSetupFee } from '@/features/products/utils/pricing';
import * as idb from '@/lib/idb';
import toast from 'react-hot-toast';
import { getCloudCart, saveCloudCart, clearCloudCart } from '@/features/cart/services/cart-sync';
import { mergeCarts } from '@/features/cart/utils/merge-cart';

export type CartColourOption = {
  productId: string;
  productName: string;
  sku?: string;
  name: string;
  slug: string;
  hex: string;
  imageSrc?: string;
};

export type ProofStatus = 'ready' | 'pending' | 'failed';

export interface CartItem {
  key: string;
  productId: string;
  sku?: string;
  slug?: string;
  variationId?: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  attributes?: { name: string; value: string }[];
  customization?: LogoCustomization;
  categorySlugs?: string[];
  weight?: string | number;
  
  colourGroupId?: string;
  colour?: { name: string; slug: string; hex: string };
  colourOptions?: CartColourOption[];
  proofStatus?: ProofStatus;
  
  basePrice?: number;
  priceTiers?: PriceTier[];
  isGifts?: boolean;
  
  proofGeometry?: { widthMm: number; heightMm: number; isDiary: boolean; isBicolour?: boolean; isHorizon?: boolean };
}

export type PricedItem = CartItem & {
  unitPrice: number;
  /** Outlet only: the unit price at the standard product price, to show as "was". */
  standardUnitPrice?: number;
  setupFee: number;
  lineTotal: number;
  groupQuantity: number;
};

interface CartContextValue {
  items: CartItem[];
  pricedItems: PricedItem[];
  isOpen: boolean;
  isLoading: boolean;
  itemCount: number;
  subtotal: number;
  shippingCost: number;
  shippingLabel: string;
  vatCost: number;
  total: number;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, 'key'> & { key?: string }) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  updateQuantity: (key: string, quantity: number) => Promise<void>;
  updateItem: (key: string, patch: Partial<CartItem>) => Promise<void>;
  insertItemAfter: (afterKey: string, item: Omit<CartItem, 'key'> & { key?: string }) => Promise<string>;
  clearCart: () => void;
  isHydrated: boolean;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

const CART_STORAGE_KEY = 'abbeygate-cart';

async function loadCartFromStorage(): Promise<CartItem[]> {
  if (typeof window === 'undefined') return [];
  const stored = await idb.get<CartItem[]>(CART_STORAGE_KEY);
  return stored || [];
}

function saveCartToStorage(items: CartItem[]) {
  if (typeof window === 'undefined') return;
  idb.set(CART_STORAGE_KEY, items);
}

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [currentPrices, setCurrentPrices] = useState<Record<string, CurrentPrices>>({});
  const [shippingRules, setShippingRules] = useState<ShippingRules>(DEFAULT_SHIPPING_RULES);
  const requestedPricesRef = useRef(new Set<string>());
  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    loadCartFromStorage().then(async (storedItems) => {
      let finalItems = storedItems;
      try {
        const cloudData = await getCloudCart();
        if (cloudData) {
          const lastSyncedUser = typeof window !== 'undefined' ? localStorage.getItem('abbeygate-cart-user') : null;
          if (lastSyncedUser === String(cloudData.userId)) {
            // Already synced on this device: cloud cart is the authoritative truth.
            // Do NOT resurrect deleted local items; preserve local File objects if present.
            finalItems = cloudData.items.map(cloudItem => {
              const matchingLocal = storedItems.find(l => l.key === cloudItem.key);
              if (matchingLocal?.customization?.logoFile) {
                return {
                  ...cloudItem,
                  customization: {
                    ...cloudItem.customization,
                    logoFile: matchingLocal.customization.logoFile,
                  } as LogoCustomization
                };
              }
              return cloudItem;
            });
          } else {
            // New login or fresh device login: merge local guest items with cloud cart once
            finalItems = mergeCarts(storedItems, cloudData.items);
            if (typeof window !== 'undefined') {
              localStorage.setItem('abbeygate-cart-user', String(cloudData.userId));
            }
          }
        } else {
          // Logged out / guest user
          if (typeof window !== 'undefined') {
            localStorage.removeItem('abbeygate-cart-user');
          }
        }
      } catch (err) {
        console.warn('Failed to load cloud cart:', err);
      }
      setItems(finalItems);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (hydrated) {
      saveCartToStorage(items);

      // Debounce cloud sync to Redis (800ms) to conserve free tier commands
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
      syncTimeoutRef.current = setTimeout(() => {
        saveCloudCart(items).catch((err) => {
          console.warn('Background cloud cart sync error:', err);
        });
      }, 800);
    }

    return () => {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
    };
  }, [items, hydrated]);

  // Fetch live editable shipping rules from WordPress (WooCommerce -> Shipping Rules).
  useEffect(() => {
    if (!hydrated) return;
    getCartShippingRules()
      .then((rules) => setShippingRules(rules))
      .catch(() => {});
  }, [hydrated]);

  // Stored baskets carry the prices from when items were added, and re-added saved baskets have no
  // quantity breaks. Load current prices so the basket always agrees with the checkout quote.
  useEffect(() => {
    if (!hydrated) return;
    const requested = requestedPricesRef.current;
    const ids = [...new Set(items.map((i) => i.productId))].filter((id) => id && !requested.has(id));
    if (!ids.length) return;

    ids.forEach((id) => requested.add(id));
    getCurrentPrices(ids)
      .then((prices) => setCurrentPrices((prev) => ({ ...prev, ...prices })))
      .catch((err) => {
        console.warn('Failed to refresh basket prices:', err);
        ids.forEach((id) => requested.delete(id));
      });
  }, [items, hydrated]);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('openCart') === 'true') {
        // Use a small timeout to ensure everything is mounted
        setTimeout(() => {
          openCart();
          params.delete('openCart');
          const newUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '') + window.location.hash;
          window.history.replaceState({}, '', newUrl);
        }, 100);
      }
    }
  }, [openCart]);

  const addItem = useCallback(async (item: Omit<CartItem, 'key'> & { key?: string }) => {
    setIsLoading(true);
    try {
      const customKey = item.customization?.enabled ? '-custom' : '';
      const key =
        item.key ??
        `${item.productId}${item.variationId ? `-${item.variationId}` : ''}${customKey}-${Date.now()}`;

      const safeItem = { ...item, key, colourGroupId: item.colourGroupId ?? key };
      setItems((prev) => [...prev, safeItem as CartItem]);
      toast.success(`${item.quantity}x ${item.name} added to basket`);
      openCart();
    } finally {
      setIsLoading(false);
    }
  }, [openCart]);

  const removeItem = useCallback(async (key: string) => {
    setIsLoading(true);
    try {
      const itemToRemove = items.find((i) => i.key === key);
      if (itemToRemove) {
        toast.success(`${itemToRemove.name} removed from basket`, {
          style: { background: '#333', color: '#fff' }
        });
        import('@/lib/analytics').then(({ trackRemoveFromCart }) => {
          trackRemoveFromCart(itemToRemove);
        });
      }
      setItems((prev) => prev.filter((i) => i.key !== key));
    } finally {
      setIsLoading(false);
    }
  }, [items]);

  const updateQuantity = useCallback(async (key: string, quantity: number) => {
    if (quantity < 1) return removeItem(key);
    setIsLoading(true);
    try {
      setItems((prev) => prev.map((i) => (i.key === key ? { ...i, quantity } : i)));
    } finally {
      setIsLoading(false);
    }
  }, [removeItem]);

  const updateItem = useCallback(async (key: string, patch: Partial<CartItem>) => {
    setIsLoading(true);
    try {
      setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const insertItemAfter = useCallback(async (afterKey: string, item: Omit<CartItem, 'key'> & { key?: string }) => {
    setIsLoading(true);
    try {
      const customKey = item.customization?.enabled ? '-custom' : '';
      const newKey =
        item.key ??
        `${item.productId}${item.variationId ? `-${item.variationId}` : ''}${customKey}-${Date.now()}`;

      const safeItem = { ...item, key: newKey, colourGroupId: item.colourGroupId ?? newKey };
      
      setItems((prev) => {
        const index = prev.findIndex(i => i.key === afterKey);
        if (index === -1) return [...prev, safeItem as CartItem];
        const next = [...prev];
        next.splice(index + 1, 0, safeItem as CartItem);
        return next;
      });
      return newKey;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    idb.set(CART_STORAGE_KEY, []);
    clearCloudCart().catch((err) => console.warn('Failed to clear cloud cart:', err));
  }, []);

  const pricedItems = useMemo<PricedItem[]>(() => {
    const seenCustomGroups = new Set<string>();

    return items.map(storedItem => {
      const item: CartItem = { ...storedItem, ...currentPrices[storedItem.productId] };
      const groupQuantity = item.colourGroupId
        ? items.filter(i => (i.colourGroupId ?? i.key) === (item.colourGroupId ?? item.key)).reduce((sum, i) => sum + i.quantity, 0)
        : item.quantity;
      
      let unitPrice = item.price;
      let standardUnitPrice: number | undefined;
      let setupFee = 0;

      const customizationEnabled = !(item.isGifts ?? false) && groupQuantity >= CUSTOMIZATION_MIN_QTY && !!item.customization?.enabled;

      // These products are UV print only; checkout applies the same rule.
      const blockingType = isUvOnlyProduct(item as Pick<StoreProduct, 'name' | 'slug' | 'sku'>) ? 'UV Print' : item.customization?.choice;

      if (item.basePrice !== undefined) {
        ({ unitPrice, standardUnitPrice } = calculateProductPrice({
          quantity: groupQuantity,
          basePrice: item.basePrice,
          tiers: item.priceTiers ?? [],
          customizationEnabled,
          blockingType,
          cornerEdges: item.customization?.cornerEdges,
          cornerEdgePrice: item.customization?.cornerEdges && item.customization.cornerEdges !== 'None' ? getCornerEdgesPricing(item as any).pricePerPair : 0,
          isGifts: item.isGifts ?? false,
        }));
      }

      if (customizationEnabled) {
        const setupGroupKey = item.colourGroupId ?? item.key;
        if (!seenCustomGroups.has(setupGroupKey)) {
          seenCustomGroups.add(setupGroupKey);
          setupFee = getBrandingSetupFee(blockingType);
        }
      }

      const roundedUnitPrice = Number(unitPrice.toFixed(2));
      // Multiply the exact unit price, as the product page and checkout quote do.
      const lineTotal = Number((unitPrice * item.quantity + setupFee).toFixed(2));

      return {
        ...item,
        unitPrice: roundedUnitPrice,
        standardUnitPrice,
        setupFee,
        lineTotal,
        groupQuantity
      };
    });
  }, [items, currentPrices]);

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
  const subtotal = useMemo(
    () => Number(pricedItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)),
    [pricedItems],
  );

  const { cost: shippingCost, label: shippingLabel } = useMemo(() => {
    const shippingItems = pricedItems.map((item) => ({
      product: {
        weight: item.weight,
        categories: (item.categorySlugs ?? []).map((slug) => ({
          id: 0,
          name: slug,
          slug,
          link: '',
        })),
      } as StoreProduct,
      quantity: item.quantity,
    }));
    const result = calculateShipping(shippingItems, [], shippingRules);
    return { ...result, cost: Number(result.cost.toFixed(2)) };
  }, [pricedItems, shippingRules]);

  const vatCost = useMemo(
    () => calculateOrderVat(pricedItems, shippingCost),
    [pricedItems, shippingCost],
  );
  const total = Number((subtotal + shippingCost + vatCost).toFixed(2));

  const value: CartContextValue = {
    items,
    pricedItems,
    isOpen,
    isLoading,
    itemCount,
    subtotal,
    shippingCost,
    shippingLabel,
    vatCost,
    total,
    openCart,
    closeCart,
    addItem,
    removeItem,
    updateQuantity,
    updateItem,
    insertItemAfter,
    clearCart,
    isHydrated: hydrated,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
};
