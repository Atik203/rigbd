import { HeaderShell } from "@/components/header/header-shell";
import { getHeaderData } from "@/lib/server/header-data";

/** Storefront header (server entry): loads session, cart count, categories and the live top strip. */
export async function SiteHeader() {
  const { categories, user, cartCount, topStrip } = await getHeaderData();
  return (
    <HeaderShell
      user={user}
      apiCategories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
      cartCount={cartCount}
      topStrip={topStrip}
    />
  );
}
