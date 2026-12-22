/**
 * Decorative PCB routing: 45° traces ending in pads. Colours follow text
 * (`currentColor`) so it sits quietly behind light and dark surfaces.
 */
export function BoardTraces({ className = "" }: { className?: string }) {
  const traces = [
    "M12 340 H150 L190 300 H330",
    "M60 120 H180 L215 155 H360 L400 195 H520",
    "M0 250 H90 L120 220 H250 L280 250 H420 L460 290 H620",
    "M250 60 V110 L280 140 H400",
    "M620 80 H520 L490 110 H420 L400 130",
    "M480 400 H330 L300 370 H180",
    "M700 250 H620 L600 270 V340 L580 360",
  ];
  const pads: Array<[number, number]> = [
    [330, 300], [520, 195], [620, 290], [400, 140], [420, 130], [180, 370], [580, 360],
  ];
  return (
    <svg viewBox="0 0 720 440" className={className} aria-hidden="true" fill="none" preserveAspectRatio="xMidYMid slice">
      {traces.map((d) => (
        <path key={d} d={d} stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      ))}
      {pads.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="6.5" fill="var(--background)" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
          <circle cx={x} cy={y} r="2.2" fill="currentColor" opacity="0.6" />
        </g>
      ))}
    </svg>
  );
}
