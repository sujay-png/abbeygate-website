export type ProductStatus = "publish" | "draft" | "trash";

export interface Product {
  id: number;
  name: string;
  sku: string;
  /** RRP. Quantity-break prices are separate and only change through the import. */
  price: number;
  /** null when WooCommerce is not tracking stock for this product. */
  stockQty: number | null;
  lowStockAt: number;
  categoryIds: number[];
  attributes: Record<string, string[]>;
  status: ProductStatus;
  description: string;
  /** True when the short description has formatting that a plain text box would lose. */
  descriptionLocked: boolean;
  image: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  parentId: number;
  count: number;
}

export interface AttributeGroup {
  id: number;
  name: string;
  terms: string[];
}

export interface OrderStatusOption {
  slug: string;
  name: string;
}

export interface Order {
  id: string;
  wpId: number;
  customer: string;
  email: string;
  date: string;
  items: number;
  total: number;
  status: string;
  trackingId: string;
  carrier: string;
  trackingNumber: string;
  trackingLink: string;
  shippedDate: string;
}

export interface Coupon {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  minSpend: number;
  /** 0 means unlimited. */
  usageLimit: number;
  usedCount: number;
  expiry: string;
  state: "active" | "ended" | "used-up";
}

export interface WpPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  contentLocked: boolean;
  status: "publish" | "draft";
  date: string;
  image: string;
}

export interface AdminState {
  products: Product[];
  categories: Category[];
  attributes: AttributeGroup[];
  orders: Order[];
  orderStatuses: OrderStatusOption[];
  coupons: Coupon[];
  posts: WpPost[];
  /** False when photo upload and post editing are not available on this server. */
  canEditMedia: boolean;
}

export type AdminView = "overview" | "inventory" | "orders" | "coupons" | "catalog" | "posts";
