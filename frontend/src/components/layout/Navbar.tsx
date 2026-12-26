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
    '/dashboard': 'dashboard', '/link-scanner': 'link', '/media-detector': 'media', '/phone-checker': 'phone',
    '/email-scanner': 'email', '/message-scanner': 'message', '/qr-scanner': 'qr', '/breach-check': 'breach', '/reports': 'reports',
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

/** Public navigation on the landing page. */
export function LandingNav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/', label: t('nav.home') },
    { to: '/#tools', label: t('nav.tools') },
    { to: '/academy', label: t('nav.academy') },
    { to: '/reports', label: t('nav.community') },
  ];
  const items = links.map((l) => (
    <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:text-fg">
      {l.label}
    </Link>
  ));
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2">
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
        <nav className="border-t border-line px-4 py-2 lg:hidden">
          {items}
          <ButtonLink to="/dashboard" className="mt-1 w-full">
            {t('nav.getStarted')}
          </ButtonLink>
        </nav>
      )}
    </header>
  );
}
