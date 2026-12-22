"use client";

import type { ReactNode } from "react";
import { CircleAlert, LoaderCircle, RotateCcw } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AdminPageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-none tracking-tight sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function AdminPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-[var(--radius-panel)] border border-border bg-surface-1", className)}>{children}</div>;
}

export function StatusPill({ tone, children }: { tone: NonNullable<BadgeProps["tone"]>; children: ReactNode }) {
  return (
    <Badge tone={tone} variant="soft" dot>
      {children}
    </Badge>
  );
}

export function AdminLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-border bg-surface-1 px-6 py-14 text-sm text-muted-foreground" role="status" aria-live="polite">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function AdminError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-destructive/40 bg-destructive-soft px-4 py-3 text-sm text-destructive">
      <span className="flex items-start gap-2">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function AdminNotice({ children }: { children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="rounded-[var(--radius-card)] border border-success/40 bg-success-soft px-4 py-3 text-sm font-medium text-success">
      {children}
    </div>
  );
}

export function AdminEmpty({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1/60 px-6 py-12 text-center">
      <p className="font-display text-2xl leading-none">{title}</p>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}
