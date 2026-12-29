import type { ApiResult } from "@rigbd/shared";

const SERVER_API_BASE = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

async function parseResult<T>(res: Response): Promise<T> {
  const body = (await res.json()) as ApiResult<T>;
  if (!body.ok) throw new Error(body.error.message);
  return body.data;
}

/**
 * Server-side fetch for user-specific data (session, cart, orders, private builds).
 * Always no-store — never use it for public catalog/merch content.
 */
export async function apiServer<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVER_API_BASE}${path}`, { cache: "no-store", ...init });
  return parseResult<T>(res);
}

export interface CachedFetchOptions {
  /** Seconds the response stays fresh in Next's Data Cache. */
  revalidate?: number;
  /** Optional cache tags for on-demand revalidation (`revalidateTag`). */
  tags?: string[];
}

/**
 * Cached server-side fetch for public content (home, catalog, product pages, header chrome).
 * Collapses repeated SSR renders into one API invocation per URL per revalidate window,
 * so bot/crawler fan-out no longer multiplies serverless invocations.
 */
export async function apiServerCached<T>(path: string, options?: CachedFetchOptions): Promise<T> {
  const res = await fetch(`${SERVER_API_BASE}${path}`, {
    next: {
      revalidate: options?.revalidate ?? 60,
      ...(options?.tags ? { tags: options.tags } : {}),
    },
  });
  return parseResult<T>(res);
}

/** Build request init that forwards cookies to the API from a server component. */
export function withCookie(cookie: string): RequestInit {
  return { headers: { cookie } };
}

/** Browser fetch via the Next rewrite proxy (same-origin, cookies included). */
export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const { headers, ...rest } = init ?? {};
  const res = await fetch(path, {
    credentials: "include",
    ...rest,
    headers: { "Content-Type": "application/json", ...(headers as Record<string, string> | undefined) },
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
  icon?: string | null;
  spec_schema?: Record<string, unknown>;
  sort_order?: number;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  price: string;
  /** Regular (pre-discount) price; only present while a deal is live. */
  compare_at_price?: string | null;
  deal_ends_at?: string | null;
  stock: number;
  image_urls: string[];
  rating_avg: string;
  rating_count: number;
  category_name: string;
  category_slug: string;
  seller_shop_name: string | null;
  specs?: Record<string, unknown>;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  compare_at_price: string | null;
  deal_ends_at: string | null;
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

export interface ReviewSummary {
  total: number;
  distribution: Record<string, number>;
}

export interface ProductDetailResult {
  product: ProductDetail;
  reviews: Review[];
  review_summary: ReviewSummary;
}

export interface Banner {
  id: string;
  key?: string | null;
  placement: "home_hero" | "home_promo" | "top_strip";
  badge: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  secondary_cta_label: string | null;
  secondary_cta_href: string | null;
  theme: "board" | "copper" | "silkscreen" | "ink";
  sort_order: number;
  is_active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface HomeMerchandising {
  banners: Banner[];
  deals: ProductListItem[];
  counts: { products: number; categories: number };
}

export interface SearchSuggestions {
  products: Array<
    Pick<ProductListItem, "id" | "name" | "slug" | "brand" | "price" | "stock" | "image_urls" | "category_name" | "category_slug"> & {
      compare_at_price: string | null;
    }
  >;
  categories: Array<{ id: string; name: string; slug: string }>;
  brands: Array<{ brand: string; products_count: number }>;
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
  deliveryZones?: { insideDhaka: number; outsideDhaka: number };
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
  updated_at?: string | null;
  items: OrderItemView[];
}

export interface OrderEventView {
  id: string;
  type: string;
  message: string;
  visibility?: "customer" | "internal";
  actor_role?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export type ReturnStatus = "requested" | "approved" | "rejected" | "received" | "refunded" | "cancelled";

export interface ReturnRequestView {
  id: string;
  order_id: string;
  order_item_id: string;
  quantity: number;
  reason: string;
  status: ReturnStatus;
  staff_note: string | null;
  refund_amount: string | null;
  item_name?: string | null;
  item_price?: string | null;
  created_at: string;
  updated_at?: string | null;
  resolved_at?: string | null;
}

export interface RefundView {
  id: string;
  order_id: string;
  order_item_id: string | null;
  return_request_id?: string | null;
  amount: string;
  reason: string | null;
  provider: string;
  created_at: string;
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
  payment_method?: "online" | "cod";
  delivery_zone?: "inside_dhaka" | "outside_dhaka";
  paid_at: string | null;
  created_at: string;
  sub_orders: SubOrderView[];
  events?: OrderEventView[];
  returns?: ReturnRequestView[];
  refunds?: RefundView[];
  refund_total?: number;
  refundable_remaining?: number;
}

export interface PaymentResult {
  provider: "stripe" | "mock";
  paymentIntentId: string;
  clientSecret: string | null;
  publishableKey: string;
}

export interface CheckoutResult {
  order: OrderView;
  payment: PaymentResult | null;
  /** True when an Idempotency-Key replay returned the previously created order. */
  replayed?: boolean;
}

export interface SellerOrderView extends SubOrderView {
  order_number: string;
  buyer_email: string;
  order_payment_status: string;
  order_total: string;
}

import type { BuildCheckView } from "@/lib/builder";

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
  specs?: Record<string, unknown>;
  stock?: number;
}

export type BuildSource = "ai" | "guided" | "manual";

export interface BuildView {
  id: string;
  user_id?: string;
  public_slug: string | null;
  title: string | null;
  prompt_text: string | null;
  intent: Record<string, unknown> | null;
  rationale: string | null;
  warnings: string[];
  total_price: string;
  is_public: boolean;
  created_at: string;
  updated_at?: string;
  source?: BuildSource;
  model?: string | null;
  prompt_version?: string | null;
  items: BuildItemView[];
  check?: BuildCheckView;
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
    reason?: string;
  };
  priceDelta: number;
  totalAfter?: number;
  overBudget?: boolean;
  overBudgetBy?: number;
  why?: string;
}

export function statusBadgeClass(status: string): string {
  const base = "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-xs font-semibold capitalize ";
  if (status === "delivered" || status === "paid") return base + "border-success/50 bg-success/10 text-success";
  if (status === "cancelled" || status === "failed") return base + "border-destructive/50 bg-destructive/10 text-destructive";
  if (status === "unpaid") return base + "border-warning/50 bg-warning/10 text-warning";
  return base + "border-primary/40 bg-primary/10 text-primary";
}
