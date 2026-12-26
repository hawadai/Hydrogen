/** Cyber Sathi: a small robot looking out of a shield, in the two colours of the site's own mark. Drawn for this site. */
export function Mascot({ className, awake = true }: { className?: string; awake?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden focusable="false">
      <path d="M32 3.500 55 11.500V30C55 45 45.600 55.200 32 60.500 18.400 55.200 9 45 9 30V11.500Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <g fill="var(--visor, var(--bg))">
        <path d="M30.900 14h2.200v8h-2.200Z" />
        <rect x="14.500" y="27" width="3.600" height="9" rx="1.800" />
        <rect x="45.900" y="27" width="3.600" height="9" rx="1.800" />
        <rect x="20" y="20.500" width="24" height="22" rx="8.500" />
      </g>
      <circle cx="32" cy="13" r="2.700" fill="var(--accent)" className="sathi-antenna" />
      <g className={awake ? 'sathi-eyes' : undefined} fill="var(--accent)">
        <rect x="25" y="27" width="4.400" height="7.200" rx="2.200" />
        <rect x="34.600" y="27" width="4.400" height="7.200" rx="2.200" />
      </g>
    </svg>
  );
}
