import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { apiServer, type Category, type ProductsResult } from "@/lib/api";

const SHEET_ROWS = [
  { label: "CPU", pick: "Ryzen 7 · 8C/16T", note: "AM5" },
  { label: "BOARD", pick: "B650M · DDR5 · Wi-Fi", note: "mATX" },
  { label: "GPU", pick: "RTX 5060 · 8GB GDDR7", note: "228 mm" },
  { label: "RAM", pick: "32GB DDR5 · 6000 MHz", note: "2×16" },
  { label: "STORAGE", pick: "1TB NVMe Gen4", note: "M.2" },
  { label: "PSU", pick: "650W 80+ Bronze", note: "ATX" },
];

const STEPS = [
  {
    n: "01",
    title: "Describe it",
    body: "Type what you need in English, Bangla or Banglish — “৪৫ হাজার টাকার মধ্যে অফিসের জন্য PC”.",
  },
  {
    n: "02",
    title: "Confirm it",
    body: "AI extracts budget and use-case into a form you can edit. Nothing is guessed; missing fields are flagged.",
  },
  {
    n: "03",
    title: "RigCheck proves it",
    body: "A deterministic engine picks in-stock parts, then proves socket, power and clearance fit before you add to cart.",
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
      <section className="relative overflow-hidden border-b border-foreground/20 bg-dotgrid">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
          <div className="rise">
            <p className="label-mono text-primary">[ RigCheck-verified builds ]</p>
            <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
              BUILT TO SPEC.
              <br />
              <span className="text-primary">CHECKED</span> BY CODE.
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              A tech shop for components, laptops, monitors, gaming gear and gadgets — plus
              a Build Advisor that turns your budget into a compatible PC using only real,
              in-stock parts.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/build-advisor" className={buttonVariants({ size: "lg" }) + " hard-shadow"}>
                Try Build Advisor <ArrowRight aria-hidden="true" />
              </Link>
              <Link href="/catalog" className={buttonVariants({ size: "lg", variant: "outline" })}>
                Browse catalog
              </Link>
            </div>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Demo store · prices illustrative · 1,660 parts · 20 departments
            </p>
          </div>

          {/* Build sheet */}
          <div className="rise relative" style={{ ["--d" as string]: 2 }}>
            <div className="rotate-1 rounded-[var(--radius)] border border-foreground bg-card p-4 hard-shadow sm:p-5">
              <div className="flex items-center justify-between border-b border-dashed border-foreground/40 pb-2">
                <span className="label-mono">Build sheet / RB-0042</span>
                <span className="label-mono text-primary">RigCheck ✓</span>
              </div>
              <ul className="mt-3 flex flex-col gap-2">
                {SHEET_ROWS.map((r) => (
                  <li key={r.label} className="flex items-baseline gap-2 font-mono text-xs">
                    <span className="w-14 shrink-0 text-muted-foreground">{r.label}</span>
                    <span className="font-sans text-sm font-medium">{r.pick}</span>
                    <span className="mx-1 flex-1 border-b border-dotted border-foreground/35" aria-hidden="true" />
                    <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">{r.note}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-end justify-between border-t border-foreground/30 pt-3">
                <div>
                  <p className="label-mono text-muted-foreground">Total / budget</p>
                  <p className="tabular font-mono text-xl font-bold">৳148,550</p>
                </div>
                <div className="-rotate-2 rounded-[var(--radius)] border-2 border-success px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-success">
                  Passed · 12 rules
                </div>
              </div>
            </div>
            <div aria-hidden="true" className="absolute -bottom-4 -left-3 hidden h-20 w-20 rounded-full border border-dashed border-foreground/40 sm:block" />
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-b border-foreground/20 bg-foreground text-background">
        <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 divide-x divide-background/20 px-4 sm:px-6 md:grid-cols-4">
          {[
            ["1,660", "Parts in catalog"],
            ["20", "Departments"],
            ["12", "RigCheck rules"],
            ["1", "AI step, zero guesses"],
          ].map(([v, l], i) => (
            <div key={l} className={`flex items-baseline gap-3 py-4 ${i % 2 === 1 ? "pl-4 md:pl-6" : "md:pl-6"} ${i > 1 ? "border-t border-background/20 md:border-t-0" : ""}`}>
              <dt className="tabular font-mono text-2xl font-bold">{v}</dt>
              <dd className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-70">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Departments */}
      {categories.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="label-mono text-primary">[ 01 ] Departments</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl">SHOP BY CATEGORY</h2>
            </div>
            <Link href="/catalog" className="hidden shrink-0 font-mono text-xs uppercase tracking-wider underline underline-offset-4 hover:text-primary sm:inline">
              All products →
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-foreground/25 bg-foreground/20 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((c, i) => (
              <li key={c.id} className="bg-card">
                <Link
                  href={`/catalog?category=${c.slug}`}
                  className="group flex h-full min-h-[76px] items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-foreground hover:text-background"
                >
                  <span className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[10px] text-primary">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-sm font-semibold sm:text-base">{c.name}</span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Featured */}
      {featured.length > 0 ? (
        <section className="border-t border-foreground/20 bg-card/60">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="label-mono text-primary">[ 02 ] Top-rated</p>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl">TRENDING IN THE SHOP</h2>
              </div>
              <Link href="/catalog?sort=rating" className="hidden shrink-0 font-mono text-xs uppercase tracking-wider underline underline-offset-4 hover:text-primary sm:inline">
                See top rated →
              </Link>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      ) : (
        <p className="mx-auto max-w-6xl px-4 py-12 text-sm text-muted-foreground sm:px-6">
          Catalog is loading from the API — start it with <code>pnpm dev:api</code> and seed with{" "}
          <code>pnpm seed</code>.
        </p>
      )}

      {/* How it works */}
      <section className="border-t border-foreground/20 bg-dotgrid">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <p className="label-mono text-primary">[ 03 ] Build Advisor</p>
          <h2 className="mt-1 font-display text-3xl sm:text-4xl">ONE AI STEP. EVERYTHING ELSE IS ARITHMETIC.</h2>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            The model only translates your words into a budget and use-case. Selecting parts,
            pricing and compatibility are deterministic — so the answer can be checked.
          </p>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-[var(--radius)] border border-foreground/25 bg-card p-5">
                <span className="font-display text-4xl text-primary">{s.n}</span>
                <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/build-advisor" className={buttonVariants({ size: "lg" }) + " hard-shadow"}>
              Build my PC <ArrowRight aria-hidden="true" />
            </Link>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <Check aria-hidden="true" className="size-3.5 text-success" /> Compatibility proven before add-to-cart
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
