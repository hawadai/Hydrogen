import { motion } from 'framer-motion';
import { Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import { reveal } from '../../animations';
import { SkeletonLoader } from '../ui/feedback';
import { Footer } from './Footer';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { TopNav } from './TopNav';

export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">
      {t('nav.skip')}
    </a>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <TopNav />
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
        <Sidebar />
        <main id="main" className="min-w-0 flex-1">
          <motion.div key={pathname} variants={reveal} initial="hidden" animate="show">
            <Suspense fallback={<SkeletonLoader lines={6} />}>
              <Outlet />
            </Suspense>
          </motion.div>
        </main>
      </div>
      <Footer />
      <TabBar />
    </div>
  );
}
