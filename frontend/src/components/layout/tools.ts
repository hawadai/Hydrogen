import { createLucideIcon, DatabaseZap, Flag, Gem, History, Info, LayoutGrid, Link as LinkIcon, QrCode, ScanText, Settings, Siren, Sparkles, UserCog } from 'lucide-react';
import { useStaff } from '../../services/admin';

/** A picture inside scan corners: Lucide has both parts but not together. */
export const ScanImage = createLucideIcon('ScanImage', [
  ['path', { d: 'M3 7V5a2 2 0 0 1 2-2h2', key: 'tl' }],
  ['path', { d: 'M17 3h2a2 2 0 0 1 2 2v2', key: 'tr' }],
  ['path', { d: 'M21 17v2a2 2 0 0 1-2 2h-2', key: 'br' }],
  ['path', { d: 'M7 21H5a2 2 0 0 1-2-2v-2', key: 'bl' }],
  ['circle', { cx: '9', cy: '9', r: '1.25', key: 'sun' }],
  ['path', { d: 'm7 16 3-3 2 2 2.5-3 2.5 3', key: 'hill' }],
]);

/** The tools, shared by the dashboard, menus and search. */
export const TOOLS = [
  { key: 'screenshot', to: '/screenshot-checker', icon: ScanText, tint: 'border border-line bg-raised text-link' },
  { key: 'photo', to: '/photo-privacy', icon: ScanImage, tint: 'border border-line bg-raised text-link' },
  { key: 'link', to: '/link-scanner', icon: LinkIcon, tint: 'border border-line bg-raised text-link' },
  { key: 'qr', to: '/qr-scanner', icon: QrCode, tint: 'border border-line bg-raised text-link' },
  { key: 'breach', to: '/breach-check', icon: DatabaseZap, tint: 'border border-line bg-raised text-link' },
] as const;

/** Everything that is not one of the main links. */
export const MORE = [
  { key: 'dashboard', to: '/dashboard', icon: LayoutGrid },
  ...TOOLS,
  { key: 'cleanup', to: '/privacy-cleanup', icon: Sparkles },
  { key: 'plans', to: '/plans', icon: Gem },
  { key: 'reports', to: '/reports', icon: Flag },
  { key: 'emergency', to: '/emergency', icon: Siren },
  { key: 'history', to: '/history', icon: History },
  { key: 'settings', to: '/settings', icon: Settings },
  { key: 'about', to: '/about', icon: Info },
] as const;

const STAFF = [{ key: 'admin', to: '/admin', icon: UserCog }, ...MORE] as const;
/** The menu, with the admin area first for signed-in staff. */
export const useMenu = () => (useStaff() ? STAFF : MORE);
