import { cache } from "react";
import type { BasePriceRange, PriceTier } from "../types/store-product";
import type { StoreProduct } from "../types/store-product";
import { getBasePriceRange, parsePriceTiersFromMeta, parseStorePrice, VAT_RATE } from "../utils/pricing";
import { getAllRestProducts, getRestProductMeta } from "./store-products";

export type ProductPricingData = {
  productId: number;
  basePrice: number;
  tiers: PriceTier[];
};

function hasRestCredentials(): boolean {
  return Boolean(
    process.env.WOOCOMMERCE_CONSUMER_KEY &&
      process.env.WOOCOMMERCE_CONSUMER_SECRET,
  );
}

/** Build pricing from an already-fetched Store product (no extra Store API call). */
export async function getProductPricingFromProduct(
  storeProduct: StoreProduct,
): Promise<ProductPricingData> {
  const priceString = storeProduct?.prices?.price ?? "0";
  const minorUnit = storeProduct?.prices?.currency_minor_unit ?? 2;
  const rawBasePrice = parseStorePrice(priceString, minorUnit);
  const calculatedBase = rawBasePrice / 1.2;
  const basePrice = calculatedBase > 0 ? calculatedBase : 1.0;

  // Skip slow REST round-trip when keys aren't configured
  if (!hasRestCredentials()) {
    return {
      productId: storeProduct.id,
      basePrice,
      tiers: buildDefaultTiers(basePrice),
    };
  }

  try {
    const restProduct = await getRestProductMeta(storeProduct.id);
    const tiers = parsePriceTiersFromMeta(restProduct?.meta_data, basePrice);

    return {
      productId: storeProduct.id,
      basePrice,
      tiers: tiers.length > 0 ? tiers : buildDefaultTiers(basePrice),
    };
  } catch {
    return {
      productId: storeProduct.id,
      basePrice,
      tiers: buildDefaultTiers(basePrice),
    };
  }
}

/** Fallback tier structure when B2B King meta is unavailable. */
export function buildDefaultTiers(basePrice: number): PriceTier[] {
  return [
    { min: 1, max: 24, price: basePrice },
    { min: 25, max: 49, price: Number((basePrice * 0.8).toFixed(2)) },
    { min: 50, max: 99, price: Number((basePrice * 0.75).toFixed(2)) },
    { min: 100, max: null, price: Number((basePrice * 0.65).toFixed(2)) },
  ];
}

/**
 * Ex-VAT, no-customisation price range (largest to smallest quantity threshold) for each product.
 * Reads the cached REST catalogue, which is tagged 'products' with 24-hour revalidation.
 */
export const getProductPriceRangeMap = cache(async (): Promise<Record<number, BasePriceRange>> => {
  if (!hasRestCredentials()) return {};

  const ranges: Record<number, BasePriceRange> = {};
  for (const product of await getAllRestProducts()) {
    if (!product?.id) continue;
    // WooCommerce prices include VAT; tier prices do not.
    const basePrice = (parseFloat(product.regular_price || '0') || 0) / (1 + VAT_RATE);
    const range = getBasePriceRange(parsePriceTiersFromMeta(product.meta_data, basePrice), basePrice);
    if (range) ranges[product.id] = range;
  }
  return ranges;
});
