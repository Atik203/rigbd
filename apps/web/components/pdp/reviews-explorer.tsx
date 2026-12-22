"use client";

import { useState } from "react";
import { MessageSquare, Star } from "lucide-react";

import { ReviewForm } from "@/components/review-form";
import { Button } from "@/components/ui/button";
import { RatingStars } from "@/components/ui/rating-stars";
import type { Review, ReviewSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

type Filter = "all" | "5" | "4" | "3" | "low" | "comment";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "5", label: "5 star" },
  { id: "4", label: "4 star" },
  { id: "3", label: "3 star" },
  { id: "low", label: "2 stars & below" },
  { id: "comment", label: "With comment" },
];

function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }).format(d);
}

/** Rating summary + distribution bars, filterable review list and review form. */
export function ReviewsExplorer({
  productId,
  reviews,
  summary,
  ratingAvg,
}: {
  productId: string;
  reviews: Review[];
  summary: ReviewSummary;
  ratingAvg: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(6);

  const total = summary.total ?? reviews.length;
  const avg = total > 0 ? ratingAvg : 0;

  const filtered = reviews.filter((r) => {
    switch (filter) {
      case "5":
        return r.rating === 5;
      case "4":
        return r.rating === 4;
      case "3":
        return r.rating === 3;
      case "low":
        return r.rating <= 2;
      case "comment":
        return Boolean(r.comment && r.comment.trim().length > 0);
      default:
        return true;
    }
  });
  const visible = filtered.slice(0, limit);

  function pick(next: Filter) {
    setFilter(next);
    setLimit(6);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <div className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5 sm:p-6">
          <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
            <div className="flex items-center gap-4 sm:block sm:text-center">
              <p className="price text-5xl leading-none">{total > 0 ? avg.toFixed(1) : "—"}</p>
              <div className="mt-1 sm:mt-2">
                <RatingStars value={avg} size="md" className="sm:mx-auto" />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {total > 0 ? `Based on ${total} review${total === 1 ? "" : "s"}` : "No reviews yet"}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution?.[String(star)] ?? 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                const active = filter === String(star);
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => pick(active ? "all" : (String(star) as Filter))}
                    aria-label={`Show ${star} star reviews (${count})`}
                    aria-pressed={active}
                    className="grid grid-cols-[54px_minmax(0,1fr)_44px] items-center gap-2.5 rounded-[var(--radius-chip)] px-1 py-0.5 text-left hover:bg-accent/60"
                  >
                    <span className="flex items-center gap-0.5 text-xs font-medium text-muted-foreground">
                      {star}
                      <Star className="size-3 fill-copper text-copper" aria-hidden="true" />
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <span className="block h-full rounded-full bg-copper" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="text-right font-mono text-xs tabular text-muted-foreground">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {total === 0 ? (
          <div className="mt-4 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1/60 p-8 text-center">
            <MessageSquare className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 font-medium">No reviews yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Be the first to share how this product performs.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter reviews">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => pick(f.id)}
                  aria-pressed={filter === f.id}
                  className={cn(
                    "h-9 rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                    filter === f.id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-surface-1 text-foreground hover:border-border-strong",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {visible.length === 0 ? (
                <p className="rounded-[var(--radius-card)] border border-dashed border-border-strong p-5 text-sm text-muted-foreground">
                  No reviews match this filter.
                </p>
              ) : (
                visible.map((r) => (
                  <article key={r.id} className="rounded-[var(--radius-card)] border border-border bg-surface-1 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="grid size-9 place-items-center rounded-full bg-surface-2 font-display text-base text-foreground"
                        >
                          {r.reviewer_name.slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <p className="text-sm font-semibold leading-tight">{r.reviewer_name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{formatReviewDate(r.created_at)}</p>
                        </div>
                      </div>
                      <RatingStars value={r.rating} size="sm" label={`${r.rating} out of 5 stars`} />
                    </div>
                    {r.comment ? <p className="mt-3 text-sm leading-relaxed text-foreground/90">{r.comment}</p> : null}
                  </article>
                ))
              )}
            </div>

            {filtered.length > visible.length ? (
              <div className="mt-4">
                <Button variant="outline" onClick={() => setLimit((l) => l + 6)}>
                  Show more reviews ({filtered.length - visible.length} left)
                </Button>
              </div>
            ) : null}
            {reviews.length >= 50 || total > reviews.length ? (
              <p className="mt-4 text-xs text-muted-foreground">
                Showing the {reviews.length} most recent reviews{filter !== "all" ? " — filters apply to these" : ""}.
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="lg:sticky lg:top-[calc(var(--site-header-h)+64px)] lg:self-start">
        <ReviewForm productId={productId} />
      </div>
    </div>
  );
}
