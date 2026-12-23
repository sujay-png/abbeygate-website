'use server';

import { storeFetch } from '@/lib/woocommerce/store-api';
import { getProductPricingFromProduct } from '@/features/products/services/pricing';
import { getShippingRules } from '@/features/products/services/shipping-rules';
import type { ShippingRules } from '@/features/products/utils/shipping';
import type { PriceTier, StoreProduct } from '@/features/products/types/store-product';
import { isGiftsProduct } from '@/features/products/utils/pricing';

export type CurrentPrices = {
  basePrice: number;
  priceTiers: PriceTier[];
  isGifts: boolean;
  categorySlugs: string[];
  weight?: string | number;
};

export async function getCartShippingRules(): Promise<ShippingRules> {
  return getShippingRules();
}

/**
 * Current price tables for products in the basket, from the same source as the checkout quote.
 * Products that cannot be loaded are left out, so the basket keeps the prices it already has.
 */
export async function getCurrentPrices(productIds: string[]): Promise<Record<string, CurrentPrices>> {
  if (!Array.isArray(productIds)) return {};
  const ids = [...new Set(productIds)].filter((id) => typeof id === 'string' && /^\d+$/.test(id)).slice(0, 50);

  const results = await Promise.allSettled(
    ids.map(async (id) => {
      const product = await storeFetch<StoreProduct>(`/products/${id}`, { revalidate: 60, tags: ['products', `product-${id}`] });
      const { basePrice, tiers } = await getProductPricingFromProduct(product);
      const prices: CurrentPrices = {
        basePrice,
        priceTiers: tiers,
        isGifts: isGiftsProduct(product),
        categorySlugs: product.categories.map((c) => c.slug),
        weight: product.weight,
      };
      return [id, prices] as const;
    }),
  );
  return Object.fromEntries(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
}
