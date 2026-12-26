/** One quiet navigation bar for every page: four links, search, language, theme and a More menu. */
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Menu, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { EASE_OUT } from '../../animations';
import { Button, ButtonLink, cx } from '../ui/primitives';
import { LanguageSwitcher, ThemeToggle } from '../ui/toggles';
import { Logo } from './Logo';
import { SearchDialog } from './SearchDialog';
import { useMenu } from './tools';

const MAIN = [
  { key: 'home', to: '/' },
  { key: 'dashboard', to: '/scam-dashboard' },
  { key: 'learn', to: '/academy' },
] as const;

export function TopNav() {
  const { t } = useTranslation();
  const { pathname, hash } = useLocation();
  const items = useMenu();
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenu(false);
    setMore(false);
    setSearch(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!menu && !more) return;
    const close = () => {
      setMenu(false);
      setMore(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: PointerEvent) => !bar.current?.contains(e.target as Node) && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [menu, more]);

  const link = ({ isActive }: { isActive: boolean }) =>
    cx('relative flex min-h-11 items-center rounded-full px-3 text-sm font-medium transition-colors', isActive ? 'text-fg after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:rounded-full after:bg-electric' : 'text-muted hover:text-fg');

  return (
    <header ref={bar} className="fixed inset-x-0 top-0 z-30 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className={cx('mx-auto rounded-3xl border transition-colors duration-300', pathname === '/' ? 'max-w-[1340px]' : 'max-w-7xl', menu ? 'border-line bg-card shadow-2xl' : scrolled ? 'glass' : 'border-transparent')}>
        <div className="flex items-center gap-1 px-2 py-1 sm:gap-2 sm:px-3">
          <Logo />
          <nav aria-label={t('site.nav.main')} className="ml-4 hidden items-center lg:flex">
            {MAIN.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={link}>{t(`site.nav.${item.key}`)}</NavLink>
            ))}
            <div className="relative">
              <button type="button" aria-expanded={more} aria-controls="more-menu" onClick={() => setMore(!more)} className="flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-medium text-muted hover:text-fg">
                {t('site.nav.more')}
                <ChevronDown className={cx('size-4 transition-transform duration-200 ease-out', more && 'rotate-180')} aria-hidden />
              </button>
              <AnimatePresence>
                {more && (
                  <motion.ul id="more-menu" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }} transition={{ duration: 0.18, ease: EASE_OUT }} className="absolute left-0 origin-top-left top-full mt-2 w-60 rounded-2xl border border-line bg-card p-2 shadow-2xl">
                    {items.map(({ key, to, icon: Icon }) => (
                      <li key={to}>
                        <NavLink to={to} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm', isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-raised hover:text-fg')}>
                          <Icon className="size-4 shrink-0" aria-hidden />
                          {t(`nav.${key}`)}
                        </NavLink>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" className="size-11 p-0!" onClick={() => { setMenu(false); setMore(false); setSearch(true); }} aria-label={t('site.nav.search')} title={t('site.nav.search')}>
              <Search className="size-5" aria-hidden />
            </Button>
            <LanguageSwitcher />
            <span className="hidden sm:block">
              <ThemeToggle />
            </span>
            <span className="hidden lg:block">
              <ButtonLink to="/report-scam" variant="secondary" className="whitespace-nowrap">{t('site.nav.report')}</ButtonLink>
            </span>
            <Button variant="ghost" className="size-11 p-0! lg:hidden" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="mobile-menu" aria-label={menu ? t('nav.close') : t('nav.menu')}>
              {menu ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
            </Button>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {menu && (
            <motion.nav id="mobile-menu" aria-label={t('site.nav.main')} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: 0.16, ease: EASE_OUT } }} transition={{ duration: 0.24, ease: EASE_OUT }} className="overflow-hidden lg:hidden">
              <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain border-t border-line p-3">
                <ul>
                  {MAIN.map((item) => (
                    <li key={item.to}>
                      <Link to={item.to} className="flex min-h-12 items-center rounded-xl px-3 text-base font-medium hover:bg-raised">{t(`site.nav.${item.key}`)}</Link>
                    </li>
                  ))}
                </ul>
                <ul className="mt-2 grid grid-cols-2 gap-x-2 border-t border-line pt-2">
                  {items.map(({ key, to, icon: Icon }) => (
                    <li key={to}>
                      <NavLink to={to} className={({ isActive }) => cx('flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm hover:bg-raised hover:text-fg', isActive ? 'bg-raised text-fg' : 'text-muted')}>
                        <Icon className="size-4 shrink-0" aria-hidden />
                        {t(`nav.${key}`)}
                      </NavLink>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                  <ButtonLink to="/report-scam" className="flex-1">{t('site.nav.report')}</ButtonLink>
                  <span className="sm:hidden">
                    <ThemeToggle />
                  </span>
                </div>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
      {search && <SearchDialog onClose={() => setSearch(false)} />}
    </header>
  );
}
