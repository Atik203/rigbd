export type BannerPlacement = "home_hero" | "home_promo" | "top_strip";
export type BannerTheme = "board" | "copper" | "silkscreen" | "ink";

export interface AdminBanner {
  id: string;
  key: string | null;
  placement: BannerPlacement;
  badge: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  secondary_cta_label: string | null;
  secondary_cta_href: string | null;
  theme: BannerTheme;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  description?: string | null;
  price: string;
  compare_at_price: string | null;
  deal_ends_at: string | null;
  stock: number;
  image_urls: string[];
  category_name: string;
  category_slug: string;
  seller_shop_name: string | null;
  approval_status: "pending" | "approved" | "rejected";
  created_at?: string;
  updated_at?: string;
}

export type TeamRole = "customer" | "staff" | "manager" | "admin";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: TeamRole;
  is_active: boolean;
  created_at: string;
}

export interface AdminStats {
  users: number;
  team_users: number;
  products: number;
  pending_products: number;
  live_banners: number;
  live_deals: number;
  orders: number;
  paid_orders: number;
  paid_revenue: string | number;
}

export interface FulfilmentItem {
  id: string;
  name_snapshot: string;
  quantity: number;
  price_snapshot: string | number;
  image_snapshot?: string | null;
  product_id?: string | null;
}

export interface AdminFulfilment {
  id: string;
  order_id: string;
  order_number: string;
  buyer_name: string;
  buyer_email: string;
  buyer_phone?: string | null;
  order_payment_status: string;
  order_payment_provider?: string | null;
  order_payment_method?: string | null;
  order_delivery_zone?: string | null;
  order_total: string | number;
  order_created_at: string;
  shipping_address: Record<string, unknown> | null;
  status: string;
  courier: string | null;
  tracking_code: string | null;
  created_at: string;
  items: FulfilmentItem[];
}

export interface AdminOrder {
  id: string;
  order_number: string;
  total: string;
  payment_status: string;
  created_at: string;
  buyer_name: string;
  buyer_email: string;
}

export type BannerStatus = "live" | "scheduled" | "expired" | "paused";
export type OfferStatus = "none" | "live" | "ended";

export function bannerStatus(banner: AdminBanner, now: number = Date.now()): BannerStatus {
  if (!banner.is_active) return "paused";
  if (banner.starts_at && Date.parse(banner.starts_at) > now) return "scheduled";
  if (banner.ends_at && Date.parse(banner.ends_at) <= now) return "expired";
  return "live";
}

export function offerStatus(product: Pick<AdminProduct, "compare_at_price" | "deal_ends_at">, now: number = Date.now()): OfferStatus {
  if (!product.compare_at_price) return "none";
  if (product.deal_ends_at && Date.parse(product.deal_ends_at) <= now) return "ended";
  return "live";
}

export function discountPct(price: string | number, compareAt: string | number | null): number {
  const p = Number(price);
  const c = Number(compareAt);
  if (!Number.isFinite(p) || !Number.isFinite(c) || c <= p) return 0;
  return Math.round(((c - p) / c) * 100);
}

export const PLACEMENT_LABELS: Record<BannerPlacement, string> = {
  home_hero: "Home hero slide",
  home_promo: "Promo banner card",
  top_strip: "Top strip announcement",
};

export const THEME_LABELS: Record<BannerTheme, string> = {
  board: "Board green",
  copper: "Copper",
  silkscreen: "Silkscreen (light)",
  ink: "Ink (dark)",
};
