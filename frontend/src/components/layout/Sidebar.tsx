import { Activity, Flag, GraduationCap, History, Info, LayoutDashboard, Settings, Siren, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { cx } from '../ui/primitives';
import { Logo } from './Logo';
import { TOOLS } from './tools';

const LINKS = [
  { key: 'dashboard', to: '/dashboard', icon: LayoutDashboard },
  { key: 'scams', to: '/scam-dashboard', icon: Activity },
  ...TOOLS,
  { key: 'cleanup', to: '/privacy-cleanup', icon: Sparkles },
  { key: 'reports', to: '/reports', icon: Flag },
  { key: 'academy', to: '/academy', icon: GraduationCap },
  { key: 'history', to: '/history', icon: History },
  { key: 'settings', to: '/settings', icon: Settings },
  { key: 'about', to: '/about', icon: Info },
] as const;

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <Logo />
      <nav className="flex-1 space-y-0.5">
        {LINKS.map(({ key, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium', isActive ? 'bg-raised text-fg shadow-[inset_2px_0_0_var(--accent)]' : 'text-muted hover:bg-raised hover:text-fg')
            }
          >
            <Icon className="size-4.5 shrink-0" aria-hidden />
            {t(`nav.${key}`)}
          </NavLink>
        ))}
      </nav>
      <NavLink to="/emergency" onClick={onNavigate} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-high/50 bg-high/10 px-3 text-sm font-semibold text-high hover:bg-high/20">
        <Siren className="size-5 shrink-0" aria-hidden />
        {t('nav.emergency')}
      </NavLink>
    </div>
  );
}
