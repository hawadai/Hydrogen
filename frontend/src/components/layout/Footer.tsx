import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { LanguageSwitcher } from '../ui/toggles';
import { Logo } from './Logo';

export function Footer() {
  const { t } = useTranslation();
  const { health } = useApp();
  const links = [
    ['/', t('site.nav.home')],
    ['/scam-dashboard', t('site.nav.dashboard')],
    ['/academy', t('site.nav.learn')],
    ['/report-scam', t('site.nav.report')],
    ['/contact#official', t('site.footer.resources')],
    ['/privacy', t('site.footer.privacy')],
    ['/terms', t('site.footer.terms')],
    ['/contact', t('site.footer.contact')],
  ];
  return (
    <footer className="relative overflow-hidden border-t border-line pb-20 lg:pb-0">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(40rem 16rem at 20% 0%, var(--glow-1), transparent 70%), radial-gradient(36rem 14rem at 85% 100%, var(--glow-2), transparent 70%)' }} />
      <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Logo />
            <p className="mt-1 max-w-sm text-sm text-muted">{t('site.footer.mission')}</p>
          </div>
          <LanguageSwitcher />
        </div>
        <nav aria-label={t('site.footer.links')} className="mt-6 flex flex-wrap gap-x-6">
          {links.map(([to, label]) => (
            <Link key={to} to={to} className="flex min-h-11 items-center text-sm text-muted hover:text-fg">{label}</Link>
          ))}
        </nav>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-xs text-muted">
          <p className="max-w-xl">{t('site.footer.disclaimer')}</p>
          <p className="flex items-center gap-2" role="status">
            <span aria-hidden className={`size-1.5 rounded-full ${health ? 'bg-low' : 'bg-unknown'}`} />
            {health ? t('site.footer.online') : t('site.footer.unreachable')}
          </p>
        </div>
      </div>
    </footer>
  );
}
