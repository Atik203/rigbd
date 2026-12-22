import type { BoardFocus } from "@/components/home/board-scene";

/**
 * Static SVG of the exploded mainboard — used as the instant poster and as the
 * no-WebGL / reduced-motion / mobile fallback. Same composition as the 3D scene.
 */
export function BoardPoster({ exploded = false, focus = null }: { exploded?: boolean; focus?: BoardFocus }) {
  const lift = (amount: number) => ({
    transform: exploded ? `translateY(${-amount}px)` : "translateY(0px)",
    transition: "transform 600ms cubic-bezier(0.22, 1, 0.36, 1)",
  });

  const traces = [
    "M120 210 H160 L172 222",
    "M110 300 H150 L166 316 H180",
    "M110 380 H150 L170 400",
    "M520 190 H490 L474 206",
    "M540 280 H506 L486 300",
    "M540 360 H506 L486 380",
    "M220 460 H300 L320 476",
    "M340 130 V158 L350 168",
    "M450 130 V148 L438 160",
    "M240 320 V350 L262 372",
    "M462 420 H490 L506 436 H540",
    "M300 300 H340 L358 318",
  ];

  return (
    <svg
      viewBox="0 0 640 520"
      className="absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      style={{ filter: "drop-shadow(0 30px 34px rgba(0,0,0,0.45))" }}
    >
      <g transform="rotate(-7 320 280) translate(0 8)">
        {/* substrate */}
        <rect x="88" y="128" width="464" height="344" rx="22" fill="#0e4433" stroke="#2c6e56" strokeWidth="1.5" />
        <rect x="100" y="140" width="440" height="320" rx="14" fill="#0c3b2c" stroke="#1b5542" strokeWidth="1" />

        {/* traces */}
        <g fill="none" stroke="#e8a94a" strokeWidth="1.6" opacity="0.34" strokeLinecap="round">
          {traces.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        {[
          [320, 476],
          [358, 318],
          [438, 160],
          [320, 372],
          [490, 206],
          [172, 222],
          [262, 372],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill="#0c3b2c" stroke="#e8a94a" strokeWidth="1.6" opacity="0.7" />
        ))}

        {/* mounting holes */}
        {[
          [106, 146],
          [534, 146],
          [106, 454],
          [534, 454],
        ].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="8" fill="#0b2b20" stroke="#f0b858" strokeWidth="2" opacity="0.85" />
            <circle cx={cx} cy={cy} r="3" fill="#071a13" />
          </g>
        ))}

        {/* power stage */}
        <g style={lift(10)}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <g key={i}>
              <circle cx={132 + i * 16} cy={462} r="6" fill="#9aa8a2" stroke="#e5ede8" strokeWidth="1" />
              <circle cx={132 + i * 16} cy={462} r="2.4" fill="#0c3b2c" />
            </g>
          ))}
          <rect x="512" y="408" width="24" height="52" rx="4" fill="#111c17" stroke="#f0b858" strokeWidth="1.4" />
          <g stroke="#e8a94a" strokeWidth="2">
            {[418, 428, 438, 448].map((y) => (
              <line key={y} x1="516" y1={y} x2="532" y2={y} />
            ))}
          </g>
          <rect x="112" y="370" width="22" height="46" rx="4" fill="#111c17" stroke="#2c6e56" strokeWidth="1" />
        </g>

        {/* VRM heatsinks */}
        <g style={lift(12)}>
          <rect x="154" y="176" width="24" height="112" rx="4" fill="#93a59c" stroke="#d7e2db" strokeWidth="1" />
          {[186, 200, 214, 228, 242, 256, 270].map((y) => (
            <line key={y} x1="158" y1={y} x2="174" y2={y} stroke="#64766d" strokeWidth="2.5" />
          ))}
          <rect x="186" y="146" width="116" height="22" rx="4" fill="#93a59c" stroke="#d7e2db" strokeWidth="1" />
          {[200, 218, 236, 254, 272, 288].map((x) => (
            <line key={x} x1={x} y1="150" x2={x} y2="164" stroke="#64766d" strokeWidth="2.5" />
          ))}
        </g>

        {/* CPU socket */}
        <g style={lift(16)}>
          <rect x="188" y="182" width="116" height="116" rx="8" fill="#23342d" stroke="#f0b858" strokeWidth="1.8" />
          <rect x="196" y="190" width="100" height="100" rx="5" fill="#0b1612" stroke="#1f322b" strokeWidth="1" />
          {[0, 1, 2, 3, 4, 5, 6].map((r) =>
            [0, 1, 2, 3, 4, 5, 6].map((c) => (
              <rect key={`${r}-${c}`} x={204 + c * 12} y={198 + r * 12} width="5" height="5" rx="1" fill="#e8a94a" opacity="0.9" />
            )),
          )}
          <rect x="212" y="206" width="68" height="68" rx="5" fill="#1b2622" stroke="#f4c163" strokeWidth="1.8" />
          <rect x="220" y="214" width="52" height="52" rx="3" fill="none" stroke="#31483f" strokeWidth="1" />
          <text x="246" y="246" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f0b858" fontFamily="Arial, sans-serif">
            RB
          </text>
        </g>

        {/* RAM slots */}
        <g style={lift(22)}>
          {[
            { x: 366, on: true },
            { x: 394, on: false },
            { x: 422, on: true },
            { x: 450, on: false },
          ].map((slot) =>
            slot.on ? (
              <g key={slot.x}>
                <rect x={slot.x} y="150" width="14" height="176" rx="4" fill="#15231e" stroke="#f0b858" strokeWidth="1.6" />
                <rect x={slot.x + 2} y="148" width="10" height="8" rx="2" fill="#f4c163" />
                {[176, 208, 240, 272, 302].map((y) => (
                  <rect key={y} x={slot.x + 4} y={y} width="6" height="22" rx="1" fill="#0b1410" />
                ))}
              </g>
            ) : (
              <g key={slot.x}>
                <rect x={slot.x} y="158" width="14" height="164" rx="4" fill="#0a1913" stroke="#1e4a3b" strokeWidth="1" />
                {[170, 224, 280].map((y) => (
                  <rect key={y} x={slot.x + 4} y={y} width="6" height="10" rx="1" fill="#173c2f" />
                ))}
              </g>
            ),
          )}
        </g>

        {/* chipset + M.2 shield */}
        <g style={lift(12)}>
          <rect x="462" y="332" width="70" height="70" rx="8" fill="#93a59c" stroke="#d7e2db" strokeWidth="1" />
          <rect x="482" y="352" width="30" height="30" rx="4" fill="#f0b858" opacity="0.9" />
          <rect x="248" y="318" width="98" height="26" rx="4" fill="#e8a94a" opacity="0.85" />
          <rect x="270" y="324" width="54" height="14" rx="2" fill="#8a5a14" opacity="0.65" />
        </g>

        {/* graphics card */}
        <g style={lift(30)}>
          <rect x="170" y="382" width="304" height="82" rx="11" fill="#0b1713" stroke="#f0b858" strokeWidth="2" />
          <rect x="180" y="390" width="284" height="10" rx="4" fill="#1c2c26" />
          <rect x="440" y="386" width="28" height="74" rx="4" fill="#101c17" stroke="#f0b858" strokeWidth="1" opacity="0.85" />
          {[252, 394].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="436" r="27" fill="#101b17" stroke="#94a69d" strokeWidth="2" />
              {[0, 1, 2, 3, 4, 5].map((b) => {
                const a = (b / 6) * Math.PI * 2;
                const x1 = cx + Math.cos(a) * 8;
                const y1 = 436 + Math.sin(a) * 8;
                const x2 = cx + Math.cos(a + 0.5) * 23;
                const y2 = 436 + Math.sin(a + 0.5) * 23;
                return <path key={b} d={`M${x1} ${y1} Q${cx + Math.cos(a + 0.15) * 18} ${436 + Math.sin(a + 0.15) * 18} ${x2} ${y2}`} fill="none" stroke="#b9c6bf" strokeWidth="4" strokeLinecap="round" opacity="0.85" />;
              })}
              <circle cx={cx} cy="436" r="7" fill="#94a69d" />
            </g>
          ))}
          <circle cx="462" cy="422" r="4" fill="#5fd699" />
        </g>

        {/* LEDs on board */}
        <circle cx="528" cy="300" r="3.2" fill="#5fd699" />
        <circle cx="528" cy="314" r="3.2" fill="#f0b858" />

        {/* focus outlines */}
        {focus === "socket" ? <rect x="178" y="172" width="136" height="136" rx="12" fill="none" stroke="#f0b858" strokeWidth="3" /> : null}
        {focus === "ram" ? <rect x="356" y="138" width="120" height="200" rx="12" fill="none" stroke="#f0b858" strokeWidth="3" /> : null}
        {focus === "gpu" ? <rect x="158" y="370" width="328" height="106" rx="16" fill="none" stroke="#f0b858" strokeWidth="3" /> : null}
        {focus === "power" ? <rect x="114" y="440" width="140" height="46" rx="10" fill="none" stroke="#f0b858" strokeWidth="3" /> : null}
      </g>
    </svg>
  );
}
