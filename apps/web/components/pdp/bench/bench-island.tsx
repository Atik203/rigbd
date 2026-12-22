"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import { BenchPoster } from "@/components/pdp/bench/bench-poster";
import type { BenchModel, BenchStep } from "@/lib/pdp/bench-model";
import { cn } from "@/lib/utils";

const BenchCanvas = dynamic(() => import("@/components/pdp/bench/bench-canvas"), { ssr: false, loading: () => null });

class BenchBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface BenchIslandProps {
  model: BenchModel;
  steps: BenchStep[];
  /** Active step key (driven by the feature story). */
  focus: string;
  onFocusChange: (key: string) => void;
}

/**
 * The Spec Bench stage: instant SVG poster + lazily mounted WebGL schematic on
 * capable desktops (min-width 1024, no reduced motion, no save-data, WebGL2).
 */
export function BenchIsland({ model, steps, focus, onFocusChange }: BenchIslandProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [capable, setCapable] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exploded, setExploded] = useState(false);

  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 1024px)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => {
      let webgl = false;
      try {
        const canvas = document.createElement("canvas");
        webgl = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
      } catch {
        webgl = false;
      }
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      setCapable(mqDesktop.matches && !mqMotion.matches && !conn?.saveData && webgl);
    };
    check();
    mqDesktop.addEventListener("change", check);
    mqMotion.addEventListener("change", check);
    return () => {
      mqDesktop.removeEventListener("change", check);
      mqMotion.removeEventListener("change", check);
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => setVisible(entries[0]?.isIntersecting ?? false), {
      threshold: 0.12,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!capable || !visible || ready) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(() => setReady(true), { timeout: 1600 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(() => setReady(true), 500);
    return () => clearTimeout(timer);
  }, [capable, visible, ready]);

  const live = capable && ready && !failed;
  const title = model.kind === "gpu" ? (model.chipset ?? "Graphics card") : model.panel ? `${model.panel.toUpperCase()} display` : "Display";

  return (
    <figure ref={stageRef} className="on-chrome relative m-0 w-full select-none">
      <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[var(--radius-panel)] border border-board-line bg-[radial-gradient(120%_95%_at_70%_14%,#1e5c46_0%,#0e3c2d_46%,#08261c_100%)]">
        <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-12 bottom-2 h-16 rounded-[50%] bg-black/45 blur-2xl" aria-hidden="true" />

        <div className="absolute inset-0">
          {live ? (
            <BenchBoundary onFail={() => setFailed(true)}>
              <BenchCanvas model={model} focus={focus} exploded={exploded} />
            </BenchBoundary>
          ) : (
            <BenchPoster model={model} focus={focus} exploded={exploded} />
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-start justify-between gap-2">
          <span className="tag rounded-[4px] border border-board-line bg-[#072019]/80 px-2 py-1.5 text-copper">Spec bench</span>
          <span className="hidden rounded-[4px] border border-board-line bg-[#072019]/80 px-2 py-1.5 text-[11px] font-semibold text-board-fg sm:inline">
            {title}
          </span>
        </div>

        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Highlight a specification">
            {steps.map((step) => {
              const active = step.key === focus;
              return (
                <button
                  key={step.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFocusChange(step.key)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                    active
                      ? "border-chrome-accent bg-chrome-accent text-[#1b1202]"
                      : "border-board-line bg-[#072019]/85 text-board-fg hover:border-copper hover:text-copper",
                  )}
                >
                  {step.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-pressed={exploded}
            onClick={() => setExploded((v) => !v)}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-board-line bg-[#072019]/85 px-3 text-xs font-semibold text-board-fg transition-colors hover:border-copper hover:text-copper"
          >
            <RotateCcw className={cn("size-3.5 transition-transform duration-300", exploded && "-rotate-180")} aria-hidden="true" />
            {exploded ? "Assemble view" : "Exploded view"}
          </button>
        </div>
      </div>
      <figcaption className="mt-2.5 text-[11px] leading-relaxed text-board-muted">
        Schematic generated from this product&apos;s listed specs — not a render of the exact model.{" "}
        {model.kind === "gpu"
          ? "Each memory block is 1 GB of VRAM; card length and PSU target follow the spec sheet."
          : "Panel shape follows the listed resolution and screen size."}
      </figcaption>
    </figure>
  );
}
