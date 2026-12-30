import { getProductPricingFromProduct } from '@/features/products/services/pricing';
import { withPlainName } from '@/features/products/utils/product-name';
import { storeFetch } from '@/lib/woocommerce/store-api';
import { woocommerceFetch } from '@/lib/woocommerce/client';
import { calculateProductPrice, getCornerEdgesPricing, isGiftsProduct, isUvOnlyProduct, getBrandingSetupFee, CUSTOMIZATION_MIN_QTY } from '@/features/products/utils/pricing';
import { calculateOrderVat } from '@/features/checkout/utils/woo-order-lines';
import { calculateShipping } from '@/features/products/utils/shipping';
import { getShippingRules } from '@/features/products/services/shipping-rules';
import type { StoreProduct } from '@/features/products/types/store-product';
import type { CheckoutQuote, CheckoutQuoteItemInput, CheckoutQuoteRequest } from '@/features/checkout/types/quote';

const MAX_LINE_ITEMS = 50;
const MAX_LINE_QUANTITY = 10_000;

function validateInput(input: unknown): CheckoutQuoteRequest {
  if (!input || typeof input !== 'object' || !Array.isArray((input as CheckoutQuoteRequest).items)) {
    throw new Error('A cart with at least one item is required.');
  }

  const items = (input as CheckoutQuoteRequest).items;
  if (!items.length || items.length > MAX_LINE_ITEMS) {
    throw new Error('Cart must contain between 1 and 50 items.');
  }

  for (const item of items) {
    if (!item || !/^\d+$/.test(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_LINE_QUANTITY) {
      throw new Error('One or more cart items are invalid.');
    }
    if (item.variationId && !/^\d+$/.test(item.variationId)) {
      throw new Error('One or more product variations are invalid.');
    }
  }

  const couponCode = typeof (input as CheckoutQuoteRequest).couponCode === 'string'
    ? (input as CheckoutQuoteRequest).couponCode?.trim().toUpperCase()
    : undefined;
  if (couponCode && !/^[A-Z0-9_-]{1,50}$/.test(couponCode)) throw new Error('Coupon code is invalid.');
  return { items, couponCode };
}

type WooCoupon = {
  code: string;
  amount: string;
  discount_type: 'percent' | 'fixed_cart' | 'fixed_product';
  date_expires: string | null;
  usage_limit: number | null;
  usage_count: number;
  minimum_amount: string;
  maximum_amount: string;
  free_shipping: boolean;
};

async function applyCoupon(code: string | undefined, amountToDiscount: number): Promise<{ discount: number; couponCode?: string; freeShipping: boolean; isHundredPercent: boolean }> {
  if (!code) return { discount: 0, freeShipping: false, isHundredPercent: false };
  const coupons = await woocommerceFetch<WooCoupon[]>({ path: '/coupons', params: { code, per_page: 1 }, revalidate: false });
  const coupon = coupons.find((candidate) => candidate.code.toUpperCase() === code);
  if (!coupon) throw new Error('Coupon code was not found.');
  if (coupon.date_expires && new Date(coupon.date_expires) <= new Date()) throw new Error('Coupon code has expired.');
  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) throw new Error('Coupon code has reached its usage limit.');
  const minimum = Number(coupon.minimum_amount || 0);
  const maximum = Number(coupon.maximum_amount || 0);
  if (amountToDiscount < minimum) throw new Error(`Coupon requires a minimum spend of £${minimum.toFixed(2)}.`);
  if (maximum > 0 && amountToDiscount > maximum) throw new Error(`Coupon is valid only up to £${maximum.toFixed(2)}.`);

  const amount = Number(coupon.amount || 0);
  const isHundredPercent = coupon.discount_type === 'percent' && amount >= 100;
  const discount = coupon.discount_type === 'percent' ? amountToDiscount * (amount / 100) : amount;
  return { 
    discount: Number(Math.min(amountToDiscount, discount).toFixed(2)), 
    couponCode: coupon.code, 
    freeShipping: coupon.free_shipping || isHundredPercent,
    isHundredPercent
  };
}

async function getStoreProduct(productId: string): Promise<StoreProduct> {
  return withPlainName(await storeFetch<StoreProduct>(`/products/${productId}`, { revalidate: 60, tags: ['products', `product-${productId}`] }));
}

const GENERIC_GROUPING_TAGS = new Set([
  'best seller',
  'best-seller',
  'bestseller',
  'new',
  'featured',
  'popular',
  'sale',
  'diary',
  'diaries',
  'notebook',
  'notebooks',
]);

function getGroupingTagKeys(product: StoreProduct): Set<string> {
  const keys = new Set<string>();
  for (const tag of product.tags || []) {
    const slug = (tag.slug || '').toLowerCase().trim();
    const name = (tag.name || '').toLowerCase().trim();
    if (!slug && !name) continue;
    if (/^\d{4}$/.test(slug) || /^\d{4}$/.test(name)) continue;
    if (GENERIC_GROUPING_TAGS.has(slug) || GENERIC_GROUPING_TAGS.has(name)) continue;
    keys.add(tag.id ? `id:${tag.id}` : `slug:${slug || name}`);
  }
  return keys;
}

function canShareColourGroup(a: StoreProduct, b: StoreProduct): boolean {
  if (a.id === b.id) return true;
  const tagsA = getGroupingTagKeys(a);
  if (tagsA.size === 0) return false;
  const tagsB = getGroupingTagKeys(b);
  for (const key of tagsA) {
    if (tagsB.has(key)) return true;
  }
  return false;
}

function resolveGroupAnchorIndex(
  index: number,
  items: CheckoutQuoteItemInput[],
  products: StoreProduct[],
): number {
  const groupId = items[index].colourGroupId;
  if (!groupId) return index;
  const match = items.findIndex(
    (candidate, candidateIndex) =>
      candidate.colourGroupId === groupId &&
      canShareColourGroup(products[candidateIndex], products[index]),
  );
  return match === -1 ? index : match;
}

function verifiedGroupQuantity(
  index: number,
  items: CheckoutQuoteItemInput[],
  products: StoreProduct[],
): number {
  const groupId = items[index].colourGroupId;
  if (!groupId) return items[index].quantity;
  const targetAnchor = resolveGroupAnchorIndex(index, items, products);
  return items.reduce((sum, candidate, candidateIndex) => {
    if (
      candidate.colourGroupId === groupId &&
      resolveGroupAnchorIndex(candidateIndex, items, products) === targetAnchor
    ) {
      return sum + candidate.quantity;
    }
    return sum;
  }, 0);
}

/**
 * Produces a server-side quote from current WooCommerce product data.
 * This quote is a prerequisite for payment; the payment implementation must
 * request a fresh quote and persist it in a durable checkout session.
 */
export async function createCheckoutQuote(payload: unknown): Promise<CheckoutQuote> {
  const { items, couponCode } = validateInput(payload);
  const products = await Promise.all(items.map((item) => getStoreProduct(item.productId)));

  const lines = await Promise.all(items.map(async (item, index) => {
    const product = products[index];
    if (!product.is_purchasable || !product.is_in_stock) {
      throw new Error(`${product.name} is no longer available.`);
    }

    const pricing = await getProductPricingFromProduct(product);
    const customization = item.customization;
    const cornerEdges = customization?.cornerEdges;
    const cornerEdgePrice = cornerEdges && cornerEdges !== 'None' ? getCornerEdgesPricing(product).pricePerPair : 0;
    
    const isGifts = isGiftsProduct(product);
    const isUvOnly = isUvOnlyProduct(product);
    const groupQty = verifiedGroupQuantity(index, items, products);
    const customizationEnabled = !isGifts && groupQty >= CUSTOMIZATION_MIN_QTY && Boolean(customization?.enabled);
    const effectiveCustomization = customization
      ? {
          ...customization,
          ...(isUvOnly && customizationEnabled ? { choice: 'UV Print', foilColor: undefined } : {}),
        }
      : undefined;
    
    const price = calculateProductPrice({
      quantity: groupQty,
      basePrice: pricing.basePrice,
      tiers: pricing.tiers,
      customizationEnabled,
      blockingType: effectiveCustomization?.choice,
      cornerEdges,
      cornerEdgePrice,
      isGifts,
    });

    let setupFee = 0;
    if (customizationEnabled) {
      const targetAnchor = resolveGroupAnchorIndex(index, items, products);
      const firstCustomInGroup = items.findIndex((candidate, candidateIndex) => {
        if (resolveGroupAnchorIndex(candidateIndex, items, products) !== targetAnchor) return false;
        const candidateGroupQty = verifiedGroupQuantity(candidateIndex, items, products);
        return (
          !isGiftsProduct(products[candidateIndex]) &&
          candidateGroupQty >= CUSTOMIZATION_MIN_QTY &&
          Boolean(candidate.customization?.enabled)
        );
      });
      if (firstCustomInGroup === index) {
        setupFee = getBrandingSetupFee(effectiveCustomization?.choice);
      }
    }

    return {
      productId: item.productId,
      variationId: item.variationId,
      name: product.name,
      quantity: item.quantity,
      unitPrice: Number(price.unitPrice.toFixed(2)),
      lineTotal: Number((price.unitPrice * item.quantity + setupFee).toFixed(2)),
      outlet: price.standardUnitPrice !== undefined,
      customization: effectiveCustomization,
      image: item.customization?.fullPreviewUrl || product.images?.[0]?.src || product.images?.[0]?.thumbnail,
      product,
    };
  }));

  const subtotal = Number(lines.reduce((sum, line) => sum + line.lineTotal, 0).toFixed(2));
  
  // Calculate base shipping before applying the coupon using live editable WooCommerce rules
  const shippingRules = await getShippingRules();
  let shipping = calculateShipping(
    lines.map((line) => ({ product: line.product, quantity: line.quantity })),
    [],
    shippingRules,
  );
  
  // Apply coupon against merchandise subtotal so percentage coupons and min/max spend rules do not include shipping
  const coupon = await applyCoupon(couponCode, subtotal);
  
  // Re-calculate shipping if the coupon explicitly grants free shipping or is a 100% discount
  if (coupon.freeShipping || coupon.isHundredPercent || couponCode?.toLowerCase() === 'abbeygate100') {
    shipping = calculateShipping(
      lines.map((line) => ({ product: line.product, quantity: line.quantity })),
      ['abbeygate100'],
      shippingRules,
    );
  }
  
  // Taxable amount is the overall total minus the discount
  let discountAmount = coupon.discount;
  if (coupon.isHundredPercent || couponCode?.toLowerCase() === 'abbeygate100') {
    discountAmount = subtotal + shipping.cost;
  }
  const shippingCost = Number(shipping.cost.toFixed(2));
  const taxableAmount = Math.max(0, subtotal + shippingCost - discountAmount);
  const vat = taxableAmount > 0 ? calculateOrderVat(lines, shippingCost, discountAmount) : 0;

  return {
    currency: 'GBP',
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    lines: lines.map((line) => ({
      productId: line.productId,
      variationId: line.variationId,
      name: line.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
      ...(line.outlet && { outlet: true }),
      customization: line.customization,
    })),
    subtotal,
    discount: discountAmount,
    couponCode: coupon.couponCode || (couponCode?.toLowerCase() === 'abbeygate100' ? 'ABBEYGATE100' : undefined),
    shipping: { label: shipping.label, cost: shippingCost },
    vat,
    total: Number((taxableAmount + vat).toFixed(2)),
    warnings: ['Coupon product restrictions, customer-specific restrictions, and usage reservation must be re-validated when the WooCommerce order is created.'],
  };
}
