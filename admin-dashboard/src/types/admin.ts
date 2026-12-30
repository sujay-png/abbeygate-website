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
  /** The main photo, or "". */
  image: string;
  /** Every photo in the order the website shows them. */
  photos: Array<{ id: number; src: string }>;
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
  /** Null when the website cannot store it yet. */
  seo: { title: string; description: string } | null;
}

export interface Enquiry {
  id: number;
  type: "Quote request" | "Contact form";
  name: string;
  company: string;
  email: string;
  date: string;
  done: boolean;
  message: string;
  details: Array<{ label: string; value: string }>;
  replies: Array<{ message: string; date: string }>;
}

export interface Ticket {
  id: number;
  number: string;
  subject: string;
  customer: string;
  email: string;
  category: string;
  orderId: string;
  date: string;
  state: "to-reply" | "waiting" | "resolved";
}

export interface TicketMessage {
  id: string;
  fromStaff: boolean;
  author: string;
  message: string;
  date: string;
}

export interface Inbox {
  enquiries: Enquiry[];
  tickets: Ticket[];
}

export interface AdminState {
  products: Product[];
  categories: Category[];
  attributes: AttributeGroup[];
  orders: Order[];
  orderStatuses: OrderStatusOption[];
  coupons: Coupon[];
  posts: WpPost[];
  /** Null until the staff inbox is switched on in WordPress. */
  inbox: Inbox | null;
  /** False when photo upload and post editing are not available on this server. */
  canEditMedia: boolean;
}

export type AdminView = "overview" | "inventory" | "orders" | "enquiries" | "tickets" | "coupons" | "catalog" | "posts";
