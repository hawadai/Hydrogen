import { Link } from 'react-router-dom';

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 shrink-0 items-center gap-1.5 text-base font-bold tracking-tight sm:gap-2 sm:text-lg">
      <img src="/logo.svg" alt="" className="size-7 sm:size-8" />
      <span>CyberSaathi</span>
    </Link>
  );
}
