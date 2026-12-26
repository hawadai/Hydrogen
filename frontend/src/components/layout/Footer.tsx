import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Logo } from './Logo';

const COLUMNS = [
  { key: 'check', links: [['link', '/link-scanner'], ['screenshot', '/screenshot-checker'], ['qr', '/qr-scanner'], ['breach', '/breach-check']] },
  { key: 'learn', links: [['scams', '/scam-dashboard'], ['academy', '/academy'], ['reports', '/reports']] },
  { key: 'act', links: [['report', '/report-scam'], ['emergency', '/emergency'], ['cleanup', '/privacy-cleanup']] },
  { key: 'company', links: [['about', '/about'], ['settings', '/settings']] },
] as const;

export function Footer() {
  const { t } = useTranslation();
  const { health } = useApp();
  return (
    <footer className="border-t border-line bg-surface pb-16 lg:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-2 max-w-xs text-sm text-muted">{t('brand.tagline')}</p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.key} aria-label={t(`home.footer.${column.key}`)}>
            <p className="text-sm font-semibold">{t(`home.footer.${column.key}`)}</p>
            <ul className="mt-1">
              {column.links.map(([label, to]) => (
                <li key={to}>
                  <Link to={to} className="flex min-h-10 items-center text-sm text-muted transition-colors hover:text-fg">{t(`nav.${label}`)}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-4">
        <p className="mono-label">{t('home.footer.independent')}</p>
        <p className="mono-label flex items-center gap-2" role="status">
          <span aria-hidden className={`size-1.5 rounded-full ${health ? 'bg-low' : 'bg-unknown'}`} />
          {health ? t('home.footer.online') : t('home.footer.unreachable')}
        </p>
      </div>
    </footer>
  );
}
