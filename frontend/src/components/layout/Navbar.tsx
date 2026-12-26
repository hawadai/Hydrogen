import { Menu, Settings, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button, ButtonLink } from '../ui/primitives';
import { LanguageSwitcher, ThemeToggle } from '../ui/toggles';
import { Logo } from './Logo';

/** Top bar inside the app shell. */
export function Navbar({ onMenu }: { onMenu: () => void }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const key = {
    '/dashboard': 'dashboard', '/scam-dashboard': 'scams', '/screenshot-checker': 'screenshot', '/link-scanner': 'link',
    '/qr-scanner': 'qr', '/breach-check': 'breach', '/privacy-cleanup': 'cleanup', '/privacy-cleanup/start': 'cleanup', '/reports': 'reports',
    '/report-scam': 'report', '/emergency': 'emergency', '/academy': 'academy', '/history': 'history',
    '/settings': 'settings', '/about': 'about',
  }[pathname];
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-bg/90 px-3 py-2 backdrop-blur sm:px-6">
      <Button variant="ghost" onClick={onMenu} aria-label={t('nav.menu')} className="size-11 p-0! lg:hidden">
        <Menu className="size-5" />
      </Button>
      <p className="min-w-0 flex-1 truncate font-semibold">{key ? t(`nav.${key}`) : 'CyberSaathi'}</p>
      <LanguageSwitcher />
      <ThemeToggle />
      <Link to="/settings" aria-label={t('nav.settings')} className="hidden size-11 items-center justify-center rounded-xl text-muted hover:bg-raised sm:flex">
        <Settings className="size-5" />
      </Link>
    </header>
  );
}

/** Floating navigation on the home page. */
export function LandingNav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/#solutions', label: t('home.nav.solutions') },
    { to: '/#platform', label: t('home.nav.platform') },
    { to: '/academy', label: t('home.nav.resources') },
    { to: '/about', label: t('home.nav.company') },
  ];
  const items = links.map((l) => (
    <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-md px-3 text-sm text-muted transition-colors hover:text-fg">
      {l.label}
    </Link>
  ));
  return (
    <header className="fixed inset-x-0 top-0 z-30 px-3 pt-3">
      <div className="mx-auto max-w-6xl rounded-xl border border-line bg-surface/75 shadow-[var(--shadow)] backdrop-blur-xl">
        <div className="flex items-center gap-2 px-3 py-1.5">
          <Logo />
          <nav className="ml-6 hidden flex-1 lg:flex">{items}</nav>
          <div className="ml-auto flex items-center gap-1.5">
            <LanguageSwitcher />
            <ThemeToggle />
            <span className="hidden sm:block">
              <ButtonLink to="/dashboard">{t('nav.getStarted')}</ButtonLink>
            </span>
            <Button variant="ghost" className="size-11 p-0! lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? t('nav.close') : t('nav.menu')}>
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-line px-3 py-2 lg:hidden">
            {items}
            <Link to="/emergency" className="flex min-h-11 items-center px-3 text-sm text-high">{t('nav.emergency')}</Link>
            <ButtonLink to="/dashboard" className="mt-1 w-full">{t('nav.getStarted')}</ButtonLink>
          </nav>
        )}
      </div>
    </header>
  );
}
