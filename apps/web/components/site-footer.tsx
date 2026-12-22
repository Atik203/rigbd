import Link from "next/link";
import { CreditCard, MapPin, Truck } from "lucide-react";

import { ChipMark } from "@/components/chip-mark";

const SHOP_LINKS = [
  { href: "/catalog?category=processor", label: "Processors" },
  { href: "/catalog?category=graphics-card", label: "Graphics cards" },
  { href: "/catalog?category=motherboard", label: "Motherboards" },
  { href: "/catalog?category=ram", label: "Memory" },
  { href: "/catalog?category=storage", label: "Storage" },
  { href: "/catalog", label: "All departments" },
];

const BUILD_LINKS = [
  { href: "/build-advisor", label: "Build Advisor" },
  { href: "/catalog?category=laptop", label: "Laptops" },
  { href: "/catalog?category=monitor", label: "Monitors" },
  { href: "/catalog?category=keyboard", label: "Keyboards" },
  { href: "/catalog?category=headset", label: "Headsets" },
];

const ACCOUNT_LINKS = [
  { href: "/cart", label: "Cart" },
  { href: "/orders", label: "Orders" },
  { href: "/login", label: "Log in" },
  { href: "/register", label: "Create account" },
  { href: "/seller/apply", label: "Sell on RigBd" },
];

const SERVICES = [
  { icon: Truck, title: "Delivery across Bangladesh", note: "Free delivery on orders over ৳50,000" },
  { icon: CreditCard, title: "Secure card payments", note: "Payments processed by Stripe" },
  { icon: MapPin, title: "Based in Dhaka", note: "Serving customers nationwide" },
];

function FooterColumn({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <div>
      <h2 className="font-display text-lg text-foreground">{title}</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-primary">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-card">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_0.7fr_0.7fr_0.7fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5 text-foreground" aria-label="RigBd home">
              <ChipMark className="h-9 w-9 shrink-0" />
              <span className="leading-none">
                <span className="block font-display text-2xl leading-none tracking-tight">RigBd</span>
                <span className="mt-1 block text-[11px] text-muted-foreground" lang="bn">
                  টেক শপ ও পিসি বিল্ডার
                </span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Computer components, laptops, monitors and gaming gear from independent shops —
              with a Build Advisor that checks every part against the live catalog before you
              buy.
            </p>
          </div>
          <FooterColumn title="Shop" links={SHOP_LINKS} />
          <FooterColumn title="Build" links={BUILD_LINKS} />
          <FooterColumn title="Account" links={ACCOUNT_LINKS} />
        </div>

        <div className="mt-10 grid gap-4 border-t border-border pt-8 sm:grid-cols-3">
          {SERVICES.map((s) => (
            <div key={s.title} className="flex items-start gap-3">
              <s.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-semibold">{s.title}</p>
                <p className="text-xs text-muted-foreground">{s.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} RigBd. All rights reserved.</p>
          <p>Prices in Bangladeshi Taka (৳)</p>
        </div>
      </div>
    </footer>
  );
}
