import { AnimatePresence, motion } from 'framer-motion';
import { Siren } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { reveal } from '../../animations';
import { SkeletonLoader } from '../ui/feedback';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-white">
        {t('nav.skip')}
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.button type="button" aria-label={t('nav.close')} onClick={() => setOpen(false)} className="absolute inset-0 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.22 }}>
              <Sidebar onNavigate={() => setOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      <Navbar onMenu={() => setOpen(true)} />
      <main id="main" className="mx-auto max-w-6xl px-3 py-6 pb-24 sm:px-6">
        <motion.div key={pathname} variants={reveal} initial="hidden" animate="show">
          <Suspense fallback={<SkeletonLoader lines={6} />}>
            <Outlet />
          </Suspense>
        </motion.div>
      </main>
      {pathname !== '/emergency' && (
        <Link to="/emergency" aria-label={t('nav.emergency')} className="fixed bottom-4 right-4 z-20 flex size-14 items-center justify-center rounded-full border border-high bg-card text-high shadow-lg lg:hidden">
          <Siren className="size-6" />
        </Link>
      )}
    </div>
  );
}
