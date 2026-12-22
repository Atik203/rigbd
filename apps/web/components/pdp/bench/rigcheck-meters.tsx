"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";

import { computePpi, type BenchModel, type GpuBench, type MonitorBench } from "@/lib/pdp/bench-model";

const PSU_OPTIONS = [450, 550, 650, 750, 850, 1000, 1200];
const CLEARANCE_PRESETS = [280, 320, 360, 400];

/** Interactive RigCheck meters that complement the Spec Bench. */
export function BenchMeters({ model }: { model: BenchModel }) {
  return model.kind === "gpu" ? <GpuMeters model={model} /> : <MonitorMeters model={model} />;
}

function GpuMeters({ model }: { model: GpuBench }) {
  const [clearance, setClearance] = useState(330);
  const [psu, setPsu] = useState(() => {
    const target = model.recommendedPsuW ?? 0;
    return PSU_OPTIONS.find((option) => option >= target) ?? 750;
  });

  const length = model.lengthMm;
  const psuTarget = model.recommendedPsuW ?? (model.tdpW ? Math.round((model.tdpW * 1.6) / 50) * 50 : null);
  if (length === null && psuTarget === null) return null;

  const fitOk = length !== null && clearance >= length;
  const margin = length !== null ? clearance - length : 0;
  const psuOk = psuTarget !== null && psu >= psuTarget;

  return (
    <div className="mt-6 border-t border-board-line pt-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4 text-copper" aria-hidden="true" />
        <p className="tag text-copper">RigCheck meters</p>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {length !== null ? (
          <article className="rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
            <h3 className="font-display text-2xl leading-none text-board-fg">Will it fit your case?</h3>
            <p className="mt-1.5 text-sm text-board-muted">
              This card is <span className="font-semibold text-board-fg">{length} mm</span> long. Set your case&apos;s listed GPU clearance:
            </p>
            <label htmlFor="bench-clearance" className="mt-4 block text-xs font-semibold text-board-muted">
              Case max GPU clearance · <span className="font-mono text-board-fg">{clearance} mm</span>
            </label>
            <input
              id="bench-clearance"
              type="range"
              min={150}
              max={450}
              step={5}
              value={clearance}
              onChange={(e) => setClearance(Number(e.target.value))}
              className="mt-2 w-full accent-[#f0b858]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CLEARANCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setClearance(preset)}
                  aria-pressed={clearance === preset}
                  className={
                    clearance === preset
                      ? "h-8 rounded-[var(--radius-control)] border border-copper bg-copper px-2.5 font-mono text-xs font-bold text-[#1b1202]"
                      : "h-8 rounded-[var(--radius-control)] border border-board-line px-2.5 font-mono text-xs font-semibold text-board-muted hover:border-copper hover:text-copper"
                  }
                >
                  {preset} mm
                </button>
              ))}
            </div>
            <div className="mt-4" aria-hidden="true">
              <div className="relative h-2.5 rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-0 rounded-full bg-copper/35" style={{ width: `${Math.min(100, (clearance / 450) * 100)}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-full bg-copper" style={{ width: `${Math.min(100, (length / 450) * 100)}%` }} />
                <div className="absolute -top-1 h-[18px] w-0.5 bg-board-fg" style={{ left: `${Math.min(100, (clearance / 450) * 100)}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-board-muted">
                <span>Card {length} mm</span>
                <span>Clearance {clearance} mm</span>
              </div>
            </div>
            <p
              role="status"
              aria-live="polite"
              className={`mt-4 text-sm font-semibold ${fitOk ? "text-[#7fe0ad]" : "text-[#ff9d91]"}`}
            >
              {fitOk
                ? margin === 0
                  ? `Fits exactly — no spare clearance for cables at the front.`
                  : `Fits with ${margin} mm to spare. Leave room for power cables if your case needs it.`
                : `Too long by ${Math.abs(margin)} mm for this clearance. Choose a shorter card or a case with more room.`}
            </p>
          </article>
        ) : null}

        {psuTarget !== null ? (
          <article className="rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
            <h3 className="font-display text-2xl leading-none text-board-fg">Is your PSU big enough?</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-board-muted">
              {model.tdpW !== null ? `Board power is ${model.tdpW} W. ` : ""}
              {model.recommendedPsuW !== null
                ? `The recommended system power supply is ${model.recommendedPsuW} W.`
                : "The recommendation below is estimated from the board power."}
            </p>
            <label htmlFor="bench-psu" className="mt-4 block text-xs font-semibold text-board-muted">
              Your power supply
            </label>
            <select
              id="bench-psu"
              value={psu}
              onChange={(e) => setPsu(Number(e.target.value))}
              className="mt-1.5 h-10 w-full max-w-[220px] rounded-[var(--radius-control)] border border-board-line bg-[#08261c] px-3 text-sm font-semibold text-board-fg"
            >
              {PSU_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} W
                </option>
              ))}
            </select>
            <div className="mt-4" aria-hidden="true">
              <div className="relative h-2.5 rounded-full bg-white/10">
                <div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{
                    width: `${Math.min(100, (psu / 1200) * 100)}%`,
                    background: psuOk ? "var(--copper)" : "#ff9d91",
                  }}
                />
                <div className="absolute -top-1 h-[18px] w-0.5 bg-board-fg" style={{ left: `${Math.min(100, (psuTarget / 1200) * 100)}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-board-muted">
                <span>Yours {psu} W</span>
                <span>Recommended {psuTarget} W</span>
              </div>
            </div>
            <p role="status" aria-live="polite" className={`mt-4 text-sm font-semibold ${psuOk ? "text-[#7fe0ad]" : "text-[#ff9d91]"}`}>
              {psuOk
                ? `Meets the ${psuTarget} W recommendation with ${psu - psuTarget} W spare.`
                : `Below the ${psuTarget} W recommendation by ${psuTarget - psu} W.`}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-board-muted">
              Full-build RigCheck also checks your CPU, case and cooler against the power budget.
            </p>
          </article>
        ) : null}
      </div>
      <p className="mt-3 text-[11px] text-board-muted">Meters use the specifications listed for this product. Always confirm clearance figures with the case manufacturer.</p>
    </div>
  );
}

function MonitorMeters({ model }: { model: MonitorBench }) {
  const ppi =
    model.sizeInch !== null && model.widthPx !== null && model.heightPx !== null
      ? computePpi(model.sizeInch, model.widthPx, model.heightPx)
      : null;
  const hz = model.refreshHz;
  if (ppi === null && hz === null) return null;

  const hzScale = hz !== null ? Math.max(240, hz) : 240;

  return (
    <div className="mt-6 border-t border-board-line pt-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4 text-copper" aria-hidden="true" />
        <p className="tag text-copper">Display numbers</p>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {ppi !== null && model.widthPx !== null && model.heightPx !== null && model.sizeInch !== null ? (
          <article className="rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
            <h3 className="text-sm font-semibold text-board-fg">Sharpness · Pixels per inch</h3>
            <p className="price mt-2 text-4xl leading-none text-copper">
              {Math.round(ppi)} <span className="text-base font-semibold text-board-muted">PPI</span>
            </p>
            <p className="mt-2.5 text-sm leading-relaxed text-board-muted">
              {model.widthPx} × {model.heightPx} pixels spread across a {model.sizeInch}-inch diagonal. Higher PPI means finer
              detail at the same viewing distance.
            </p>
            <p className="mt-2 font-mono text-[11px] text-board-muted">
              √({model.widthPx}² + {model.heightPx}²) ÷ {model.sizeInch} in = {ppi.toFixed(1)}
            </p>
          </article>
        ) : null}
        {hz !== null ? (
          <article className="rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
            <h3 className="text-sm font-semibold text-board-fg">Motion · Frames per second</h3>
            <div className="mt-4 flex flex-col gap-3">
              {[
                { label: "Standard 60 Hz display", value: 60, hot: false },
                { label: "This display", value: hz, hot: true },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="text-board-muted">{row.label}</span>
                    <span className="font-mono font-semibold text-board-fg">{row.value} fps</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="story-bar h-full rounded-full"
                      style={{
                        width: `${Math.max(4, Math.min(100, (row.value / hzScale) * 100))}%`,
                        background: row.hot ? "var(--copper)" : "var(--board-muted)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-board-muted">
              A {hz} Hz panel can refresh up to {hz} times per second — {hz >= 120 ? `${(hz / 60).toFixed(hz % 60 === 0 ? 0 : 1)}× the frames of a 60 Hz screen` : "the same frame rate class as a standard 60 Hz screen"} when your graphics card can deliver them.
            </p>
          </article>
        ) : null}
      </div>
    </div>
  );
}
