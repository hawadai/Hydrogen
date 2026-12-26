import { DatabaseZap, Link as LinkIcon, QrCode, ScanText } from 'lucide-react';

/** The tools, shared by the landing page, dashboard and sidebar. */
export const TOOLS = [
  { key: 'screenshot', to: '/screenshot-checker', icon: ScanText, tint: 'border border-line bg-raised text-link' },
  { key: 'link', to: '/link-scanner', icon: LinkIcon, tint: 'border border-line bg-raised text-link' },
  { key: 'qr', to: '/qr-scanner', icon: QrCode, tint: 'border border-line bg-raised text-link' },
  { key: 'breach', to: '/breach-check', icon: DatabaseZap, tint: 'border border-line bg-raised text-link' },
] as const;
