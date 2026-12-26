import { DatabaseZap, Flag, History, Info, LayoutGrid, Link as LinkIcon, QrCode, ScanText, Settings, Siren, Sparkles } from 'lucide-react';

/** The tools, shared by the dashboard, menus and search. */
export const TOOLS = [
  { key: 'screenshot', to: '/screenshot-checker', icon: ScanText, tint: 'border border-line bg-raised text-link' },
  { key: 'link', to: '/link-scanner', icon: LinkIcon, tint: 'border border-line bg-raised text-link' },
  { key: 'qr', to: '/qr-scanner', icon: QrCode, tint: 'border border-line bg-raised text-link' },
  { key: 'breach', to: '/breach-check', icon: DatabaseZap, tint: 'border border-line bg-raised text-link' },
] as const;

/** Everything that is not one of the main links. */
export const MORE = [
  { key: 'dashboard', to: '/dashboard', icon: LayoutGrid },
  ...TOOLS,
  { key: 'cleanup', to: '/privacy-cleanup', icon: Sparkles },
  { key: 'reports', to: '/reports', icon: Flag },
  { key: 'emergency', to: '/emergency', icon: Siren },
  { key: 'history', to: '/history', icon: History },
  { key: 'settings', to: '/settings', icon: Settings },
  { key: 'about', to: '/about', icon: Info },
] as const;
