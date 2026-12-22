"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "rigbd-theme";
const LIGHT_THEME_COLOR = "#f2f4f1";
const DARK_THEME_COLOR = "#071a13";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("storage", onChange);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onChange);
  };
}

function getSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot() {
  return false;
}

export function ThemeToggle({ tone = "default" }: { tone?: "default" | "chrome" }) {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // storage may be unavailable (private mode) - theme still applies for this page view
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }

  const className =
    tone === "chrome"
      ? "inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-chrome-line bg-transparent text-chrome-fg transition-colors hover:bg-white/10"
      : "inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-foreground transition-colors hover:border-border-strong hover:bg-accent";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={className}
    >
      {dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
    </button>
  );
}
