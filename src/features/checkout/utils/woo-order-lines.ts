import { VAT_RATE } from '@/features/products/utils/pricing';
import { OUTLET_OFFER } from '@/features/products/utils/outlet';
import type { CheckoutQuoteLine } from '../types/quote';

export type WooOrderLineItemPayload = {
  product_id: number;
  variation_id?: number;
  quantity: number;
  subtotal: string;
  total: string;
  meta_data: Array<{ key: string; value: string }>;
};

/** Splits a merchandise discount across lines, in pence, and returns each line's net amount in pence. */
function getNetLineCents(lines: Pick<CheckoutQuoteLine, 'lineTotal'>[], merchandiseDiscount: number): number[] {
  const merchandiseSubtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const clampedDiscount = Math.min(merchandiseSubtotal, Math.max(0, merchandiseDiscount));
  let remainingDiscountCents = Math.round(clampedDiscount * 100);

  return lines.map((line, index) => {
    const lineCents = Math.round(line.lineTotal * 100);
    let lineDiscountCents = 0;

    if (remainingDiscountCents > 0 && merchandiseSubtotal > 0) {
      if (index === lines.length - 1) {
        lineDiscountCents = Math.min(lineCents, remainingDiscountCents);
      } else {
        lineDiscountCents = Math.min(
          lineCents,
          Math.round((line.lineTotal / merchandiseSubtotal) * clampedDiscount * 100),
        );
      }
      remainingDiscountCents = Math.max(0, remainingDiscountCents - lineDiscountCents);
    }

    return Math.max(0, lineCents - lineDiscountCents);
  });
}

/**
 * VAT the way WooCommerce calculates it on the order: rounded per line and on shipping, then added up.
 * Rounding once on the total instead can leave the order a penny or two off what was charged.
 */
export function calculateOrderVat(
  lines: Pick<CheckoutQuoteLine, 'lineTotal'>[],
  shippingCost: number,
  merchandiseDiscount = 0,
): number {
  const netCents = [...getNetLineCents(lines, merchandiseDiscount), Math.round(shippingCost * 100)];
  return netCents.reduce((sum, cents) => sum + Math.round(cents * VAT_RATE), 0) / 100;
}

/** Shown under the product on the order, in the confirmation email and on the confirmation page. */
export const OUTLET_ORDER_META = { key: 'Outlet', value: OUTLET_OFFER };

/**
 * Maps checkout quote lines into WooCommerce REST order `line_items`.
 * Always sets explicit `subtotal` (ex-VAT) alongside `total` so WooCommerce does not
 * fall back to VAT-inclusive catalog prices and misreport VAT as a line discount.
 */
export function buildWooOrderLineItems(
  lines: CheckoutQuoteLine[],
  merchandiseDiscount = 0,
): WooOrderLineItemPayload[] {
  const netLineCents = getNetLineCents(lines, merchandiseDiscount);

  return lines.map((line, index) => {
    return {
      product_id: parseInt(line.productId, 10),
      ...(line.variationId ? { variation_id: parseInt(line.variationId, 10) } : {}),
      quantity: line.quantity,
      subtotal: line.lineTotal.toFixed(2),
      total: (netLineCents[index] / 100).toFixed(2),
      meta_data: [
        ...(line.outlet ? [OUTLET_ORDER_META] : []),
        ...(line.customization && line.customization.enabled
          ? [
              { key: 'Custom Logo Choice', value: line.customization.choice || '' },
              ...(line.customization.foilColor
                ? [{ key: 'Foil Colour', value: line.customization.foilColor }]
                : []),
              ...(line.customization.cornerEdges
                ? [{ key: 'Corner Edges', value: line.customization.cornerEdges }]
                : []),
              ...(line.customization.fileName
                ? [{ key: 'Uploaded File', value: line.customization.fileName }]
                : []),
              ...(line.customization.logoUrl
                ? [{ key: 'View Logo', value: line.customization.logoUrl }]
                : []),
              ...(line.customization.previewUrl
                ? [{ key: 'View Proof', value: line.customization.previewUrl }]
                : []),
            ]
          : []),
      ],
    };
  });
}
