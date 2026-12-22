"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, Info, LoaderCircle, RefreshCw, ShieldCheck, XCircle } from "lucide-react";

import type { BuilderCheckResponse, RigCheckStatus } from "@/lib/builder";
import { cn } from "@/lib/utils";

const STATUS_ICON: Record<RigCheckStatus, typeof CheckCircle2> = {
  pass: CheckCircle2,
  fail: XCircle,
  pending: CircleDashed,
  info: Info,
};

const STATUS_ICON_CLASS: Record<RigCheckStatus, string> = {
  pass: "text-success",
  fail: "text-destructive",
  pending: "text-muted-foreground",
  info: "text-primary-ink",
};

const STATUS_LABEL: Record<RigCheckStatus, string> = {
  pass: "Passed",
  fail: "Needs attention",
  pending: "Waiting on parts",
  info: "Info",
};

interface RigCheckPanelProps {
  check: BuilderCheckResponse | null;
  checking: boolean;
  error: string | null;
  onRetry: () => void;
}

export function RigCheckPanel({ check, checking, error, onRetry }: RigCheckPanelProps) {
  const summary = check?.summary;
  return (
    <section aria-labelledby="rigcheck-heading" className="rounded-[var(--radius-card)] border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div>
          <p className="tag text-primary">Step 3</p>
          <h2 id="rigcheck-heading" className="mt-0.5 flex items-center gap-2 font-display text-2xl tracking-tight">
            <ShieldCheck className="size-5 text-primary-ink" aria-hidden="true" /> RigCheck
            <span className="tag rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">12 rules</span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Socket, memory, clearance, power, stock and budget — checked live on every change.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          {checking ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> Checking…
            </span>
          ) : check ? (
            <>
              {check.ok ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-2.5 py-1 text-success">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> RigCheck passed
                </span>
              ) : summary && summary.failed > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-2.5 py-1 text-destructive">
                  <AlertTriangle className="size-3.5" aria-hidden="true" /> {summary.failed} issue{summary.failed === 1 ? "" : "s"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-2.5 py-1 text-foreground">
                  <CircleDashed className="size-3.5" aria-hidden="true" /> {check.missing.length} part{check.missing.length === 1 ? "" : "s"} to choose
                </span>
              )}
              {summary ? (
                <span className="px-1 font-medium text-muted-foreground">
                  {summary.passed} passed{summary.failed ? ` · ${summary.failed} failed` : ""}
                  {summary.pending ? ` · ${summary.pending} pending` : ""}
                  {summary.info ? ` · ${summary.info} info` : ""}
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {error ? (
        <div role="alert" className="m-4 rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive sm:m-5">
          <p className="font-semibold">RigCheck could not run</p>
          <p className="mt-0.5 text-xs">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-destructive/40 bg-surface-1 px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" /> Run RigCheck again
          </button>
        </div>
      ) : null}

      {!check && !error ? (
        <ul className="divide-y divide-foreground/10" aria-label="Running RigCheck">
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex animate-pulse items-start gap-3 px-4 py-3 sm:px-5">
              <div className="mt-0.5 size-4 shrink-0 rounded-full bg-muted" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-32 rounded bg-muted" />
                <div className="h-3 w-2/3 rounded bg-muted" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {check ? (
        <ul className={cn("divide-y divide-foreground/10 transition-opacity", checking && "opacity-70")}>
          {check.checks.map((item) => {
            const Icon = STATUS_ICON[item.status];
            return (
              <li
                key={item.id}
                className={cn("flex items-start gap-3 px-4 py-2.5 sm:px-5", item.status === "fail" && "bg-destructive/[0.045]")}
              >
                <Icon className={cn("mt-0.5 size-4 shrink-0", STATUS_ICON_CLASS[item.status])} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="tag text-[11px] font-semibold text-muted-foreground">{item.id}</span>
                    <span className="text-sm font-semibold leading-snug">{item.title}</span>
                    <span className="sr-only">{STATUS_LABEL[item.status]}:</span>
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 text-xs leading-relaxed",
                      item.status === "fail" ? "font-medium text-destructive" : item.status === "pending" ? "text-muted-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.message}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
