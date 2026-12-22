"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, LoaderCircle, XCircle } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * App-wide Sonner toaster styled with RigBd's design tokens so success, error,
 * warning and info toasts match the solder-mask & silkscreen theme in both
 * light and dark modes. Toast cards use the unstyled API + token-based
 * classNames: left accent bar per intent, token icon, token close/action buttons.
 */
export function Toaster(props: ToasterProps) {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.classList.contains("dark") ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      gap={10}
      visibleToasts={4}
      closeButton
      duration={4200}
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: 88, left: 12, right: 12 }}
      containerAriaLabel="Notifications"
      icons={{
        success: <CheckCircle2 className="size-5 text-success" aria-hidden="true" />,
        error: <XCircle className="size-5 text-destructive" aria-hidden="true" />,
        warning: <AlertTriangle className="size-5 text-[var(--warning)]" aria-hidden="true" />,
        info: <Info className="size-5 text-primary-ink" aria-hidden="true" />,
        loading: <LoaderCircle className="size-5 animate-spin text-primary-ink" aria-hidden="true" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "relative flex w-full items-start gap-3 rounded-[var(--radius-card)] border border-border-strong border-l-4 border-l-border bg-popover p-3.5 pr-10 text-foreground shadow-[0_18px_44px_-22px_rgb(0_0_0/0.6)] sm:w-[380px] sm:max-w-[calc(100vw-48px)]",
          title: "text-sm font-semibold leading-snug text-foreground",
          description: "mt-1 text-xs leading-relaxed text-muted-foreground",
          content: "min-w-0 flex-1",
          icon: "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2",
          closeButton:
            "absolute right-2 top-2 inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>svg]:size-3.5",
          actionButton:
            "ml-auto inline-flex h-7 shrink-0 items-center rounded-[var(--radius-control)] bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          cancelButton:
            "ml-auto inline-flex h-7 shrink-0 items-center rounded-[var(--radius-control)] border border-border bg-surface-1 px-2.5 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          success: "border-l-success",
          error: "border-l-destructive",
          warning: "border-l-[var(--warning)]",
          info: "border-l-primary",
          loading: "border-l-primary",
          default: "border-l-border-strong",
        },
      }}
      {...props}
    />
  );
}
