"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { BenchIsland } from "@/components/pdp/bench/bench-island";
import { BenchMeters } from "@/components/pdp/bench/rigcheck-meters";
import { BoardTraces } from "@/components/board-traces";
import type { BenchModel, BenchStep } from "@/lib/pdp/bench-model";
import { cn } from "@/lib/utils";

interface FeatureStoryProps {
  model: BenchModel;
  steps: BenchStep[];
  title: string;
  intro: string;
}

/**
 * "Spec bench" feature story: a sticky interactive schematic with scroll-synced
 * chapters. Chapters are normal page flow (no scroll-jacking); clicking a
 * callout or chapter scrolls the matching chapter into view.
 */
export function FeatureStory({ model, steps, title, intro }: FeatureStoryProps) {
  const firstKey = steps[0]?.key ?? "";
  const [activeKey, setActiveKey] = useState(firstKey);
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});
  const stepKey = useMemo(() => steps.map((s) => s.key).join("|"), [steps]);

  // Keep the active step valid if the component receives a different product.
  const active = steps.some((s) => s.key === activeKey) ? activeKey : firstKey;

  useEffect(() => {
    const ids = stepKey.split("|").filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const key = hit?.target.getAttribute("data-step");
        if (key && ids.includes(key)) setActiveKey((prev) => (prev === key ? prev : key));
      },
      { rootMargin: "-42% 0px -48% 0px", threshold: 0 },
    );
    for (const id of ids) {
      const el = chapterRefs.current[id];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [stepKey]);

  function selectStep(key: string) {
    setActiveKey(key);
    const el = chapterRefs.current[key];
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }

  return (
    <section
      id="story"
      className="on-chrome relative scroll-mt-[calc(var(--site-header-h)+56px)] overflow-hidden bg-board text-board-fg"
      aria-labelledby="story-title"
    >
      <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-40" aria-hidden="true" />
      <BoardTraces className="pointer-events-none absolute -right-10 top-0 h-full w-[42%] text-copper opacity-25" />
      <div className="container-page relative py-14 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="tag text-copper">Spec bench</p>
            <h2 id="story-title" className="mt-2 font-display text-3xl leading-[1.02] tracking-tight sm:text-4xl">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-board-muted sm:text-[0.95rem]">{intro}</p>
          </div>
          <span className="hidden rounded-full border border-board-line bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-board-muted sm:inline-flex">
            Scroll to explore · click a step to focus
          </span>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-10">
          <div className="min-w-0 lg:sticky lg:top-[calc(var(--site-header-h)+72px)] lg:self-start">
            <BenchIsland model={model} steps={steps} focus={active} onFocusChange={selectStep} />
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            {steps.map((step) => {
              const isActive = step.key === active;
              return (
                <article
                  key={step.key}
                  ref={(el) => {
                    chapterRefs.current[step.key] = el;
                  }}
                  data-step={step.key}
                  className={cn(
                    "rounded-[var(--radius-card)] border transition-colors duration-200",
                    isActive ? "border-copper/70 bg-white/[0.075]" : "border-board-line bg-white/[0.025]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectStep(step.key)}
                    aria-current={isActive ? "step" : undefined}
                    className="block w-full rounded-[var(--radius-card)] p-5 text-left sm:p-6"
                  >
                    <span className="flex flex-wrap items-center justify-between gap-3">
                      <span className={cn("tag", isActive ? "text-copper" : "text-board-muted")}>{step.label}</span>
                      {step.metric ? <span className="price text-xl text-copper">{step.metric}</span> : null}
                    </span>
                    <span className="mt-2 block font-display text-2xl leading-[1.05] text-board-fg">{step.title}</span>
                    <span className="mt-2.5 block text-sm leading-relaxed text-board-muted">{step.body}</span>
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        <BenchMeters model={model} />
      </div>
    </section>
  );
}
