import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { SkeletonLoader } from '../components/ui/feedback';
import { PaidCleanup } from '../components/plans/PlanParts';
import Landing from '../pages/Landing';

// Heavy libraries (charts, QR decoding) load only with the pages that use them.
const Dashboard = lazy(() => import('../pages/Dashboard'));
const ScreenshotChecker = lazy(() => import('../pages/ScreenshotChecker'));
const PhotoPrivacy = lazy(() => import('../pages/PhotoPrivacy'));
const LinkScanner = lazy(() => import('../pages/LinkScanner'));
const QrScanner = lazy(() => import('../pages/QrScanner'));
const BreachCheck = lazy(() => import('../pages/BreachCheck'));
const PrivacyCleanup = lazy(() => import('../pages/PrivacyCleanup'));
const CleanupWizard = lazy(() => import('../pages/CleanupWizard'));
const Plans = lazy(() => import('../pages/Plans'));
const Reports = lazy(() => import('../pages/Reports'));
const ReportScam = lazy(() => import('../pages/ReportScam'));
const Emergency = lazy(() => import('../pages/Emergency'));
const Academy = lazy(() => import('../pages/Academy'));
const ScamDashboard = lazy(() => import('../pages/ScamDashboard'));
const Admin = lazy(() => import('../pages/Admin'));
const Desk = lazy(() => import('../pages/Desk'));
const History = lazy(() => import('../pages/History'));
const Settings = lazy(() => import('../pages/Settings'));
const About = lazy(() => import('../pages/About'));
const Legal = lazy(() => import('../pages/Legal'));
const Contact = lazy(() => import('../pages/Contact'));

export function AppRoutes() {
  return (
    <Suspense fallback={<SkeletonLoader className="p-8" lines={6} />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        {/* Looks like a site of its own, so it is outside the layout. Linked from the admin area only. */}
        <Route path="/demo-desk" element={<Desk />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          {/* Switched off for now. The pages are still in ../pages; restore them here and in layout/tools.ts. */}
          <Route path="/media-detector" element={<Navigate to="/dashboard" replace />} />
          <Route path="/email-scanner" element={<Navigate to="/dashboard" replace />} />
          <Route path="/phone-checker" element={<Navigate to="/dashboard" replace />} />
          <Route path="/screenshot-checker" element={<ScreenshotChecker />} />
          <Route path="/message-scanner" element={<Navigate to="/screenshot-checker" replace />} />
          <Route path="/photo-privacy" element={<PhotoPrivacy />} />
          <Route path="/link-scanner" element={<LinkScanner />} />
          <Route path="/qr-scanner" element={<QrScanner />} />
          <Route path="/breach-check" element={<BreachCheck />} />
          <Route path="/privacy-cleanup" element={<PaidCleanup><PrivacyCleanup /></PaidCleanup>} />
          <Route path="/privacy-cleanup/start" element={<PaidCleanup><CleanupWizard /></PaidCleanup>} />
          <Route path="/plans/:step?" element={<Plans />} />
          <Route path="/scam-dashboard" element={<ScamDashboard />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/report-scam" element={<ReportScam />} />
          <Route path="/emergency" element={<Emergency />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Legal doc="privacy" />} />
          <Route path="/terms" element={<Legal doc="terms" />} />
          <Route path="/contact" element={<Contact />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
