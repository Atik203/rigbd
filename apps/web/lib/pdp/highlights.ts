import type { ProductDetail } from "@/lib/api";
import { formatSpecValue } from "@/lib/pdp/specs";

export interface Highlight {
  title: string;
  body: string;
}

function n(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function s(value: unknown): string | null {
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  if (typeof value === "number") return String(value);
  return null;
}

/**
 * Turn verified spec values into a few plain-language highlights. Every
 * sentence is either the literal spec value or static category education —
 * no invented benchmark or marketing claims. Returns fewer than 3 if the
 * product has little structured data.
 */
export function buildHighlights(product: ProductDetail): Highlight[] {
  const sp = product.specs ?? {};
  const out: Highlight[] = [];
  const push = (title: string, body: string) => {
    if (out.length < 3) out.push({ title, body });
  };

  switch (product.category_slug) {
    case "graphics-card": {
      const vram = n(sp.vram_gb);
      const chipset = s(sp.chipset);
      if (vram !== null) {
        push(
          `${vram} GB of video memory`,
          `${chipset ? `${chipset} graphics with ` : ""}a ${vram} GB frame buffer for textures and higher-resolution rendering.`,
        );
      }
      const tdp = n(sp.tdp_w);
      const psu = n(sp.recommended_psu_w);
      if (tdp !== null) {
        push(
          `${tdp} W board power`,
          psu !== null
            ? `The manufacturer's recommended system power supply for this card is ${psu} W.`
            : "Check that your power supply has enough headroom for the rest of the system as well.",
        );
      }
      const len = n(sp.length_mm);
      if (len !== null) {
        push(`${len} mm card length`, `Measure the GPU clearance in your case against ${len} mm before ordering.`);
      }
      break;
    }
    case "processor": {
      const cores = n(sp.cores);
      const threads = n(sp.threads);
      if (cores !== null) {
        push(
          threads !== null ? `${cores} cores, ${threads} threads` : `${cores} cores`,
          threads !== null
            ? `${threads} threads let the processor work on more tasks at once alongside its ${cores} physical cores.`
            : "More cores help when several heavy tasks run at the same time.",
        );
      }
      const sock = s(sp.socket);
      if (sock) push(`${sock} socket`, `Match the motherboard socket (${sock}) and check chipset support before buying.`);
      const tdp = n(sp.tdp_w);
      const cooler = sp.includes_cooler;
      if (tdp !== null) {
        push(
          `${tdp} W processor`,
          cooler === false
            ? "A CPU cooler is not included — plan for a separate cooler that fits your case and socket."
            : "Check that your cooler and motherboard power delivery are rated for this processor.",
        );
      }
      break;
    }
    case "monitor": {
      const size = n(sp.size_inch);
      const refresh = n(sp.refresh_hz);
      const res = s(sp.resolution);
      if (size !== null) {
        push(`${size}-inch screen`, refresh !== null && res ? `${res} at up to ${refresh} Hz.` : "Check the desk footprint before ordering.");
      }
      if (refresh !== null) {
        push(`${refresh} Hz refresh rate`, "A higher refresh rate shows more frames per second for smoother motion.");
      }
      const panel = s(sp.panel_type);
      if (panel) push(`${panel} panel`, "Panel technology shapes contrast, colour and viewing angles.");
      break;
    }
    case "ram": {
      const type = s(sp.type);
      const cap = n(sp.capacity_gb);
      const speed = n(sp.speed_mhz);
      if (cap !== null && type) {
        push(`${type} · ${cap} GB`, speed !== null ? `Rated at ${speed} MT/s${sp.modules ? ` across ${sp.modules} module${Number(sp.modules) > 1 ? "s" : ""}` : ""}.` : "Confirm your motherboard supports this memory type.");
      }
      const cl = n(sp.cas_latency);
      if (cl !== null && speed !== null) {
        const ns = (cl * 2000) / speed;
        push(`CL${cl} at ${speed} MT/s`, `Calculated first-word latency: ${ns.toFixed(1)} ns (CL × 2000 ÷ speed).`);
      }
      if (out.length < 3 && speed !== null) push(`${speed} MT/s speed`, "Check the maximum memory speed supported by your motherboard and CPU.");
      break;
    }
    case "motherboard": {
      const sock = s(sp.socket);
      const chipset = s(sp.chipset);
      if (sock) push(`${sock} socket${chipset ? ` · ${chipset} chipset` : ""}`, "Both the CPU socket and chipset must match your chosen processor.");
      const ff = s(sp.form_factor);
      if (ff) push(`${ff} form factor`, "Confirm your case supports this board size and its stand-off positions.");
      const ram = s(sp.ram_type);
      if (ram) push(`${ram} memory`, `Use ${ram} memory.${sp.wifi === true ? " Wi-Fi is built in." : sp.wifi === false ? " Wi-Fi is not built in." : ""}`);
      break;
    }
    case "psu": {
      const w = n(sp.wattage);
      const eff = s(sp.efficiency);
      if (w !== null) push(`${w} W output`, eff ? `${eff} efficiency rating.` : "Add up the power draw of your components and leave headroom for peak loads.");
      if (sp.modular === true) push("Modular cabling", "Attach only the cables your build needs for easier cable management.");
      else if (sp.modular === false && w !== null) push("Fixed cabling", "All cables are attached; plan cable routing space in your case.");
      if (eff && out.length < 3) push(eff, "80 PLUS ratings describe how efficiently the unit converts AC power to DC at defined loads.");
      break;
    }
    case "case": {
      const gpu = n(sp.max_gpu_length_mm);
      const cooler = n(sp.max_cooler_height_mm);
      if (gpu !== null) push(`Up to ${gpu} mm graphics cards`, "Compare the card length of your chosen GPU against this clearance.");
      if (cooler !== null) push(`Up to ${cooler} mm CPU coolers`, "Compare the cooler height against this limit before ordering.");
      if (Array.isArray(sp.supported_form_factors) && sp.supported_form_factors.length > 0) {
        push(`Fits ${sp.supported_form_factors.join(", ")} boards`, "Match the form factor of your motherboard to this list.");
      }
      break;
    }
    case "cooler": {
      const kind = s(sp.kind);
      const height = n(sp.height_mm);
      const tdp = n(sp.tdp_rating_w);
      if (kind) push(kind === "liquid" ? "Liquid cooling" : "Air cooling", height !== null ? `Tower height: ${height} mm.` : "Check radiator support in your case if this is a liquid cooler.");
      const sockets = Array.isArray(sp.supported_sockets) ? sp.supported_sockets.map(String) : null;
      if (sockets && sockets.length > 0) push(`Supports ${sockets.join(", ")}`, "Your motherboard CPU socket must appear in this list.");
      if (tdp !== null) push(`${tdp} W thermal rating`, "Compare this rating with your processor's power draw before buying.");
      break;
    }
    case "storage": {
      const cap = n(sp.capacity_gb);
      const kindText = formatSpecValue("kind", sp.kind, "storage");
      if (cap !== null) push(`${cap >= 1000 && cap % 1000 === 0 ? `${cap / 1000} TB` : `${cap} GB`} capacity`, `${kindText !== "—" ? kindText : "Storage"}${sp.interface ? ` over ${sp.interface}` : ""}.`);
      const iface = s(sp.interface);
      if (iface) push(`${iface} interface`, "Confirm your motherboard has a matching port or slot before buying.");
      const ff = s(sp.form_factor);
      if (ff) push(`${ff} form factor`, "Check that your motherboard or drive bay accepts this physical size.");
      break;
    }
    case "laptop": {
      const cpu = s(sp.cpu_model);
      const ram = n(sp.ram_gb);
      const storage = n(sp.storage_gb);
      if (cpu) push(`${cpu} processor`, ram !== null && storage !== null ? `${ram} GB memory and ${storage >= 1000 && storage % 1000 === 0 ? `${storage / 1000} TB` : `${storage} GB`} storage.` : "The processor listed for this configuration.");
      const display = n(sp.display_inch);
      if (display !== null) push(`${display}-inch display`, s(sp.gpu_model) ? `Graphics: ${s(sp.gpu_model)}.` : "Check the resolution and panel details with the seller if they matter for your work.");
      const gpu = s(sp.gpu_model);
      if (gpu && out.length < 3) push(`${gpu} graphics`, "Check whether graphics memory is dedicated or shared before buying for gaming or creative work.");
      break;
    }
    default:
      break;
  }

  return out;
}

/** Category-independent highlights from a known `kind` value if present. */
export function buildGenericHighlights(product: ProductDetail): Highlight[] {
  const sp = product.specs ?? {};
  const kind = s(sp.kind);
  if (kind) {
    return [
      {
        title: formatSpecValue("kind", kind, product.category_slug),
        body: "Listed type for this model. Check the buying guide below for what to compare in this category.",
      },
    ];
  }
  return [];
}
