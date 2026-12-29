export type ProductStatus = "publish" | "draft" | "trash";

export interface Product {
  id: number;
  name: string;
  sku: string;
  price: number;
  /** null when WooCommerce is not tracking stock for this product. */
  stockQty: number | null;
  lowStockAt: number;
  category: string;
  brand: string;
  tags: string[];
  attributes: Record<string, string[]>;
  status: ProductStatus;
  description: string;
  image: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent: string;
  image: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  image: string;
}

export interface AttributeGroup {
  id: string;
  name: string;
  slug: string;
  terms: string[];
}

export interface TagItem {
  id: string;
  name: string;
  slug: string;
}

export type OrderStatus = string;

export interface OrderStatusOption {
  slug: string;
  name: string;
  total?: number;
}

export interface Order {
  id: string;
  wpId?: number;
  customer: string;
  email: string;
  date: string;
  items: number;
  total: number;
  status: OrderStatus;
  carrier: string;
  trackingNumber: string;
  shippedDate: string;
}

export type CouponType = "percent" | "fixed";
export type CouponAssignType = "all" | "category" | "customer";

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minSpend: number;
  assignType: CouponAssignType;
  assignTarget: string;
  usageLimit: number;
  usedCount: number;
  expiry: string;
  active: boolean;
}

export type EnquiryStatus = "new" | "in-progress" | "replied";

export interface Enquiry {
  id: string;
  name: string;
  company: string;
  email: string;
  topic: string;
  qty: number | null;
  status: EnquiryStatus;
  date: string;
  notes: string;
}

export type TicketPriority = "High" | "Normal" | "Low";
export type TicketStatus = "open" | "resolved";

export interface SupportTicket {
  id: string;
  subject: string;
  customer: string;
  priority: TicketPriority;
  status: TicketStatus;
  date: string;
  note: string;
}

export interface WpPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  status: "publish" | "draft" | "trash";
  date: string;
  author: string;
  featuredImage: string;
  categoryIds: number[];
  tagIds: number[];
}

export interface WpPostTerm {
  id: number;
  name: string;
  slug: string;
  description: string;
  count: number;
}

export interface AdminState {
  products: Product[];
  categories: Category[];
  brands: Brand[];
  attributes: AttributeGroup[];
  tags: TagItem[];
  orders: Order[];
  coupons: Coupon[];
  enquiries: Enquiry[];
  tickets: SupportTicket[];
  posts: WpPost[];
  postCategories: WpPostTerm[];
  postTags: WpPostTerm[];
}

export type AdminView =
  | "overview"
  | "inventory"
  | "catalog"
  | "orders"
  | "posts"
  | "coupons"
  | "enquiries"
  | "tickets";

export type InventoryTab = "list" | "form" | "organise";
export type OrganiseTab = "categories" | "brands" | "attributes" | "tags";
