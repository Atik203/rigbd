import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "board";
  className?: string;
}

/** Shared section heading: display title + optional sentence + optional trailing link. */
export function SectionHeader({ id, title, description, action, tone = "default", className }: SectionHeaderProps) {
  const onBoard = tone === "board";
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0 max-w-3xl">
        <h2
          id={id}
          className={cn(
            "font-display text-[1.9rem] leading-[1.02] tracking-tight sm:text-4xl lg:text-[2.6rem]",
            onBoard ? "text-board-fg" : "text-foreground",
          )}
        >
          {title}
        </h2>
        {description ? (
          <p className={cn("mt-2.5 max-w-2xl text-sm leading-relaxed sm:text-[0.95rem]", onBoard ? "text-board-muted" : "text-muted-foreground")}>
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-3">{action}</div> : null}
    </div>
  );
}

export function SectionLink({
  href,
  children,
  tone = "default",
  className,
}: {
  href: string;
  children: ReactNode;
  tone?: "default" | "board";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline",
        tone === "board" ? "text-board-fg hover:text-copper" : "text-primary-ink hover:text-foreground",
        className,
      )}
    >
      {children}
    </Link>
  );
}
