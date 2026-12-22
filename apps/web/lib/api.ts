import type { ApiResult } from "@rigbd/shared";

const SERVER_API_BASE = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

async function parseResult<T>(res: Response): Promise<T> {
  const body = (await res.json()) as ApiResult<T>;
  if (!body.ok) throw new Error(body.error.message);
  return body.data;
}

/** Server-side fetch (absolute API URL, no-store so demo data stays fresh). */
export async function apiServer<T>(path: string): Promise<T> {
  const res = await fetch(`${SERVER_API_BASE}${path}`, { cache: "no-store" });
  return parseResult<T>(res);
}

/** Browser fetch via the Next rewrite proxy (same-origin, cookies included). */
export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  return parseResult<T>(res);
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar_url?: string | null;
}

/** Public session probe: never throws a 401 in the console. */
export async function getSession(): Promise<SessionUser | null> {
  try {
    const data = await apiClient<{ user: SessionUser | null }>("/api/v1/auth/session");
    return data.user;
  } catch {
    return null;
  }
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  price: string;
  stock: number;
  image_urls: string[];
  rating_avg: string;
  rating_count: number;
  category_name: string;
  category_slug: string;
  seller_shop_name: string | null;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  compare_at_price: string | null;
  specs: Record<string, unknown>;
  seller_slug: string | null;
  seller_location: string | null;
}

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name: string;
}

export interface ProductsResult {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BrandCount {
  brand: string;
  products_count: number;
}

export interface CartItemView {
  cart_item_id: string;
  quantity: number;
  product_id: string;
  name: string;
  slug: string;
  price: string;
  stock: number;
  image_urls: string[];
  brand: string | null;
  seller_id: string;
  category_slug: string;
  seller_shop_name: string | null;
}

export interface CartResult {
  items: CartItemView[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  sellersCount: number;
}

export interface AddressView {
  id: string;
  label: string | null;
  full_name: string;
  phone: string;
  street: string;
  city: string;
  district: string | null;
  postal_code: string | null;
  is_default: boolean;
}

export interface OrderItemView {
  id: string;
  product_id: string | null;
  name_snapshot: string;
  image_snapshot: string | null;
  price_snapshot: string;
  quantity: number;
}

export interface SubOrderView {
  id: string;
  order_id: string;
  seller_id: string;
  seller_shop_name?: string | null;
  status: string;
  tracking_code: string | null;
  courier: string | null;
  created_at: string;
  items: OrderItemView[];
}

export interface OrderView {
  id: string;
  order_number: string;
  user_id: string;
  shipping_address: Record<string, unknown>;
  subtotal: string;
  delivery_fee: string;
  total: string;
  payment_provider: string | null;
  payment_ref: string | null;
  payment_status: string;
  paid_at: string | null;
  created_at: string;
  sub_orders: SubOrderView[];
}

export interface PaymentResult {
  provider: "stripe" | "mock";
  paymentIntentId: string;
  clientSecret: string | null;
  publishableKey: string;
}

export interface CheckoutResult {
  order: OrderView;
  payment: PaymentResult;
}

export interface SellerOrderView extends SubOrderView {
  order_number: string;
  buyer_email: string;
  order_payment_status: string;
  order_total: string;
}

export interface BuildItemView {
  id: string;
  category_slug: string;
  category_name: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  brand: string | null;
  image_urls: string[];
  price_snapshot: string;
  reason: string | null;
}

export interface BuildView {
  id: string;
  public_slug: string | null;
  title: string | null;
  prompt_text: string | null;
  intent: Record<string, unknown> | null;
  rationale: string | null;
  warnings: string[];
  total_price: string;
  is_public: boolean;
  created_at: string;
  items: BuildItemView[];
}

export interface SwapOption {
  product: {
    id: string;
    name: string;
    slug?: string;
    brand: string | null;
    price: number;
    stock: number;
    imageUrl: string | null;
  };
  priceDelta: number;
}

export function statusBadgeClass(status: string): string {
  const base =
    "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ";
  if (status === "delivered" || status === "paid") return base + "border-success/50 bg-success/10 text-success";
  if (status === "cancelled" || status === "failed") return base + "border-destructive/50 bg-destructive/10 text-destructive";
  if (status === "unpaid") return base + "border-warning/50 bg-warning/10 text-warning";
  return base + "border-primary/40 bg-primary/10 text-primary";
}
