import Link from "next/link";
import { ArrowRight, CreditCard, MapPin, ShieldCheck, Truck } from "lucide-react";

import { ChipMark } from "@/components/chip-mark";
import { NAV_GROUPS, categoryMeta } from "@/lib/catalog";

const TRUST = [
  { icon: Truck, title: "Delivery across Bangladesh", note: "Inside Dhaka ৳80 · Outside Dhaka ৳130" },
  { icon: CreditCard, title: "Cash on Delivery or Stripe", note: "Pay on arrival or by card online" },
  { icon: ShieldCheck, title: "RigCheck-verified builds", note: "Socket, power and clearance proven" },
  { icon: MapPin, title: "Based in Dhaka", note: "Serving customers nationwide" },
];

const UTILITY_LINKS = [
  { href: "/orders", label: "Track an order" },
  { href: "/cart", label: "Cart" },
  { href: "/build-advisor", label: "Build Advisor" },
  { href: "/catalog?deal=1", label: "Offers" },
];

function FooterLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} prefetch={false} className="text-sm text-chrome-muted transition-colors hover:text-chrome-accent">
      {label}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="on-chrome mt-16 border-t border-chrome-line bg-chrome-deep text-chrome-fg">
      {/* Trust strip */}
      <div className="border-b border-chrome-line">
        <ul className="container-page grid gap-4 py-7 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map((item) => (
            <li key={item.title} className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-chrome-line bg-white/[0.05] text-chrome-accent">
                <item.icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-chrome-fg">{item.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-chrome-muted">{item.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.35fr_repeat(4,minmax(0,1fr))]">
        <div className="max-w-sm">
          <Link href="/" className="inline-flex items-center gap-2.5 text-chrome-fg" aria-label="RigBd home">
            <ChipMark className="h-10 w-10 shrink-0" />
            <span className="leading-none">
              <span className="block font-display text-2xl leading-none tracking-tight">RigBd</span>
              <span lang="bn" className="mt-1 block text-[11px] leading-none text-chrome-muted">
                টেক শপ ও পিসি বিল্ডার
              </span>
            </span>
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-chrome-muted">
            Computer components, laptops, monitors and gaming gear stocked and shipped by RigBd across Bangladesh —
            with RigCheck proving every build before you buy.
          </p>
          <div className="mt-5 rounded-[var(--radius-card)] border border-chrome-line bg-white/[0.04] p-4">
            <p className="font-display text-lg leading-tight">Can&apos;t pick a part? Start with your budget.</p>
            <Link
              href="/build-advisor"
              prefetch={false}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] bg-chrome-accent px-3 text-xs font-bold text-[#1b1202] hover:brightness-105"
            >
              Plan my build
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {NAV_GROUPS.map((group) => (
          <nav key={group.id} aria-label={group.label}>
            <h2 className="font-display text-base leading-none text-chrome-fg">{group.label}</h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              {group.slugs.map((slug) => {
                const meta = categoryMeta(slug);
                return (
                  <li key={slug}>
                    <FooterLink href={`/catalog?category=${slug}`} label={meta.label} />
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-chrome-line">
        <div className="container-page flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
          <nav aria-label="Account and orders">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {UTILITY_LINKS.map((link) => (
                <li key={link.href}>
                  <FooterLink href={link.href} label={link.label} />
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-col gap-1 text-xs text-chrome-muted sm:flex-row sm:items-center sm:gap-4">
            <p>© {new Date().getFullYear()} RigBd. All rights reserved.</p>
            <span aria-hidden="true" className="hidden h-3 w-px bg-chrome-line sm:block" />
            <p>Prices in BDT (৳) · Cash on Delivery or card via Stripe</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
