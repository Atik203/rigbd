import { cookies } from "next/headers";

import { apiServer, apiServerCached, withCookie, type Banner, type CartResult, type Category, type SessionUser } from "@/lib/api";

export interface HeaderData {
  categories: Category[];
  user: SessionUser | null;
  cartCount: number;
  topStrip: Banner | null;
}

/** Server-side load for the storefront header. Never throws: header still renders if the API is down. */
export async function getHeaderData(): Promise<HeaderData> {
  const cookieStore = await cookies();
  const cookie = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const [catsResult, sessionResult, stripResult] = await Promise.all([
    // Public chrome data is cached in Next's Data Cache (shared with page-level calls).
    apiServerCached<{ categories: Category[] }>("/api/v1/categories", { revalidate: 300 }).catch(() => ({ categories: [] as Category[] })),
    cookie
      ? apiServer<{ user: SessionUser | null }>("/api/v1/auth/session", withCookie(cookie)).catch(() => ({ user: null }))
      : Promise.resolve({ user: null }),
    apiServerCached<{ banners: Banner[] }>("/api/v1/banners?placement=top_strip", { revalidate: 60 }).catch(() => ({ banners: [] as Banner[] })),
  ]);

  let cartCount = 0;
  if (sessionResult.user && cookie) {
    try {
      const data = await apiServer<{ cart: CartResult }>("/api/v1/cart", withCookie(cookie));
      cartCount = (data.cart?.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    } catch {
      cartCount = 0;
    }
  }

  return {
    categories: catsResult.categories ?? [],
    user: sessionResult.user,
    cartCount,
    topStrip: stripResult.banners?.[0] ?? null,
  };
}
