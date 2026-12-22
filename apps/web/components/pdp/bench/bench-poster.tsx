import type { BenchModel, GpuBench, MonitorBench } from "@/lib/pdp/bench-model";

/**
 * Server-renderable SVG schematic of the Spec Bench — used as the instant
 * poster, the mobile/reduced-motion visual and the no-WebGL fallback. The live
 * WebGL scene follows the same composition.
 */
export function BenchPoster({
  model,
  focus,
  exploded,
}: {
  model: BenchModel;
  focus: string | null;
  exploded: boolean;
}) {
  return model.kind === "gpu" ? (
    <GpuPoster model={model} focus={focus} exploded={exploded} />
  ) : (
    <MonitorPoster model={model} focus={focus} exploded={exploded} />
  );
}

function GpuPoster({ model, focus, exploded }: { model: GpuBench; focus: string | null; exploded: boolean }) {
  const length = model.lengthMm ?? 240;
  const cardW = Math.max(280, Math.min(468, 250 + (length - 140) * 0.9));
  const x = 76;
  const y = 168;
  const h = 128;
  const lift = exploded || focus === "vram" ? -46 : 0;
  const vram = model.vramGb ?? 0;
  const rows = vram > 12 ? 2 : 1;
  const perRow = Math.max(1, Math.ceil(vram / rows));
  const block = Math.min(13, Math.max(7, Math.floor((cardW - 80) / perRow) - 4));
  const gap = 4;
  const gridW = perRow * block + (perRow - 1) * gap;
  const psuTarget = model.recommendedPsuW ?? (model.tdpW ? Math.round((model.tdpW * 1.6) / 50) * 50 : null);
  const psuCells = psuTarget ? Math.max(2, Math.min(8, Math.ceil(psuTarget / 150))) : 0;
  const powerHot = focus === "power";

  return (
    <svg viewBox="0 0 620 496" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {/* test bench base */}
      <ellipse cx="310" cy="392" rx="250" ry="42" fill="#04150f" opacity="0.55" />

      {/* PCB */}
      <g>
        <rect x={x} y={y} width={cardW} height={h} rx="10" fill="#0a1c15" stroke={focus === "length" ? "#f0b858" : "#2a6a52"} strokeWidth={focus === "length" ? 2.4 : 1.5} />
        {/* PCIe finger */}
        <rect x={x + cardW * 0.26} y={y + h - 9} width={cardW * 0.42} height="12" rx="2" fill="#f0b858" opacity="0.85" />
        {Array.from({ length: 16 }).map((_, i) => (
          <rect key={i} x={x + cardW * 0.27 + i * ((cardW * 0.4) / 16)} y={y + h - 7} width="3" height="7" fill="#0a1c15" opacity="0.6" />
        ))}
        {/* die */}
        <rect x={x + cardW / 2 - 26} y={y + 46} width="52" height="44" rx="4" fill="#16241f" stroke="#b9c6bf" strokeWidth="1.4" />
        <rect x={x + cardW / 2 - 12} y={y + 58} width="24" height="20" rx="2" fill="#31463d" />
        {/* VRAM packages: one block per GB */}
        <g opacity={lift < 0 ? 1 : 0}>
          {Array.from({ length: vram }).map((_, i) => {
            const row = Math.floor(i / perRow);
            const col = i % perRow;
            const bx = x + cardW / 2 - gridW / 2 + col * (block + gap);
            const by = y + 16 + row * (block + gap + 2);
            return (
              <rect
                key={i}
                x={bx}
                y={by}
                width={block}
                height={block}
                rx="2"
                fill={focus === "vram" ? "#f0b858" : "#c98f3a"}
                stroke="#f6d189"
                strokeWidth="0.8"
              />
            );
          })}
        </g>
      </g>

      {/* cooler shroud (lifts for VRAM / exploded) */}
      <g transform={`translate(0 ${lift})`} style={{ transition: "transform 500ms cubic-bezier(0.22,1,0.36,1)" }}>
        <rect x={x - 4} y={y - 8} width={cardW + 8} height={h - 44} rx="12" fill="#12241d" stroke="#3b7a62" strokeWidth="1.5" />
        {/* heatsink fins */}
        {Array.from({ length: Math.floor((cardW - 30) / 12) }).map((_, i) => (
          <line key={i} x1={x + 12 + i * 12} y1={y - 2} x2={x + 12 + i * 12} y2={y + h - 62} stroke="#2e5a49" strokeWidth="2.2" />
        ))}
        {/* copper heatpipes */}
        <rect x={x + 12} y={y + 36} width={cardW - 24} height="6" rx="3" fill="#e8a94a" opacity="0.85" />
        <rect x={x + 12} y={y + 54} width={cardW - 24} height="6" rx="3" fill="#e8a94a" opacity="0.55" />
        <rect x={x + 14} y={y - 2} width={cardW * 0.2} height="4" rx="2" fill="#f0b858" opacity="0.9" />
        {/* PCI bracket */}
        <rect x={x - 14} y={y - 10} width="12" height={h - 28} rx="2" fill="#93a59c" stroke="#d7e2db" strokeWidth="1" />
      </g>

      {/* length ruler */}
      <g opacity={focus === "length" ? 1 : 0.82}>
        <line x1={x} y1="336" x2={x + cardW} y2="336" stroke={focus === "length" ? "#f0b858" : "#b4c9bc"} strokeWidth={focus === "length" ? 3 : 2} strokeLinecap="round" />
        {Array.from({ length: 9 }).map((_, i) => {
          const tx = x + (cardW * i) / 8;
          return <line key={i} x1={tx} y1="330" x2={tx} y2="342" stroke={focus === "length" ? "#f0b858" : "#b4c9bc"} strokeWidth="1.6" opacity={i === 0 || i === 8 ? 1 : 0.55} />;
        })}
        <line x1={x} y1="322" x2={x} y2="350" stroke="#f0b858" strokeWidth="1.6" />
        <line x1={x + cardW} y1="322" x2={x + cardW} y2="350" stroke="#f0b858" strokeWidth="1.6" />
        <text x={x + cardW / 2} y="362" textAnchor="middle" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="700" fontSize="17" fill={focus === "length" ? "#f0b858" : "#e9f1ea"}>
          {length} mm
        </text>
      </g>

      {/* power supply readout */}
      {psuTarget ? (
        <g opacity={powerHot ? 1 : 0.78}>
          <rect x="404" y="380" width="146" height="62" rx="9" fill="#0a1c15" stroke={powerHot ? "#f0b858" : "#2a6a52"} strokeWidth={powerHot ? 2 : 1.4} />
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={416 + i * 15} y="398" width="9" height="16" rx="2" fill={i < psuCells ? "#f0b858" : "#1c4032"} />
          ))}
          <text x="416" y="432" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="600" fontSize="13" fill="#b4c9bc">
            {model.tdpW ? `${model.tdpW} W load` : "Board power"} · PSU ≥ {psuTarget} W
          </text>
        </g>
      ) : null}

      {/* model label */}
      {model.chipset ? (
        <text x={x} y="112" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="700" fontSize="22" fill="#f3f6ef">
          {model.chipset}
        </text>
      ) : null}
      <text x={x} y="132" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="600" fontSize="12" fill="#b4c9bc" letterSpacing="0.04em">
        {vram ? `${vram} GB VRAM` : ""}
        {vram && model.lengthMm ? " · " : ""}
        {model.lengthMm ? `${model.lengthMm} mm` : ""}
        {psuTarget ? ` · ${psuTarget} W PSU` : ""}
      </text>
    </svg>
  );
}

function MonitorPoster({ model, focus, exploded }: { model: MonitorBench; focus: string | null; exploded: boolean }) {
  const aspect = model.widthPx && model.heightPx ? Math.max(1.2, Math.min(2.6, model.widthPx / model.heightPx)) : 1.78;
  const size = model.sizeInch ?? 24;
  const pw = Math.max(220, Math.min(430, 170 + (size - 21) * 11));
  const ph = pw / aspect;
  const x = (620 - pw) / 2;
  const y = Math.max(70, 300 - ph);
  const lift = exploded ? -30 : 0;
  const hz = model.refreshHz ?? 60;
  const ppi = model.sizeInch && model.widthPx && model.heightPx ? Math.round(Math.sqrt(model.widthPx ** 2 + model.heightPx ** 2) / model.sizeInch) : null;

  return (
    <svg viewBox="0 0 620 496" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <ellipse cx="310" cy="394" rx="210" ry="34" fill="#04150f" opacity="0.55" />

      {/* stand */}
      <g>
        <rect x="296" y={y + ph + lift * 0.2} width="28" height={Math.max(20, 372 - (y + ph))} rx="5" fill="#12241d" stroke="#2a6a52" strokeWidth="1.4" />
        <ellipse cx="310" cy="382" rx="106" ry="17" fill="#0b1a15" stroke="#3b7a62" strokeWidth="1.6" />
        <path d="M232 382 Q310 402 388 382" fill="none" stroke="#e8a94a" strokeWidth="2" opacity="0.6" />
      </g>

      {/* panel */}
      <g transform={`translate(0 ${lift})`} style={{ transition: "transform 500ms cubic-bezier(0.22,1,0.36,1)" }}>
        <rect x={x} y={y} width={pw} height={ph} rx="12" fill="#0b1613" stroke={focus === "size" ? "#f0b858" : "#2a6a52"} strokeWidth={focus === "size" ? 2.6 : 1.8} />
        <rect x={x + 9} y={y + 9} width={pw - 18} height={ph - 26} rx="3" fill={model.isOled ? "#0b1a20" : "#071b14"} />
        <linearGradient id="screenGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e5c46" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#071b14" stopOpacity="0" />
        </linearGradient>
        <rect x={x + 9} y={y + 9} width={pw - 18} height={ph - 26} rx="3" fill="url(#screenGlow)" />
        {/* resolution grid */}
        {focus === "resolution" ? (
          <g stroke="#f0b858" strokeWidth="1" opacity="0.55">
            {[1, 2, 3].map((i) => (
              <line key={`v${i}`} x1={x + 9 + ((pw - 18) * i) / 4} y1={y + 9} x2={x + 9 + ((pw - 18) * i) / 4} y2={y + ph - 17} />
            ))}
            {[1, 2].map((i) => (
              <line key={`h${i}`} x1={x + 9} y1={y + 9 + ((ph - 26) * i) / 3} x2={x + pw - 9} y2={y + 9 + ((ph - 26) * i) / 3} />
            ))}
          </g>
        ) : null}
        {/* refresh sweep */}
        <g opacity={focus === "refresh" ? 1 : 0.55}>
          <line x1={x + 22} y1={y + ph * 0.62} x2={x + pw - 22} y2={y + ph * 0.62} stroke="#f0b858" strokeWidth="1.4" strokeDasharray="3 7" opacity="0.6" />
          {[0, 1, 2, 3].map((i) => (
            <circle key={i} cx={x + pw * 0.62 - i * 26} cy={y + ph * 0.62} r={7 - i * 1.4} fill="#f0b858" opacity={0.9 - i * 0.2} />
          ))}
        </g>
        {/* diagonal indicator for size */}
        {focus === "size" ? <line x1={x + 9} y1={y + 9} x2={x + pw - 9} y2={y + ph - 17} stroke="#f0b858" strokeWidth="2" strokeDasharray="6 5" /> : null}
        {/* chin */}
        <rect x={x + pw / 2 - 34} y={y + ph - 12} width="68" height="4" rx="2" fill="#2a6a52" />
        <circle cx={x + pw - 24} cy={y + ph - 10} r="2.6" fill="#f0b858" />
      </g>

      {/* metrics */}
      <text x="310" y="440" textAnchor="middle" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="700" fontSize="19" fill="#f3f6ef">
        {model.sizeInch ? `${model.sizeInch} in` : ""}
        {model.sizeInch && model.widthPx && model.heightPx ? " · " : ""}
        {model.widthPx && model.heightPx ? `${model.widthPx}×${model.heightPx}` : ""}
      </text>
      <text x="310" y="462" textAnchor="middle" fontFamily="Rajdhani, Arial, sans-serif" fontWeight="600" fontSize="13" fill={focus === "refresh" ? "#f0b858" : "#b4c9bc"}>
        {model.refreshHz ? `${model.refreshHz} Hz` : ""}
        {ppi !== null ? ` · ${ppi} PPI` : ""}
        {model.panel ? ` · ${model.panel.toUpperCase()}` : ""}
      </text>
    </svg>
  );
}
