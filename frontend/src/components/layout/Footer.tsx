import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo />
          <p className="text-sm text-muted">{t('brand.tagline')}</p>
        </div>
        <nav className="flex flex-wrap gap-x-5 text-sm text-muted">
          {(['about', 'emergency', 'report', 'settings'] as const).map((key) => (
            <Link key={key} className="flex min-h-11 items-center hover:text-fg" to={key === 'report' ? '/report-scam' : `/${key}`}>
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
