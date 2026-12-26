import { Link } from 'react-router-dom';

/** Two nested hexagons: a shield, and the thing it keeps. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M16 9.5 21.6 12.75v6.5L16 22.5l-5.6-3.25v-6.5Z" fill="var(--accent)" />
      <path d="M16 9.5v13M10.4 12.75 16 16l5.6-3.25" fill="none" stroke="var(--bg)" strokeWidth="1.2" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2 text-base font-semibold tracking-tight">
      <Mark className="size-7" />
      <span className="max-[359px]:sr-only">CyberSaathi</span>
    </Link>
  );
}
