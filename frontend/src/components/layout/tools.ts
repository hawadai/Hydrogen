import { DatabaseZap, Link as LinkIcon, Mail, MessageSquare, Phone, QrCode, ScanEye } from 'lucide-react';

/** The seven tools, shared by the landing page, dashboard and sidebar. */
export const TOOLS = [
  { key: 'link', to: '/link-scanner', icon: LinkIcon, tint: 'bg-electric/15 text-link' },
  { key: 'media', to: '/media-detector', icon: ScanEye, tint: 'bg-violet-500/15 text-violet-500' },
  { key: 'phone', to: '/phone-checker', icon: Phone, tint: 'bg-low/15 text-low' },
  { key: 'email', to: '/email-scanner', icon: Mail, tint: 'bg-moderate/15 text-moderate' },
  { key: 'message', to: '/message-scanner', icon: MessageSquare, tint: 'bg-cyan/15 text-cyan' },
  { key: 'qr', to: '/qr-scanner', icon: QrCode, tint: 'bg-pink-500/15 text-pink-500' },
  { key: 'breach', to: '/breach-check', icon: DatabaseZap, tint: 'bg-high/15 text-high' },
] as const;
