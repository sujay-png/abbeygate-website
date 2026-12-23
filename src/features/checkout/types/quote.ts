export type CheckoutCustomizationInput = {
  enabled: boolean;
  choice?: string;
  cornerEdges?: string;
  foilColor?: string;
  fileName?: string;
  fullPreviewUrl?: string;
  logoUrl?: string;
  previewUrl?: string;
};

export type CheckoutQuoteItemInput = {
  productId: string;
  variationId?: string;
  quantity: number;
  colourGroupId?: string;
  customization?: CheckoutCustomizationInput;
};

export type CheckoutQuoteRequest = {
  items: CheckoutQuoteItemInput[];
  couponCode?: string;
};

export type CheckoutQuoteLine = {
  productId: string;
  variationId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Set when the line was priced with the Outlet discount, so the order records it. */
  outlet?: boolean;
  customization?: CheckoutCustomizationInput;
  image?: string;
};

export type CheckoutQuote = {
  currency: 'GBP';
  expiresAt: string;
  lines: CheckoutQuoteLine[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shipping: { label: string; cost: number };
  vat: number;
  total: number;
  warnings: string[];
};
