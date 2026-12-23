import type { StoreProduct } from "../types/store-product";

type ShippingCartItem = {
  product: StoreProduct;
  quantity: number;
};

type ShippingResult = {
  cost: number;
  label: string;
};

const CATEGORY_SHIPPING_RULES: Record<
  string,
  { unitsPerBox: number; boxWeight: number; boxesPerPallet: number }
> = {
  "pocket-diaries": { unitsPerBox: 100, boxWeight: 11.2, boxesPerPallet: 54 },
  "a6-notebooks": { unitsPerBox: 100, boxWeight: 11.2, boxesPerPallet: 54 },
  dpp: { unitsPerBox: 20, boxWeight: 10, boxesPerPallet: 84 },
  wtv: { unitsPerBox: 20, boxWeight: 11.6, boxesPerPallet: 84 },
  "quarto-wtv": { unitsPerBox: 20, boxWeight: 12.7, boxesPerPallet: 54 },
  "quarto-dpp": { unitsPerBox: 10, boxWeight: 11.4, boxesPerPallet: 84 },
  "a4-diaries": { unitsPerBox: 10, boxWeight: 11.9, boxesPerPallet: 84 },
  "a5-notebooks": { unitsPerBox: 30, boxWeight: 7.46, boxesPerPallet: 84 },
  "eco-friendly-notebooks": { unitsPerBox: 30, boxWeight: 7.46, boxesPerPallet: 84 },
};

export function getShippingRule(product: StoreProduct) {
  const categorySlugs = (product.categories || []).map((c) => c.slug);
  const nameLower = (product.name || "").toLowerCase();

  // 1. Quarto Diaries (differentiate DPP vs WTV from product title)
  if (categorySlugs.includes("quarto-diaries") || categorySlugs.includes("quarto-diary")) {
    if (nameLower.includes("day per page") || nameLower.includes("dpp")) {
      return CATEGORY_SHIPPING_RULES["quarto-dpp"];
    }
    return CATEGORY_SHIPPING_RULES["quarto-wtv"];
  }

  // 2. A5 Diaries (differentiate DPP vs WTV from product title)
  if (categorySlugs.includes("a5-diaries") || categorySlugs.includes("a5-diary")) {
    if (nameLower.includes("day per page") || nameLower.includes("dpp")) {
      return CATEGORY_SHIPPING_RULES["dpp"];
    }
    return CATEGORY_SHIPPING_RULES["wtv"];
  }

  // 3. A4 Diaries
  if (categorySlugs.includes("a4-diaries") || categorySlugs.includes("a4-diary")) {
    return CATEGORY_SHIPPING_RULES["a4-diaries"];
  }

  // 4. Pocket Diaries
  if (categorySlugs.includes("pocket-diaries")) {
    return CATEGORY_SHIPPING_RULES["pocket-diaries"];
  }

  // 5. Eco Friendly Notebooks
  if (categorySlugs.includes("eco-friendly-notebooks") || categorySlugs.includes("eco")) {
    return CATEGORY_SHIPPING_RULES["eco-friendly-notebooks"];
  }

  // 6. A5 Notebooks
  if (categorySlugs.includes("a5-notebooks")) {
    return CATEGORY_SHIPPING_RULES["a5-notebooks"];
  }

  // 7. A6 Notebooks
  if (categorySlugs.includes("a6-notebooks")) {
    return CATEGORY_SHIPPING_RULES["a6-notebooks"];
  }

  // Direct category slug fallback
  for (const slug of categorySlugs) {
    if (CATEGORY_SHIPPING_RULES[slug]) {
      return CATEGORY_SHIPPING_RULES[slug];
    }
  }

  return null;
}

export type ShippingRules = {
  tier1MaxKg: number;
  tier1Price: number;
  tier2MaxKg: number;
  tier2Price: number;
  tier3MaxKg: number;
  tier3Price: number;
  maxParcelWeightKg: number;
  maxParcelBoxes: number;
  palletPrice: number;
  formulaBaseRate: number;
  formulaRateMult: number;
  formulaSurchargeMult: number;
  formulaRatePerKg: number;
  formulaMarkup: number;
};

export const DEFAULT_SHIPPING_RULES: ShippingRules = {
  tier1MaxKg: 1,
  tier1Price: 6.19,
  tier2MaxKg: 5,
  tier2Price: 7.21,
  tier3MaxKg: 20,
  tier3Price: 15.75,
  maxParcelWeightKg: 160,
  maxParcelBoxes: 16,
  palletPrice: 96,
  formulaBaseRate: 7.68,
  formulaRateMult: 1.125,
  formulaSurchargeMult: 1.14,
  formulaRatePerKg: 0.32,
  formulaMarkup: 1.6,
};

/** Merge untrusted API values onto defaults, ignoring missing or non-positive/NaN entries. */
export function mergeShippingRules(input?: Partial<Record<keyof ShippingRules, unknown>> | null): ShippingRules {
  if (!input || typeof input !== 'object') return DEFAULT_SHIPPING_RULES;
  const pick = (key: keyof ShippingRules, allowZero = false): number => {
    const raw = input[key];
    const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return DEFAULT_SHIPPING_RULES[key];
    if (allowZero ? num < 0 : num <= 0) return DEFAULT_SHIPPING_RULES[key];
    return num;
  };
  return {
    tier1MaxKg: pick('tier1MaxKg'),
    tier1Price: pick('tier1Price', true),
    tier2MaxKg: pick('tier2MaxKg'),
    tier2Price: pick('tier2Price', true),
    tier3MaxKg: pick('tier3MaxKg'),
    tier3Price: pick('tier3Price', true),
    maxParcelWeightKg: pick('maxParcelWeightKg'),
    maxParcelBoxes: pick('maxParcelBoxes'),
    palletPrice: pick('palletPrice', true),
    formulaBaseRate: pick('formulaBaseRate', true),
    formulaRateMult: pick('formulaRateMult'),
    formulaSurchargeMult: pick('formulaSurchargeMult'),
    formulaRatePerKg: pick('formulaRatePerKg', true),
    formulaMarkup: pick('formulaMarkup'),
  };
}

function parseUnitWeightKg(weight: StoreProduct['weight']): number {
  if (typeof weight === 'number') return Number.isFinite(weight) && weight > 0 ? weight : 0;
  if (typeof weight === 'string') {
    const parsed = parseFloat(weight.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  return 0;
}

export function calculateShipping(
  items: ShippingCartItem[],
  appliedCoupons: string[] = [],
  rules: ShippingRules = DEFAULT_SHIPPING_RULES,
): ShippingResult {
  if (appliedCoupons.map((c) => c.toLowerCase()).includes("abbeygate100")) {
    return { cost: 0, label: "Shipping (Free with Coupon)" };
  }

  let totalWeight = 0;
  let totalPallets = 0;
  let totalBoxes = 0;

  for (const { product, quantity } of items) {
    if (!quantity || quantity <= 0) continue;
    const rule = getShippingRule(product);
    const unitWeightKg = parseUnitWeightKg(product.weight);

    if (unitWeightKg > 0) {
      totalWeight += unitWeightKg * quantity;
    } else if (rule) {
      // Fallback only when a product has no weight set in WooCommerce.
      totalWeight += (rule.boxWeight / rule.unitsPerBox) * quantity;
    }

    if (rule) {
      const boxes = Math.ceil(quantity / rule.unitsPerBox);
      totalPallets += boxes / rule.boxesPerPallet;
      totalBoxes += boxes;
    }
  }

  const roundedPallets = Math.max(1, Math.ceil(totalPallets));

  if (totalWeight > rules.maxParcelWeightKg || totalBoxes > rules.maxParcelBoxes) {
    return {
      cost: roundedPallets * rules.palletPrice,
      label: `Shipping (${roundedPallets} Pallet${roundedPallets !== 1 ? "s" : ""})`,
    };
  }

  if (totalWeight < rules.tier1MaxKg) {
    return { cost: rules.tier1Price, label: `Shipping (Under ${rules.tier1MaxKg}kg)` };
  }

  if (totalWeight < rules.tier2MaxKg) {
    return { cost: rules.tier2Price, label: `Shipping (Under ${rules.tier2MaxKg}kg)` };
  }

  if (totalWeight < rules.tier3MaxKg) {
    return { cost: rules.tier3Price, label: `Shipping (Under ${rules.tier3MaxKg}kg)` };
  }

  const baseRate = rules.formulaBaseRate * rules.formulaRateMult;
  const baseCost = baseRate * rules.formulaSurchargeMult;
  const extraWeight = totalWeight - rules.tier3MaxKg;
  const adjustedRate = rules.formulaRatePerKg * rules.formulaSurchargeMult;
  const extraCost = extraWeight > 0 ? extraWeight * adjustedRate : 0;
  const formulaCost = rules.formulaMarkup * (baseCost + extraCost);

  return { cost: formulaCost, label: "Shipping (Calculated)" };
}
