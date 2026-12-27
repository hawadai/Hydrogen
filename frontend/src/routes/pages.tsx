/** Every page's code is a separate download. It is fetched early when someone is about to open the page. */
import { lazy, useState, type ComponentType } from 'react';

type Page = ComponentType<{ doc?: 'privacy' | 'terms' }>;

function page(load: () => Promise<{ default: ComponentType<never> }>) {
  let ready: Page | undefined;
  const fetchPage = () => load().then((m) => ({ default: (ready = m.default as Page) }));
  const Waiting = lazy(fetchPage);
  function Opened(props: { doc?: 'privacy' | 'terms' }) {
    // chosen once per visit: a page that is already here opens without the grey loading lines
    const [Shown] = useState<Page>(() => ready ?? Waiting);
    return <Shown {...props} />;
  }
  return Object.assign(Opened, { fetch: () => void (ready ?? fetchPage().catch(() => undefined)) });
}

// vite.config.ts reads this list, so keep one page a line
export const PAGES = {
  '/dashboard': page(() => import('../pages/Dashboard')),
  '/screenshot-checker': page(() => import('../pages/ScreenshotChecker')),
  '/photo-privacy': page(() => import('../pages/PhotoPrivacy')),
  '/link-scanner': page(() => import('../pages/LinkScanner')),
  '/qr-scanner': page(() => import('../pages/QrScanner')),
  '/breach-check': page(() => import('../pages/BreachCheck')),
  '/privacy-cleanup': page(() => import('../pages/PrivacyCleanup')),
  '/privacy-cleanup/start': page(() => import('../pages/CleanupWizard')),
  '/plans': page(() => import('../pages/Plans')),
  '/reports': page(() => import('../pages/Reports')),
  '/report-scam': page(() => import('../pages/ReportScam')),
  '/emergency': page(() => import('../pages/Emergency')),
  '/academy': page(() => import('../pages/Academy')),
  '/scam-dashboard': page(() => import('../pages/ScamDashboard')),
  '/admin': page(() => import('../pages/Admin')),
  '/demo-desk': page(() => import('../pages/Desk')),
  '/history': page(() => import('../pages/History')),
  '/settings': page(() => import('../pages/Settings')),
  '/about': page(() => import('../pages/About')),
  '/privacy': page(() => import('../pages/Legal')),
  '/terms': page(() => import('../pages/Legal')),
  '/contact': page(() => import('../pages/Contact')),
};

const saving = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Pointing at a link, or putting a finger on it, starts its page's download. */
export function watchLinks() {
  const about = (event: Event) => {
    const path = (event.target as Element | null)?.closest?.('a[href^="/"]')?.getAttribute('href')?.split(/[?#]/)[0];
    if (path && path in PAGES) PAGES[path as keyof typeof PAGES].fetch();
  };
  document.addEventListener('pointerover', about, { passive: true });
  document.addEventListener('pointerdown', about, { passive: true });
  document.addEventListener('focusin', about);
  // the places most people go next, once this page is finished
  const soon = window.setTimeout(() => {
    if (!saving()) (['/dashboard', '/link-scanner', '/report-scam', '/emergency'] as const).forEach((path) => PAGES[path].fetch());
  }, 3500);
  return () => {
    window.clearTimeout(soon);
    document.removeEventListener('pointerover', about);
    document.removeEventListener('pointerdown', about);
    document.removeEventListener('focusin', about);
  };
}
