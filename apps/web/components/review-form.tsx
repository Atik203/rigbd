"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { cn } from "@/lib/utils";

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
};

/** Review submission form: native star radio group + optional comment. */
export function ReviewForm({ productId }: { productId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await apiClient(`/api/v1/products/${productId}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating, comment: comment.trim() || undefined }),
      });
      setComment("");
      setDone("Thanks — your review is published.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review");
    } finally {
      setBusy(false);
    }
  }

  const authIssue = !!error && /login|sign in|unauthor|authent/i.test(error);

  return (
    <form onSubmit={submit} className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
      <h3 className="font-display text-2xl leading-none">Write a review</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">Share how it performs for your setup.</p>

      <fieldset className="mt-4">
        <legend className="text-xs font-semibold text-muted-foreground">Your rating</legend>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name={`rating-${productId}`}
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "grid size-9 place-items-center rounded-[var(--radius-control)] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
                  rating >= n
                    ? "border-copper bg-primary-soft text-primary-ink"
                    : "border-border text-muted-foreground hover:border-border-strong",
                )}
              >
                <Star className={cn("size-4", rating >= n && "fill-current")} aria-hidden="true" />
              </span>
              <span className="sr-only">
                {n} star{n > 1 ? "s" : ""} — {RATING_LABELS[n]}
              </span>
            </label>
          ))}
          <span className="ml-1 text-xs font-semibold text-foreground">{RATING_LABELS[rating]}</span>
        </div>
      </fieldset>

      <label className="mt-4 block text-xs font-semibold text-muted-foreground">
        Review <span className="font-normal">(optional)</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={2000}
          placeholder="What did you like or dislike? How are you using it?"
          className="field mt-1.5 min-h-28 resize-y"
        />
      </label>

      <div aria-live="polite" className="mt-3 min-h-5 text-sm">
        {error ? (
          <p className="text-destructive">
            {error}{" "}
            {authIssue ? (
              <Link href="/login" className="font-semibold underline underline-offset-4">
                Sign in
              </Link>
            ) : null}
          </p>
        ) : null}
        {done ? (
          <p className="flex items-center gap-1.5 font-medium text-success">
            <Check className="size-4 shrink-0" aria-hidden="true" /> {done}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={busy} className="mt-2 w-full">
        {busy ? "Submitting…" : "Submit review"}
      </Button>
    </form>
  );
}
