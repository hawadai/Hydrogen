/** The tools and account pages, always to hand on wide screens. Phones use the menu in the top bar instead. */
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { cx } from '../ui/primitives';
import { useMenu } from './tools';

export function Sidebar() {
  const { t } = useTranslation();
  const menu = useMenu();
  return (
    <aside className="hidden w-60 shrink-0 lg:block">
      <nav aria-label={t('site.nav.tools')} className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain glass rounded-2xl p-2">
        <ul>
          {menu.map(({ key, to, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cx(
                    'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm',
                    key === 'emergency' ? cx('text-high hover:bg-high/10', isActive && 'bg-high/10 font-medium') : isActive ? 'bg-raised font-medium text-fg' : 'text-muted hover:bg-raised hover:text-fg',
                  )
                }
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {t(`nav.${key}`)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
