/** Phones and tablets: the five things people need, within reach of a thumb. */
import { House, Newspaper, PenLine, ScanSearch, Siren } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { cx } from '../ui/primitives';
import { TOOLS } from './tools';

const TABS = [
  { key: 'home', to: '/', icon: House },
  { key: 'check', to: '/dashboard', icon: ScanSearch },
  { key: 'report', to: '/report-scam', icon: PenLine },
  { key: 'news', to: '/scam-dashboard', icon: Newspaper },
  { key: 'help', to: '/emergency', icon: Siren },
] as const;

export function TabBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const inTool = pathname.startsWith('/privacy-cleanup') || TOOLS.some((tool) => tool.to === pathname);
  return (
    <nav aria-label={t('home.tabs.label')} className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ key, to, icon: Icon }) => (
          <li key={key}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx('group flex min-h-14 select-none flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium', key === 'help' ? 'text-high' : isActive || (key === 'check' && inTool) ? 'text-fg' : 'text-muted')
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cx('flex h-7 w-12 items-center justify-center rounded-full transition-[scale,background-color] duration-150 ease-out group-active:scale-90 motion-reduce:group-active:scale-100', (isActive || (key === 'check' && inTool)) && 'bg-raised')}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {t(`home.tabs.${key}`)}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
