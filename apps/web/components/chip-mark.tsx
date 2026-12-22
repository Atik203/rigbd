/**
 * RigBd mark: an IC package with pins and an "R" die — the brand as a chip.
 * Decorative; the link around it carries the accessible name.
 */
export function ChipMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" className={className} aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
        <path d="M15 3.5v6M22 3.5v6M29 3.5v6M15 34.5v6M22 34.5v6M29 34.5v6" />
        <path d="M3.5 15h6M3.5 22h6M3.5 29h6M34.5 15h6M34.5 22h6M34.5 29h6" />
      </g>
      <rect x="9" y="9" width="26" height="26" rx="5" fill="var(--primary)" />
      <path
        d="M15.5 30V13.5h7c3.4 0 5.6 1.9 5.6 4.9 0 2.2-1.2 3.8-3.1 4.5L28.2 30h-3.8l-3-6.4h-2.6V30h-3.3zm3.3-9.2h3c1.6 0 2.6-.9 2.6-2.3s-1-2.3-2.6-2.3h-3v4.6z"
        fill="var(--primary-foreground)"
      />
    </svg>
  );
}
