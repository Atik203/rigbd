"use client";

import { useState } from "react";
import { ChevronDown, Copy, Printer } from "lucide-react";

import type { SpecGroup } from "@/lib/pdp/specs";
import { cn } from "@/lib/utils";

/** Full on-page specification sheet: grouped rows, collapsible sections, copy + print. */
export function SpecSheet({
  productName,
  groups,
  hasSpecs,
}: {
  productName: string;
  groups: SpecGroup[];
  hasSpecs: boolean;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const collapsible = groups.length > 3;
  const specCount = groups.reduce((n, g) => n + (g.id === "glance" ? 0 : g.rows.length), 0);

  function isOpen(group: SpecGroup, index: number): boolean {
    if (showAll) return true;
    return expanded[group.id] ?? (!collapsible || index < 2);
  }

  async function copySpecs() {
    const text = [
      productName,
      ...groups.map((g) => `\n${g.label}\n${g.rows.map((r) => `${r.label}: ${r.value}`).join("\n")}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable — user can still select and copy the table
    }
  }

  function printSheet() {
    setShowAll(true);
    setTimeout(() => window.print(), 60);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <div className="sticky" style={{ top: "calc(var(--site-header-h) + 64px)" }}>
          <p className="text-xs font-semibold text-muted-foreground">On this sheet</p>
          <ul className="mt-2 flex flex-col border-l border-border">
            {groups.map((g) => (
              <li key={g.id}>
                <a
                  href={`#${g.id}`}
                  className="block border-l-2 border-transparent py-1.5 pl-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                >
                  {g.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {hasSpecs ? `${specCount} listed specification${specCount === 1 ? "" : "s"}` : "No structured specifications listed yet"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copySpecs}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-1 px-3 text-xs font-semibold text-foreground hover:bg-accent"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? "Copied" : "Copy specs"}
            </button>
            <button
              type="button"
              onClick={printSheet}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-1 px-3 text-xs font-semibold text-foreground hover:bg-accent"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Print
            </button>
          </div>
        </div>
        <p aria-live="polite" className="sr-only">
          {copied ? "Specifications copied to clipboard." : ""}
        </p>

        {!hasSpecs ? (
          <p className="mt-3 rounded-[var(--radius-card)] border border-dashed border-border-strong bg-surface-1/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            Detailed specifications for this item aren&apos;t listed yet. The verified facts below come from the catalog
            record — check the buying guide above for what to compare in this category.
          </p>
        ) : null}

        <div className="mt-4 overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface-1">
          {groups.map((group, index) => {
            const canCollapse = collapsible && index > 0;
            const open = isOpen(group, index);
            return (
              <section
                key={group.id}
                id={group.id}
                className="scroll-mt-[calc(var(--site-header-h)+72px)] border-b border-border last:border-b-0"
              >
                {canCollapse ? (
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={`${group.id}-rows`}
                      onClick={() => setExpanded((prev) => ({ ...prev, [group.id]: !open }))}
                      className="flex w-full items-center justify-between gap-3 bg-surface-2/60 px-4 py-3 text-left text-sm font-semibold hover:bg-surface-2 sm:px-5"
                    >
                      <span>{group.label}</span>
                      <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                        {group.rows.length} spec{group.rows.length === 1 ? "" : "s"}
                        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                      </span>
                    </button>
                  </h3>
                ) : (
                  <div className="flex items-center justify-between gap-3 bg-surface-2/60 px-4 py-3 sm:px-5">
                    <h3 className="text-sm font-semibold">{group.label}</h3>
                    <span className="text-xs text-muted-foreground">
                      {group.rows.length} spec{group.rows.length === 1 ? "" : "s"}
                    </span>
                  </div>
                )}
                {open ? (
                  <dl id={`${group.id}-rows`} className="divide-y divide-border">
                    {group.rows.map((row) => (
                      <div
                        key={row.key}
                        className="grid grid-cols-1 gap-0.5 px-4 py-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:gap-6 sm:px-5"
                      >
                        <dt className="text-sm text-muted-foreground">{row.label}</dt>
                        <dd className="break-words text-sm font-medium text-foreground">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            );
          })}
        </div>

        {collapsible ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => {
                setExpanded({});
                setShowAll((v) => !v);
              }}
              className="text-sm font-semibold text-primary-ink underline underline-offset-4"
            >
              {showAll ? "Collapse secondary groups" : "Show all specifications"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
