import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { SkeletonLoader } from '../components/ui/feedback';
import Landing from '../pages/Landing';

// Heavy libraries (charts, QR decoding) load only with the pages that use them.
const Dashboard = lazy(() => import('../pages/Dashboard'));
const LinkScanner = lazy(() => import('../pages/LinkScanner'));
const MediaDetector = lazy(() => import('../pages/MediaDetector'));
const PhoneChecker = lazy(() => import('../pages/PhoneChecker'));
const EmailScanner = lazy(() => import('../pages/EmailScanner'));
const MessageScanner = lazy(() => import('../pages/MessageScanner'));
const QrScanner = lazy(() => import('../pages/QrScanner'));
const BreachCheck = lazy(() => import('../pages/BreachCheck'));
const Reports = lazy(() => import('../pages/Reports'));
const ReportScam = lazy(() => import('../pages/ReportScam'));
const Emergency = lazy(() => import('../pages/Emergency'));
const Academy = lazy(() => import('../pages/Academy'));
const History = lazy(() => import('../pages/History'));
const Settings = lazy(() => import('../pages/Settings'));
const About = lazy(() => import('../pages/About'));

export function AppRoutes() {
  return (
    <Suspense fallback={<SkeletonLoader className="p-8" lines={6} />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/link-scanner" element={<LinkScanner />} />
          <Route path="/media-detector" element={<MediaDetector />} />
          <Route path="/phone-checker" element={<PhoneChecker />} />
          <Route path="/email-scanner" element={<EmailScanner />} />
          <Route path="/message-scanner" element={<MessageScanner />} />
          <Route path="/qr-scanner" element={<QrScanner />} />
          <Route path="/breach-check" element={<BreachCheck />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/report-scam" element={<ReportScam />} />
          <Route path="/emergency" element={<Emergency />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
