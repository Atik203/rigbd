import type { ProductDetail } from "@/lib/api";

export interface GpuBench {
  kind: "gpu";
  chipset: string | null;
  lengthMm: number | null;
  vramGb: number | null;
  tdpW: number | null;
  recommendedPsuW: number | null;
}

export interface MonitorBench {
  kind: "monitor";
  sizeInch: number | null;
  refreshHz: number | null;
  widthPx: number | null;
  heightPx: number | null;
  panel: string | null;
  isOled: boolean;
}

export type BenchModel = GpuBench | MonitorBench;

export interface BenchStep {
  key: string;
  label: string;
  metric?: string;
  title: string;
  body: string;
}

export function parseSpecNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = /-?\d+(?:\.\d+)?/.exec(value.replaceAll(",", ""));
    if (match) {
      const parsed = Number(match[0]);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

export function parseResolution(value: unknown): { width: number; height: number } | null {
  if (typeof value !== "string") return null;
  const match = /(\d{3,5})\s*[x×]\s*(\d{3,5})/i.exec(value);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) return null;
  return { width, height };
}

/** Pixels per inch from diagonal size and pixel dimensions. */
export function computePpi(sizeInch: number, widthPx: number, heightPx: number): number {
  const diagonalPx = Math.sqrt(widthPx * widthPx + heightPx * heightPx);
  return diagonalPx / sizeInch;
}

/**
 * Build a schema-validated bench model from real spec values. Returns null when
 * the product does not have enough structured data — callers fall back to the
 * regular spec story / buying guide.
 */
export function buildBenchModel(product: Pick<ProductDetail, "category_slug" | "specs">): BenchModel | null {
  const sp = product.specs ?? {};

  if (product.category_slug === "graphics-card") {
    const lengthMm = parseSpecNumber(sp.length_mm);
    const vramGb = parseSpecNumber(sp.vram_gb);
    const tdpW = parseSpecNumber(sp.tdp_w);
    const recommendedPsuW = parseSpecNumber(sp.recommended_psu_w);
    const chipset = typeof sp.chipset === "string" && sp.chipset.trim() ? sp.chipset.trim() : null;
    if (lengthMm === null || lengthMm <= 0) return null;
    if (vramGb === null && tdpW === null && recommendedPsuW === null) return null;
    return {
      kind: "gpu",
      chipset,
      lengthMm: Math.round(lengthMm),
      vramGb: vramGb !== null && vramGb > 0 ? Math.min(32, Math.round(vramGb)) : null,
      tdpW: tdpW !== null && tdpW > 0 ? Math.round(tdpW) : null,
      recommendedPsuW: recommendedPsuW !== null && recommendedPsuW > 0 ? Math.round(recommendedPsuW) : null,
    };
  }

  if (product.category_slug === "monitor") {
    const sizeInch = parseSpecNumber(sp.size_inch);
    const refreshHz = parseSpecNumber(sp.refresh_hz);
    const resolution = parseResolution(sp.resolution);
    const panel = typeof sp.panel_type === "string" && sp.panel_type.trim() ? sp.panel_type.trim() : null;
    if (sizeInch === null && resolution === null) return null;
    return {
      kind: "monitor",
      sizeInch: sizeInch !== null && sizeInch > 0 ? Math.round(sizeInch * 10) / 10 : null,
      refreshHz: refreshHz !== null && refreshHz > 0 ? Math.round(refreshHz) : null,
      widthPx: resolution?.width ?? null,
      heightPx: resolution?.height ?? null,
      panel,
      isOled: panel ? /oled/i.test(panel) : false,
    };
  }

  return null;
}

/** Ordered story chapters for the bench; only chapters with real data are included. */
export function buildBenchSteps(model: BenchModel): BenchStep[] {
  const steps: BenchStep[] = [];

  if (model.kind === "gpu") {
    if (model.lengthMm !== null) {
      steps.push({
        key: "length",
        label: "Length",
        metric: `${model.lengthMm} mm`,
        title: `${model.lengthMm} mm long — check your case clearance`,
        body: "Compare this card length with the maximum GPU clearance listed for your case before ordering. Leave a little room for power cables at the front of the card if your case needs it.",
      });
    }
    if (model.vramGb !== null) {
      steps.push({
        key: "vram",
        label: "VRAM",
        metric: `${model.vramGb} GB`,
        title: `${model.vramGb} GB of dedicated video memory`,
        body: "Each block on the board is 1 GB of memory. More VRAM holds larger textures and frame buffers at higher resolutions; it does not make the GPU faster on its own.",
      });
    }
    if (model.tdpW !== null || model.recommendedPsuW !== null) {
      steps.push({
        key: "power",
        label: "Power",
        metric: model.recommendedPsuW !== null ? `${model.recommendedPsuW} W PSU` : model.tdpW !== null ? `${model.tdpW} W` : undefined,
        title:
          model.recommendedPsuW !== null
            ? `Pair it with a ${model.recommendedPsuW} W power supply`
            : `Board power ${model.tdpW} W`,
        body: `${model.tdpW !== null ? `This card is rated at ${model.tdpW} W board power. ` : ""}${
          model.recommendedPsuW !== null
            ? `The manufacturer recommends a ${model.recommendedPsuW} W system power supply for a build using this card.`
            : "Leave headroom in your power supply for the rest of the system."
        }`,
      });
    }
    return steps;
  }

  if (model.sizeInch !== null) {
    steps.push({
      key: "size",
      label: "Size",
      metric: `${model.sizeInch} in`,
      title: `${model.sizeInch}-inch display`,
      body: "Screen size is measured diagonally. Check the physical width and height against your desk before buying.",
    });
  }
  if (model.refreshHz !== null) {
    steps.push({
      key: "refresh",
      label: "Refresh",
      metric: `${model.refreshHz} Hz`,
      title: `${model.refreshHz} Hz refresh rate`,
      body: "Refresh rate is how many times per second the panel can draw a new frame. Higher rates look smoother in fast motion when your graphics card can keep up.",
    });
  }
  if (model.widthPx !== null && model.heightPx !== null) {
    const ppi = model.sizeInch !== null ? Math.round(computePpi(model.sizeInch, model.widthPx, model.heightPx)) : null;
    steps.push({
      key: "resolution",
      label: "Resolution",
      metric: `${model.widthPx}×${model.heightPx}`,
      title: `${model.widthPx} × ${model.heightPx} resolution`,
      body: `${ppi !== null ? `That works out to about ${ppi} pixels per inch on a ${model.sizeInch}-inch panel. ` : ""}Higher resolutions show more detail and fit more on screen, but ask more of the graphics card.`,
    });
  }
  return steps;
}
