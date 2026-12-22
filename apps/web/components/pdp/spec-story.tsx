import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Cpu, ShieldCheck } from "lucide-react";

import { BoardTraces } from "@/components/board-traces";
import type { ProductDetail } from "@/lib/api";
import { categoryMeta } from "@/lib/catalog";
import {
  CATEGORY_GUIDES,
  DEFAULT_GUIDE,
  DEFAULT_STORY_CONFIG,
  PDP_STORY_CONFIG,
  formatSpecValue,
} from "@/lib/pdp/specs";

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  if (typeof value === "number") return String(value);
  return null;
}

function arr(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function fmtCapacity(gb: number): string {
  return gb >= 1000 && gb % 1000 === 0 ? `${gb / 1000} TB` : `${gb.toLocaleString("en-IN")} GB`;
}

const COMPONENT_SLUGS = new Set(["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"]);

function StoryCard({
  title,
  value,
  caption,
  children,
}: {
  title: string;
  value?: string;
  caption?: string;
  children?: ReactNode;
}) {
  return (
    <article className="flex flex-col rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
      <h3 className="text-sm font-semibold text-board-fg">{title}</h3>
      {value ? <p className="price mt-2 text-[1.75rem] leading-none text-copper">{value}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
      {caption ? <p className="mt-3 text-xs leading-relaxed text-board-muted">{caption}</p> : null}
    </article>
  );
}

function Bar({ value, max, label, display }: { value: number; max: number; label?: string; display?: string }) {
  const pct = Math.max(2, Math.min(100, (value / max) * 100));
  return (
    <div>
      {label || display ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
          <span className="text-board-muted">{label}</span>
          <span className="font-mono font-semibold text-board-fg">{display ?? value}</span>
        </div>
      ) : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div className="story-bar h-full rounded-full bg-copper" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Tiles({ items }: { items: Array<{ label: string; value: string }> }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {items.map((item) => (
        <div key={item.label} className="rounded-[var(--radius-control)] border border-board-line bg-black/15 px-3 py-2">
          <dt className="text-[11px] font-medium leading-tight text-board-muted">{item.label}</dt>
          <dd className="mt-0.5 text-sm font-semibold leading-snug text-board-fg">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chips({ items, active }: { items: string[]; active?: string | null }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => {
        const on = active ? active.toLowerCase().includes(item.toLowerCase()) : true;
        return (
          <span
            key={item}
            className={
              on
                ? "rounded-[4px] border border-copper bg-copper px-2.5 py-1 font-mono text-xs font-bold text-[#1b1202]"
                : "rounded-[4px] border border-board-line px-2.5 py-1 font-mono text-xs text-board-muted"
            }
          >
            {item}
          </span>
        );
      })}
    </div>
  );
}

/** Category-specific visual explanations built strictly from real spec values. */
function buildModules(product: ProductDetail): ReactNode[] {
  const sp = product.specs ?? {};
  const mods: ReactNode[] = [];

  switch (product.category_slug) {
    case "graphics-card": {
      const vram = num(sp.vram_gb);
      const chipset = str(sp.chipset);
      if (vram !== null) {
        mods.push(
          <StoryCard
            key="vram"
            title="Video memory"
            value={`${vram} GB`}
            caption="Each block is 1 GB of dedicated video memory; more VRAM helps with high-resolution textures."
          >
            <div className="grid grid-cols-8 gap-1.5" aria-hidden="true">
              {Array.from({ length: Math.min(vram, 32) }).map((_, i) => (
                <span key={i} className="aspect-square rounded-[3px] border border-copper/70 bg-copper/80" />
              ))}
            </div>
            {chipset ? <p className="mt-3 font-mono text-xs text-board-muted">Chipset: {chipset}</p> : null}
          </StoryCard>,
        );
      }
      const tdp = num(sp.tdp_w);
      const psu = num(sp.recommended_psu_w);
      if (tdp !== null || psu !== null) {
        mods.push(
          <StoryCard
            key="power"
            title="Power & PSU headroom"
            caption="Board power vs the manufacturer's recommended system power supply."
          >
            <div className="flex flex-col gap-3">
              {tdp !== null ? <Bar value={tdp} max={450} label="Board power" display={`${tdp} W`} /> : null}
              {psu !== null ? <Bar value={psu} max={1200} label="Recommended PSU" display={`${psu} W`} /> : null}
            </div>
          </StoryCard>,
        );
      }
      const len = num(sp.length_mm);
      if (len !== null) {
        mods.push(
          <StoryCard
            key="length"
            title="Card length"
            value={`${len} mm`}
            caption="Measure your case's maximum GPU clearance against this length before ordering."
          >
            <div className="relative h-7 w-full overflow-hidden rounded-[4px] bg-white/10">
              <div
                className="story-bar absolute inset-y-0 left-0 rounded-[4px] bg-copper/80"
                style={{ width: `${Math.min(100, (len / 400) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[11px] text-board-muted">
              <span>0 mm</span>
              <span>400 mm</span>
            </div>
          </StoryCard>,
        );
      }
      break;
    }

    case "processor": {
      const cores = num(sp.cores);
      const threads = num(sp.threads);
      if (cores !== null) {
        mods.push(
          <StoryCard
            key="cores"
            title="Cores & threads"
            value={threads !== null ? `${cores} cores / ${threads} threads` : `${cores} cores`}
            caption={threads !== null ? "Solid tiles are physical cores; small dots are threads." : "Solid tiles are physical cores."}
          >
            <div className="flex flex-wrap gap-1.5" aria-hidden="true">
              {Array.from({ length: Math.min(cores, 32) }).map((_, i) => (
                <span key={i} className="h-5 w-5 rounded-[3px] bg-copper" />
              ))}
            </div>
            {threads !== null ? (
              <div className="mt-2.5 flex flex-wrap gap-1" aria-hidden="true">
                {Array.from({ length: Math.min(threads, 64) }).map((_, i) => (
                  <span key={i} className="size-2 rounded-full border border-copper/70" />
                ))}
              </div>
            ) : null}
          </StoryCard>,
        );
      }
      const base = num(sp.base_clock_ghz);
      const boost = num(sp.boost_clock_ghz);
      if (base !== null || boost !== null) {
        const maxGhz = Math.max(6, boost ?? 0, base ?? 0);
        mods.push(
          <StoryCard
            key="clocks"
            title="Clock speed"
            caption="Boost clocks are the highest rated burst speed, not a sustained guarantee."
          >
            <div className="flex flex-col gap-3">
              {base !== null ? <Bar value={base} max={maxGhz} label="Base clock" display={`${base} GHz`} /> : null}
              {boost !== null ? <Bar value={boost} max={maxGhz} label="Boost clock" display={`${boost} GHz`} /> : null}
            </div>
          </StoryCard>,
        );
      }
      const socket = str(sp.socket);
      const tdp = num(sp.tdp_w);
      const tiles: Array<{ label: string; value: string }> = [];
      if (socket) tiles.push({ label: "Socket", value: socket });
      if (tdp !== null) tiles.push({ label: "Power draw (TDP)", value: `${tdp} W` });
      if (sp.igpu !== undefined) tiles.push({ label: "Integrated graphics", value: formatSpecValue("igpu", sp.igpu, "processor") });
      if (sp.includes_cooler !== undefined) {
        tiles.push({ label: "Cooler included", value: sp.includes_cooler === true ? "Yes" : "No" });
      }
      if (tiles.length > 0) {
        mods.push(
          <StoryCard
            key="platform"
            title="Platform & power"
            caption="Match the socket to your motherboard and check case cooler clearance."
          >
            <Tiles items={tiles} />
          </StoryCard>,
        );
      }
      break;
    }

    case "monitor": {
      const res = str(sp.resolution);
      const refresh = num(sp.refresh_hz);
      if (res || refresh !== null) {
        mods.push(
          <StoryCard
            key="res"
            title="Resolution & refresh"
            value={res ? formatSpecValue("resolution", res, "monitor") : undefined}
            caption="Higher refresh rates draw more frames each second for smoother motion."
          >
            {refresh !== null ? <Bar value={refresh} max={360} label="Refresh rate" display={`${refresh} Hz`} /> : null}
          </StoryCard>,
        );
      }
      const size = num(sp.size_inch);
      if (size !== null) {
        mods.push(
          <StoryCard
            key="size"
            title="Screen size"
            value={`${size} in`}
            caption="Diagonal screen measurement — check the desk footprint before ordering."
          >
            <div className="relative h-7 w-full overflow-hidden rounded-[4px] bg-white/10">
              <div
                className="story-bar absolute inset-y-0 left-0 rounded-[4px] bg-copper/80"
                style={{ width: `${Math.min(100, (size / 45) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[11px] text-board-muted">
              <span>0 in</span>
              <span>45 in</span>
            </div>
          </StoryCard>,
        );
      }
      const panel = str(sp.panel_type);
      if (panel) {
        mods.push(
          <StoryCard key="panel" title="Panel type" value={panel.toUpperCase()} caption="Panel technologies differ in contrast, colour and viewing angles.">
            <Chips items={["IPS", "VA", "TN", "OLED"]} active={panel} />
          </StoryCard>,
        );
      }
      break;
    }

    case "ram": {
      const type = str(sp.type);
      const cap = num(sp.capacity_gb);
      const modules = num(sp.modules);
      const speed = num(sp.speed_mhz);
      const cl = num(sp.cas_latency);
      if (cap !== null) {
        const per = modules && modules > 0 && cap % modules === 0 ? cap / modules : null;
        mods.push(
          <StoryCard
            key="kit"
            title="Kit layout"
            value={`${cap} GB${type ? ` ${type}` : ""}`}
            caption={
              modules
                ? `${modules} module${modules > 1 ? "s" : ""} in the kit${per !== null ? ` — ${modules} × ${per} GB` : ""}. Check how many memory slots your motherboard has free.`
                : "Check how many memory slots your motherboard has free."
            }
          >
            {modules ? (
              <div className="flex items-end gap-2" aria-hidden="true">
                {Array.from({ length: Math.min(modules, 4) }).map((_, i) => (
                  <div key={i} className="flex h-20 w-5 flex-col justify-between rounded-[3px] border border-board-line bg-black/20 p-1">
                    {[0, 1, 2, 3].map((j) => (
                      <span key={j} className="h-2 rounded-[1px] bg-copper/75" />
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </StoryCard>,
        );
      }
      if (speed !== null) {
        mods.push(
          <StoryCard
            key="speed"
            title="Speed & latency"
            value={`${speed} MT/s`}
            caption={
              cl !== null
                ? `Calculated first-word latency: ${((cl * 2000) / speed).toFixed(1)} ns (CL × 2000 ÷ speed).`
                : "Check the maximum memory speed supported by your motherboard and CPU."
            }
          >
            <Bar value={speed} max={8000} label="Data rate" display={`${speed} MT/s`} />
            {cl !== null ? <p className="mt-2 font-mono text-xs text-board-muted">CAS latency: CL{cl}</p> : null}
          </StoryCard>,
        );
      }
      break;
    }

    case "motherboard": {
      const socket = str(sp.socket);
      const chipset = str(sp.chipset);
      const ramType = str(sp.ram_type);
      const maxSpeed = num(sp.max_ram_speed_mhz);
      const platform: Array<{ label: string; value: string }> = [];
      if (socket) platform.push({ label: "Socket", value: socket });
      if (chipset) platform.push({ label: "Chipset", value: chipset });
      if (ramType) platform.push({ label: "Memory type", value: ramType });
      if (maxSpeed !== null) platform.push({ label: "Max memory speed", value: `${maxSpeed} MHz` });
      if (platform.length > 0) {
        mods.push(
          <StoryCard
            key="platform"
            title="Platform"
            value={socket ?? undefined}
            caption="Socket, chipset and memory type are the compatibility anchors for the whole build."
          >
            <Tiles items={platform} />
          </StoryCard>,
        );
      }
      const m2 = num(sp.m2_slots);
      const sata = num(sp.sata_ports);
      const slots: Array<{ label: string; value: string }> = [];
      if (m2 !== null) slots.push({ label: "M.2 slots", value: String(m2) });
      if (sata !== null) slots.push({ label: "SATA ports", value: String(sata) });
      if (sp.wifi !== undefined) slots.push({ label: "Wi-Fi", value: formatSpecValue("wifi", sp.wifi, "motherboard") });
      if (slots.length > 0) {
        mods.push(
          <StoryCard key="slots" title="Storage & connectivity" caption="Count the slots and ports you need before buying.">
            <Tiles items={slots} />
          </StoryCard>,
        );
      }
      const ff = str(sp.form_factor);
      if (ff) {
        const sizes = ["E-ATX", "ATX", "mATX", "ITX"];
        mods.push(
          <StoryCard key="ff" title="Form factor" value={ff} caption="Confirm your case supports this board size before ordering.">
            <Chips items={sizes} active={sizes.includes(ff) ? ff : null} />
          </StoryCard>,
        );
      }
      break;
    }

    case "psu": {
      const watts = num(sp.wattage);
      if (watts !== null) {
        mods.push(
          <StoryCard
            key="watt"
            title="Rated output"
            value={`${watts} W`}
            caption="Total system power should stay below the unit's rated wattage, with headroom for peak loads."
          >
            <Bar value={watts} max={1600} label="Wattage" display={`${watts} W`} />
          </StoryCard>,
        );
      }
      const eff = str(sp.efficiency);
      if (eff) {
        const rungs = ["80+ Bronze", "80+ Gold", "80+ Platinum", "80+ Titanium"];
        const norm = eff.toLowerCase().replace(/80\s*plus/i, "80+").replace(/\s+/g, "");
        const activeIndex = rungs.findIndex((r) => r.toLowerCase().replace(/\s+/g, "") === norm);
        mods.push(
          <StoryCard
            key="eff"
            title="Efficiency rating"
            value={eff}
            caption="80 PLUS ratings describe power conversion efficiency at defined loads."
          >
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {rungs.map((r, i) => (
                <span
                  key={r}
                  className={
                    i === activeIndex
                      ? "rounded-[4px] border border-copper bg-copper px-2 py-1.5 text-center font-mono text-xs font-bold text-[#1b1202]"
                      : "rounded-[4px] border border-board-line px-2 py-1.5 text-center font-mono text-xs text-board-muted"
                  }
                >
                  {r.replace("80+ ", "")}
                </span>
              ))}
            </div>
          </StoryCard>,
        );
      }
      const cabling: Array<{ label: string; value: string }> = [];
      if (sp.modular !== undefined) cabling.push({ label: "Cabling", value: formatSpecValue("modular", sp.modular, "psu") });
      const ff = str(sp.form_factor);
      if (ff) cabling.push({ label: "Form factor", value: ff });
      if (cabling.length > 0) {
        mods.push(
          <StoryCard key="cabling" title="Build & cabling" caption="Modular units let you attach only the cables your build needs.">
            <Tiles items={cabling} />
          </StoryCard>,
        );
      }
      break;
    }

    case "case": {
      const gpu = num(sp.max_gpu_length_mm);
      const cooler = num(sp.max_cooler_height_mm);
      if (gpu !== null || cooler !== null) {
        mods.push(
          <StoryCard
            key="clear"
            title="Clearance"
            caption="Compare these limits with the graphics card length and cooler height in your parts list."
          >
            <div className="flex flex-col gap-3">
              {gpu !== null ? <Bar value={gpu} max={450} label="Max GPU length" display={`${gpu} mm`} /> : null}
              {cooler !== null ? <Bar value={cooler} max={200} label="Max cooler height" display={`${cooler} mm`} /> : null}
            </div>
          </StoryCard>,
        );
      }
      const radiators = arr(sp.radiator_support);
      if (radiators.length > 0) {
        mods.push(
          <StoryCard
            key="rad"
            title="Radiator support"
            caption="Sizes the case lists support for; check the case manual for mounting positions."
          >
            <div className="flex flex-wrap gap-1.5">
              {radiators.map((r) => (
                <span key={r} className="rounded-[4px] border border-copper/70 bg-copper/15 px-2.5 py-1 font-mono text-xs font-semibold text-copper">
                  {r} mm
                </span>
              ))}
            </div>
          </StoryCard>,
        );
      }
      const ffs = arr(sp.supported_form_factors);
      const psuFf = str(sp.psu_form_factor);
      const color = str(sp.color);
      if (ffs.length > 0 || psuFf || color) {
        mods.push(
          <StoryCard key="ff" title="Motherboard & PSU fit">
            {ffs.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {ffs.map((f) => (
                  <span key={f} className="rounded-[4px] border border-copper/70 bg-copper/15 px-2.5 py-1 font-mono text-xs font-semibold text-copper">
                    {f}
                  </span>
                ))}
              </div>
            ) : null}
            {psuFf || color ? (
              <p className="mt-3 text-xs text-board-muted">
                {[psuFf ? `PSU: ${psuFf}` : null, color ? `Colour: ${color}` : null].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </StoryCard>,
        );
      }
      break;
    }

    case "cooler": {
      const kindRaw = str(sp.kind);
      const kind = kindRaw ? formatSpecValue("kind", kindRaw, "cooler") : null;
      const height = num(sp.height_mm);
      const radiator = num(sp.radiator_mm);
      if (kind || height !== null || radiator !== null) {
        mods.push(
          <StoryCard
            key="fit"
            title="Cooler size"
            value={kind ?? undefined}
            caption={
              radiator !== null && height === null
                ? "Radiator size for liquid coolers — confirm your case supports it."
                : "Compare the cooler height with your case's maximum CPU cooler clearance."
            }
          >
            <div className="flex flex-col gap-3">
              {height !== null ? <Bar value={height} max={200} label="Tower height" display={`${height} mm`} /> : null}
              {radiator !== null ? <Bar value={radiator} max={420} label="Radiator size" display={`${radiator} mm`} /> : null}
            </div>
          </StoryCard>,
        );
      }
      const tdp = num(sp.tdp_rating_w);
      if (tdp !== null) {
        mods.push(
          <StoryCard
            key="tdp"
            title="Thermal rating"
            value={`${tdp} W`}
            caption="Compare this rating with your processor's power draw before buying."
          >
            <Bar value={tdp} max={300} label="Rated cooling capacity" display={`${tdp} W`} />
          </StoryCard>,
        );
      }
      const sockets = arr(sp.supported_sockets);
      if (sockets.length > 0) {
        mods.push(
          <StoryCard key="sockets" title="Supported sockets" caption="Your motherboard CPU socket must appear in this list.">
            <div className="flex flex-wrap gap-1.5">
              {sockets.map((s) => (
                <span key={s} className="rounded-[4px] border border-copper/70 bg-copper/15 px-2.5 py-1 font-mono text-xs font-semibold text-copper">
                  {s}
                </span>
              ))}
            </div>
          </StoryCard>,
        );
      }
      break;
    }

    case "storage": {
      const cap = num(sp.capacity_gb);
      const kind = str(sp.kind);
      const iface = str(sp.interface);
      const ff = str(sp.form_factor);
      if (cap !== null) {
        mods.push(
          <StoryCard key="cap" title="Capacity" value={fmtCapacity(cap)} caption="Usable space is slightly lower after formatting.">
            <Bar value={cap} max={Math.max(4096, cap)} label="Drive capacity" display={fmtCapacity(cap)} />
          </StoryCard>,
        );
      }
      const tiles: Array<{ label: string; value: string }> = [];
      if (kind) tiles.push({ label: "Drive type", value: formatSpecValue("kind", kind, "storage") });
      if (iface) tiles.push({ label: "Interface", value: formatSpecValue("interface", iface, "storage") });
      if (ff) tiles.push({ label: "Form factor", value: formatSpecValue("form_factor", ff, "storage") });
      if (tiles.length > 0) {
        mods.push(
          <StoryCard key="details" title="Drive details" caption="Confirm your motherboard has a matching slot or port.">
            <Tiles items={tiles} />
          </StoryCard>,
        );
      }
      break;
    }

    case "laptop": {
      const display = num(sp.display_inch);
      const cpu = str(sp.cpu_model);
      const gpu = str(sp.gpu_model);
      const ram = num(sp.ram_gb);
      const storage = num(sp.storage_gb);
      if (display !== null) {
        mods.push(
          <StoryCard key="disp" title="Display" value={`${display} in`} caption="Screen size is measured diagonally.">
            <div className="flex items-center justify-center rounded-[4px] border border-board-line bg-black/20 p-4">
              <div className="aspect-video w-3/4 rounded-[3px] border-2 border-copper/70 bg-copper/10" aria-hidden="true" />
            </div>
          </StoryCard>,
        );
      }
      const tiles: Array<{ label: string; value: string }> = [];
      if (cpu) tiles.push({ label: "Processor", value: cpu });
      if (gpu) tiles.push({ label: "Graphics", value: gpu });
      if (ram !== null) tiles.push({ label: "Memory", value: formatSpecValue("ram_gb", ram, "laptop") });
      if (storage !== null) tiles.push({ label: "Storage", value: formatSpecValue("storage_gb", storage, "laptop") });
      if (tiles.length > 0) {
        mods.push(
          <StoryCard key="specs" title="Core specifications" caption="The configuration listed for this model.">
            <Tiles items={tiles} />
          </StoryCard>,
        );
      }
      break;
    }

    default:
      break;
  }

  return mods;
}

/** Label for the in-page sub-navigation link to this band. */
export function storyNavLabel(product: ProductDetail): string {
  const hasModules = buildModules(product).length > 0;
  if (hasModules) return (PDP_STORY_CONFIG[product.category_slug] ?? DEFAULT_STORY_CONFIG).storyNav;
  return "Buying guide";
}

/**
 * Full-bleed board band: category spec visualisations when structured specs
 * exist, otherwise a practical buying guide for that category.
 */
export function SpecStory({ product }: { product: ProductDetail }) {
  const modules = buildModules(product);
  const usingGuide = modules.length === 0;
  const config = PDP_STORY_CONFIG[product.category_slug] ?? DEFAULT_STORY_CONFIG;
  const guide = CATEGORY_GUIDES[product.category_slug];
  const guideCards = guide ?? DEFAULT_GUIDE;
  const isComponent = COMPONENT_SLUGS.has(product.category_slug);

  const shortLabel = categoryMeta(product.category_slug, product.category_name).shortLabel;
  const title = usingGuide
    ? guide
      ? `What to look for in a ${shortLabel.toLowerCase()}`
      : DEFAULT_STORY_CONFIG.storyTitle
    : config.storyTitle;
  const intro = usingGuide && guide ? "A few practical checks that matter more than marketing specs when choosing this kind of product." : config.storyIntro;

  return (
    <section
      id="story"
      className="on-chrome relative scroll-mt-[calc(var(--site-header-h)+56px)] overflow-hidden bg-board text-board-fg"
      aria-labelledby="story-title"
    >
      <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-40" aria-hidden="true" />
      <BoardTraces className="pointer-events-none absolute -right-10 top-0 h-full w-[42%] text-copper opacity-25" />
      <div className="container-page relative py-14 sm:py-16">
        <div className="max-w-2xl">
          <p className="tag text-copper">{usingGuide ? "Buying guide" : config.storyNav}</p>
          <h2 id="story-title" className="mt-2 font-display text-3xl leading-[1.02] tracking-tight sm:text-4xl">
            {title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-board-muted sm:text-[0.95rem]">{intro}</p>
        </div>

        {usingGuide ? (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {guideCards.map((card) => (
              <article key={card.title} className="rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-5">
                <span className="block h-0.5 w-7 bg-copper" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-board-fg">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-board-muted">{card.body}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{modules}</div>
        )}

        {isComponent ? (
          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            <Link
              href={`/pc-builder?pin=${product.slug}`}
              prefetch={false}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-copper px-4 text-sm font-semibold text-[#1b1202] transition-colors hover:brightness-105"
            >
              <Cpu className="size-4" aria-hidden="true" />
              Build around this part
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/build-advisor"
              prefetch={false}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-board-line px-4 text-sm font-semibold text-board-fg transition-colors hover:border-copper hover:text-copper"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Ask the AI to build around it
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
