"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Cpu, Gpu, MemoryStick, PlugZap, RotateCcw, type LucideIcon } from "lucide-react";

import { BoardPoster } from "@/components/home/board-poster";
import type { BoardFocus } from "@/components/home/board-scene";
import { cn } from "@/lib/utils";

const BoardScene = dynamic(() => import("@/components/home/board-scene"), { ssr: false, loading: () => null });

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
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

const CALLOUTS: Array<{ id: Exclude<BoardFocus, null>; label: string; icon: LucideIcon; className: string }> = [
  { id: "socket", label: "Socket match", icon: Cpu, className: "left-[2%] top-[19%]" },
  { id: "ram", label: "Memory type", icon: MemoryStick, className: "right-[2%] top-[16%]" },
  { id: "gpu", label: "GPU clearance", icon: Gpu, className: "left-[3%] bottom-[20%]" },
  { id: "power", label: "PSU headroom", icon: PlugZap, className: "right-[2%] bottom-[22%]" },
];

/**
 * Home hero centerpiece: an interactive exploded mainboard. The SVG poster is
 * always rendered first; the live WebGL scene mounts lazily on capable desktops
 * (no WebGL2 / reduced motion / save-data / small screens keep the poster).
 */
export function HeroBoardStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const lastPointerType = useRef<string>("mouse");
  const [visible, setVisible] = useState(false);
  const [capable, setCapable] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [focus, setFocus] = useState<BoardFocus>(null);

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
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0]?.isIntersecting ?? false),
      { threshold: 0.1 },
    );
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
      const id = win.requestIdleCallback(() => setReady(true), { timeout: 1800 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(timer);
  }, [capable, visible, ready]);

  const showLive = capable && ready && !failed;

  return (
    <figure ref={stageRef} className="on-chrome relative mx-auto w-full max-w-[600px] select-none">
      <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[var(--radius-panel)] border border-board-line bg-[radial-gradient(120%_95%_at_70%_14%,#1e5c46_0%,#0e3c2d_46%,#08261c_100%)]">
        <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-12 bottom-2 h-16 rounded-[50%] bg-black/45 blur-2xl" aria-hidden="true" />

        <div className="absolute inset-0" aria-hidden={showLive ? undefined : false}>
          {showLive ? (
            <SceneBoundary onFail={() => setFailed(true)}>
              <BoardScene exploded={exploded} focus={focus} />
            </SceneBoundary>
          ) : (
            <BoardPoster exploded={exploded} focus={focus} />
          )}
        </div>

        <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex items-center justify-between gap-2">
          <span className="tag rounded-[4px] border border-board-line bg-[#072019]/80 px-2 py-1.5 text-copper">
            RigBd reference board
          </span>
          <span className="hidden text-[11px] font-medium text-board-muted sm:inline">
            {exploded ? "Exploded view" : "Hover a check to highlight a part"}
          </span>
        </div>

        {CALLOUTS.map((c) => {
          const Icon = c.icon;
          const active = focus === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onPointerDown={(e) => {
                lastPointerType.current = e.pointerType;
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setFocus(c.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setFocus((prev) => (prev === c.id ? null : prev));
              }}
              onFocus={() => setFocus(c.id)}
              onBlur={() => setFocus((prev) => (prev === c.id ? null : prev))}
              onClick={() => {
                if (lastPointerType.current === "mouse") setFocus(c.id);
                else setFocus((prev) => (prev === c.id ? null : c.id));
              }}
              className={cn(
                "absolute z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
                active
                  ? "border-chrome-accent bg-chrome-accent text-[#1b1202]"
                  : "border-board-line bg-[#072019]/85 text-board-fg hover:border-copper hover:text-copper",
                c.className,
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              {c.label}
            </button>
          );
        })}

        <div className="absolute inset-x-3 bottom-3 z-10 flex items-center justify-between gap-2">
          <span className="hidden rounded-[var(--radius-control)] border border-board-line bg-[#072019]/80 px-2.5 py-1.5 text-[11px] font-medium text-board-muted sm:inline-flex">
            12 RigCheck rules on every build
          </span>
          <button
            type="button"
            onClick={() => setExploded((v) => !v)}
            aria-pressed={exploded}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-board-line bg-[#072019]/85 px-3 text-xs font-semibold text-board-fg transition-colors hover:border-copper hover:text-copper"
          >
            <RotateCcw className={cn("size-3.5 transition-transform duration-300", exploded && "-rotate-180")} aria-hidden="true" />
            {exploded ? "Assemble view" : "Exploded view"}
          </button>
        </div>
      </div>
      <figcaption className="sr-only">
        Exploded view of a RigBd reference mainboard. RigCheck verifies processor socket, memory type, graphics card
        clearance and power supply headroom for every build.
      </figcaption>
    </figure>
  );
}
