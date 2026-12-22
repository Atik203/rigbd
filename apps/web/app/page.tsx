import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { BoardTraces } from "@/components/board-traces";
import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { apiServer, type Category, type ProductsResult } from "@/lib/api";

const BOM = [
  { ref: "U1", part: "Intel Core i7-14700", note: "20 cores, LGA1700", price: "৳37,500" },
  { ref: "J1", part: "ASUS PRO B760M-C-CSM", note: "mATX, DDR5", price: "৳16,900" },
  { ref: "U2", part: "MSI GeForce RTX 3060 Ventus 2X", note: "12GB GDDR6", price: "৳57,499" },
  { ref: "U3", part: "Redragon RR-760W-PRO", note: "16GB DDR5 6000", price: "৳8,300" },
  { ref: "U4", part: "ADATA Legend 710", note: "1TB NVMe", price: "৳10,000" },
  { ref: "PS1", part: "1STPLAYER NGDP 750W", note: "80+ Gold, modular", price: "৳10,297" },
  { ref: "HS1", part: "Arctic Freezer 36 ARGB", note: "air cooler", price: "৳4,050" },
  { ref: "X1", part: "Gamdias Talos E2 Elite", note: "ATX mid tower", price: "৳4,899" },
];

const STEPS = [
  {
    title: "Describe it",
    body: "Type what you need in English or Bangla. The model extracts budget, use case and preferences into a form you can edit.",
  },
  {
    title: "Confirm it",
    body: "Correct anything the AI got wrong. Nothing is guessed — missing fields are flagged for you to fill.",
  },
  {
    title: "RigCheck proves it",
    body: "A deterministic builder picks in-stock parts and proves socket, power, clearance and budget before you add the build to your cart.",
  },
];

export default async function HomePage() {
  let categories: Category[] = [];
  let featured: ProductsResult["items"] = [];
  try {
    const [cats, prods] = await Promise.all([
      apiServer<{ categories: Category[] }>("/api/v1/categories"),
      apiServer<ProductsResult>("/api/v1/products?page=1&pageSize=8&sort=rating"),
    ]);
    categories = cats.categories;
    featured = prods.items;
  } catch {
    // API offline — render the static shell.
  }

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <BoardTraces className="pointer-events-none absolute -right-20 top-1/2 hidden h-[135%] w-[62%] -translate-y-1/2 text-trace lg:block" />
        <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:pb-20 lg:pt-20">
          <div className="board-in">
            <h1 className="font-display text-[2.75rem] leading-[1.03] tracking-tight sm:text-6xl">
              A custom PC that fits, proven before you buy.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Components, laptops, monitors and gear from independent shops in Bangladesh.
              Describe your budget and how you will use the machine — RigCheck checks every
              socket, watt and millimetre before a part reaches your cart.
            </p>
            <p lang="bn" className="mt-3 text-base text-foreground">
              বাংলায় লিখুন, বাজেট দিন — বাকিটা আমরা মিলিয়ে দেব।
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/build-advisor" className={buttonVariants({ size: "lg" })}>
                Open Build Advisor
              </Link>
              <Link href="/catalog" className={buttonVariants({ size: "lg", variant: "outline" })}>
                Browse all parts
              </Link>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              1,655 parts in the catalog · 20 departments · 12 RigCheck checks per build
            </p>
          </div>

          {/* Bill of materials — a real sample build from the verified run */}
          <div className="board-in relative" style={{ ["--d" as string]: 1 }}>
            <div className="rounded-[var(--radius)] border border-border bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div>
                  <h2 className="font-display text-xl leading-none">Sample build — gaming, 1440p</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Assembled and verified against the live catalog</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                  <ShieldCheck aria-hidden="true" className="size-3.5" /> RigCheck passed
                </span>
              </div>
              <table className="w-full text-sm">
                <caption className="sr-only">Bill of materials for a sample ৳150,000 gaming build</caption>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">Ref</th>
                    <th scope="col">Part</th>
                    <th scope="col">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {BOM.map((row) => (
                    <tr key={row.ref} className="border-b border-border/70 last:border-0">
                      <td className="w-12 py-2 pl-5 pr-1 align-top">
                        <span className="tag text-primary">{row.ref}</span>
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-medium leading-snug">{row.part}</span>
                        <span className="block text-xs text-muted-foreground">{row.note}</span>
                      </td>
                      <td className="tabular whitespace-nowrap py-2 pr-5 text-right font-mono font-semibold">{row.price}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-baseline justify-between gap-3 border-t border-border px-5 py-3.5">
                <span className="text-sm text-muted-foreground">Total against a ৳1,50,000 budget</span>
                <span className="tabular font-mono text-xl font-bold">৳1,49,445</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Departments */}
      {categories.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-3xl tracking-tight sm:text-4xl">Shop by department</h2>
            <Link href="/catalog" className="hidden shrink-0 text-sm underline underline-offset-4 hover:text-primary sm:inline">
              See all products
            </Link>
          </div>
          <div className="trace-rule mt-5" aria-hidden="true" />
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/catalog?category=${c.slug}`}
                  className="group flex h-full min-h-[68px] items-center gap-3 rounded-[var(--radius)] border border-border bg-card px-4 py-3 transition-colors hover:border-primary"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-primary transition-colors group-hover:bg-primary"
                  />
                  <span className="text-[0.95rem] font-medium leading-snug">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Featured */}
      {featured.length > 0 ? (
        <section className="border-y border-border bg-card/50">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-3xl tracking-tight sm:text-4xl">Top-rated right now</h2>
              <Link href="/catalog?sort=rating" className="hidden shrink-0 text-sm underline underline-offset-4 hover:text-primary sm:inline">
                See top rated
              </Link>
            </div>
            <div className="trace-rule mt-5" aria-hidden="true" />
            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      ) : (
        <p className="mx-auto max-w-6xl px-4 py-12 text-sm text-muted-foreground sm:px-6">
          The catalog could not be loaded — start the API with <code>pnpm dev:api</code> and seed it
          with <code>pnpm seed</code>.
        </p>
      )}

      {/* How the Build Advisor works */}
      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="font-display text-3xl tracking-tight sm:text-4xl">One AI step, then arithmetic</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The model only turns your words into a budget and a use case. Choosing parts, pricing
          and compatibility are plain code, so every answer can be checked.
        </p>
        <div className="trace-rule mt-5" aria-hidden="true" />
        <ol className="mt-7 grid gap-7 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative pl-11">
              <span
                aria-hidden="true"
                className="absolute left-0 top-0 grid h-7 w-7 place-items-center rounded-full border-2 border-primary bg-background font-mono text-sm font-bold text-primary"
              >
                {i + 1}
              </span>
              <h3 className="font-display text-xl leading-tight">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8">
          <Link href="/build-advisor" className={buttonVariants({ size: "lg" })}>
            Build my PC
          </Link>
        </div>
      </section>
    </main>
  );
}
