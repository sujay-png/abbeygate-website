/** WooCommerce Store API product types (wc/store/v1). */

export type StoreProductImage = {
  id: number;
  src: string;
  thumbnail: string;
  alt: string;
  name: string;
  width?: number;
  height?: number;
};

export type StoreProductCategory = {
  id: number;
  name: string;
  slug: string;
  link: string;
};

export type StoreProductTag = {
  id: number;
  name: string;
  slug: string;
  link: string;
};


export type StoreProductAttribute = {
  id: number;
  name: string;
  taxonomy: string;
  has_variations: boolean;
  terms: { id: number; name: string; slug: string }[];
};

export type StoreProductPrices = {
  price: string;
  regular_price: string;
  sale_price: string;
  currency_code: string;
  currency_symbol: string;
  currency_minor_unit: number;
};

export type StoreProduct = {
  id: number;
  name: string;
  slug: string;
  permalink: string;
  sku: string;
  weight?: string | number;
  short_description: string;
  description: string;
  on_sale: boolean;
  prices: StoreProductPrices;
  price_html: string;
  images: StoreProductImage[];
  categories: StoreProductCategory[];
  tags: StoreProductTag[];
  attributes: StoreProductAttribute[];
  is_purchasable: boolean;
  is_in_stock: boolean;
  average_rating: string;
  review_count: number;
  base_price_range?: BasePriceRange;
};

export type StoreCategory = {
  id: number;
  name: string;
  slug: string;
  description: string;
  parent: number;
  count: number;
  image: { src: string } | null;
  permalink: string;
};

export type StoreAttribute = {
  id: number;
  name: string;
  taxonomy: string;
  count: number;
};

export type StoreAttributeTerm = {
  id: number;
  name: string;
  slug: string;
  count: number;
};

export type ProductFilters = {
  filter_collection?: string[];
  filter_colour?: string[];
  filter_layout?: string[];
  filter_size?: string[];
  filter_product_type?: string[];
  filter_features?: string[];
};

export const FILTER_TAXONOMY_MAP = {
  filter_size: "pa_size",
  filter_colour: "pa_colour",
  filter_layout: "pa_layout",
  filter_collection: "pa_collection",
  filter_product_type: "pa_product-type",
  filter_features: "pa_features",
} as const;

/** Taxonomies where selecting several terms narrows results (product must have ALL of them) instead of widening them. */
export const MATCH_ALL_TAXONOMIES: ReadonlySet<string> = new Set(["pa_features"]);

export type FilterParamKey = keyof typeof FILTER_TAXONOMY_MAP;

/** Ex-VAT unit prices without customisation, as shown on listing cards (bulk first, then single). */
export type BasePriceRange = {
  /** Unit price at the largest quantity threshold. */
  bulk: number;
  /** That largest quantity threshold. */
  bulkQuantity: number;
  /** Unit price at the smallest quantity threshold. */
  single: number;
  /** Outlet only: the standard prices to show as "was". */
  standardBulk?: number;
  standardSingle?: number;
};

export type PriceTier = {
  min: number;
  max: number | null;
  price: number;
  uvPrice?: number;
  noCustomisationPrice?: number;
  /** Outlet only: the unrounded amount already taken off each price above. Add it back for the "was" price. */
  outletReduction?: number;
};

export type LogoCustomization = {
  enabled: boolean;
  choice: string;
  foilColor?: string;
  cornerEdges?: string;
  fileUrl?: string;
  fileName?: string;
  logoFile?: File;
  position: string;
  logoPreviewUrl?: string;
  fullPreviewUrl?: string;
  leftPercent?: number;
  topPercent?: number;
  widthPercent?: number;
  imageBounds?: { top: number, bottom: number, left: number, right: number };
  positionLabel?: string;
  logoScale?: number;
};
