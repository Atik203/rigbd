import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[11px] font-semibold leading-none [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "",
        copper: "",
        sale: "",
        success: "",
        warning: "",
        danger: "",
        board: "",
        info: "",
      },
      variant: {
        soft: "",
        solid: "",
        outline: "",
      },
    },
    compoundVariants: [
      { tone: "neutral", variant: "soft", className: "bg-surface-2 text-foreground" },
      { tone: "neutral", variant: "solid", className: "bg-foreground text-background" },
      { tone: "neutral", variant: "outline", className: "border border-border-strong text-muted-foreground" },
      { tone: "copper", variant: "soft", className: "bg-primary-soft text-primary-ink" },
      { tone: "copper", variant: "solid", className: "bg-primary text-primary-foreground" },
      { tone: "copper", variant: "outline", className: "border border-primary/40 text-primary-ink" },
      { tone: "sale", variant: "soft", className: "bg-sale-soft text-sale" },
      { tone: "sale", variant: "solid", className: "bg-sale text-sale-foreground" },
      { tone: "sale", variant: "outline", className: "border border-sale/40 text-sale" },
      { tone: "success", variant: "soft", className: "bg-success-soft text-success" },
      { tone: "success", variant: "solid", className: "bg-success text-success-foreground" },
      { tone: "success", variant: "outline", className: "border border-success/40 text-success" },
      { tone: "warning", variant: "soft", className: "bg-warning-soft text-warning" },
      { tone: "warning", variant: "solid", className: "bg-warning text-[#1b1202]" },
      { tone: "warning", variant: "outline", className: "border border-warning/40 text-warning" },
      { tone: "danger", variant: "soft", className: "bg-destructive-soft text-destructive" },
      { tone: "danger", variant: "solid", className: "bg-destructive text-destructive-foreground" },
      { tone: "danger", variant: "outline", className: "border border-destructive/40 text-destructive" },
      { tone: "board", variant: "soft", className: "bg-board text-board-fg" },
      { tone: "board", variant: "solid", className: "bg-board text-board-fg" },
      { tone: "board", variant: "outline", className: "border border-board-line text-board-fg" },
      { tone: "info", variant: "soft", className: "bg-info-soft text-info" },
      { tone: "info", variant: "solid", className: "bg-info text-white" },
      { tone: "info", variant: "outline", className: "border border-info/40 text-info" },
    ],
    defaultVariants: { tone: "neutral", variant: "soft" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, tone, variant, dot = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone, variant }), className)} {...props}>
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export { badgeVariants };
