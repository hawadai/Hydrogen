import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Region, Severity, Workspace } from '../../services/cleanup';
import { cx } from '../ui/primitives';

const SEVERITY: Record<Severity, string> = {
  low: 'border-low/40 bg-low/15 text-low',
  medium: 'border-moderate/40 bg-moderate/15 text-moderate',
  high: 'border-high/40 bg-high/15 text-high',
  critical: 'border-high bg-high text-white',
};

export function SeverityBadge({ level }: { level: Severity }) {
  const { t } = useTranslation();
  return <span className={cx('inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold', SEVERITY[level])}>{t(`cleanup.severity.${level}`)}</span>;
}

const STATUS_TONE: Record<string, string> = {
  confirmed: 'border-low/40 bg-low/15 text-low',
  rejected: 'border-high/40 bg-high/15 text-high',
  failed: 'border-high/40 bg-high/15 text-high',
  follow_up: 'border-moderate/40 bg-moderate/15 text-moderate',
  awaiting_verification: 'border-moderate/40 bg-moderate/15 text-moderate',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <span className={cx('inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold', STATUS_TONE[status] ?? 'border-line bg-raised text-fg')}>{t(`cleanup.status.${status}`)}</span>;
}

export function ProgressRing({ percent }: { percent: number }) {
  const { t } = useTranslation();
  const length = 2 * Math.PI * 52;
  return (
    <div className="relative size-32 shrink-0 text-cyan" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t('cleanup.progress')}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" strokeWidth="10" />
        <motion.circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeDasharray={length} initial={{ strokeDashoffset: length }} animate={{ strokeDashoffset: length * (1 - Math.max(percent, 0.5) / 100) }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-2xl font-bold text-fg">{percent}%</span>
    </div>
  );
}

export function ExternalA({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-link underline underline-offset-4">
      {children}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

export function Chips({ categories }: { categories: string[] }) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {categories.map((c) => (
        <li key={c} className="rounded-full border border-line bg-raised px-2.5 py-0.5 text-xs">
          {t(`cleanup.categories.${c}`)}
        </li>
      ))}
    </ul>
  );
}

export function Reasons({ reasons }: { reasons: string[] }) {
  const { t } = useTranslation();
  return (
    <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
      {reasons.map((r) => (
        <li key={r}>{t(`cleanup.reasons.${r}`)}</li>
      ))}
    </ul>
  );
}

export function BreachDetails({ breaches }: { breaches: NonNullable<Workspace['session']>['breaches'] }) {
  const { t } = useTranslation();
  if (!breaches.length) return null;
  return (
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-link">{t('cleanup.breachDetails', { total: breaches.length })}</summary>
      <ul className="space-y-2">
        {breaches.map((b) => (
          <li key={b.name} className="rounded-xl border border-line bg-surface p-3">
            <p className="break-words font-semibold">
              {b.name} <span className="font-normal text-muted">{b.date}</span>
            </p>
            <p className="break-words text-muted">{b.data.length ? b.data.join(', ') : t('cleanup.noTypes')}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{t('cleanup.typesNote')}</p>
    </details>
  );
}

/** Official help for the visitor's region, offered next to fraud and identity advice. */
const RESOURCES: Record<Region, [string, string][]> = {
  NP: [['Nepal Police Cyber Bureau', 'https://cyberbureau.nepalpolice.gov.np/']],
  IN: [['National Cyber Crime Reporting Portal', 'https://cybercrime.gov.in/']],
  US: [['IdentityTheft.gov', 'https://www.identitytheft.gov/'], ['USA.gov: identity theft', 'https://www.usa.gov/identity-theft']],
  'US-CA': [['IdentityTheft.gov', 'https://www.identitytheft.gov/'], ['California Attorney General: CCPA', 'https://oag.ca.gov/privacy/ccpa']],
  EU: [['EU data protection authorities', 'https://www.edpb.europa.eu/about-edpb/our-members_en']],
  UK: [['National Cyber Security Centre', 'https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online']],
  OTHER: [['National Cyber Security Centre tips', 'https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online']],
};

export function Resources({ region }: { region: Region }) {
  return (
    <div className="flex flex-wrap gap-x-4">
      {RESOURCES[region].map(([name, url]) => (
        <ExternalA key={url} href={url}>
          {name}
        </ExternalA>
      ))}
    </div>
  );
}

/** Tabs that also work with the arrow, Home and End keys. */
export function Tabs<T extends string>({ tabs, current, label, onChange }: { tabs: readonly T[]; current: T; label: (tab: T) => string; onChange: (tab: T) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const at = tabs.indexOf(current);
    const next = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    onChange(tab);
    list.current?.querySelector<HTMLButtonElement>(`#tab-${tab}`)?.focus();
  };
  return (
    <div ref={list} role="tablist" onKeyDown={move} className="flex flex-wrap gap-x-1 border-b border-line">
      {tabs.map((tab) => (
        <button key={tab} id={`tab-${tab}`} type="button" role="tab" aria-selected={tab === current} aria-controls="tab-panel" tabIndex={tab === current ? 0 : -1} onClick={() => onChange(tab)}
          className={cx('min-h-11 shrink-0 cursor-pointer border-b-2 px-3 text-sm font-semibold', tab === current ? 'border-cyan text-fg' : 'border-transparent text-muted hover:text-fg')}>
          {label(tab)}
        </button>
      ))}
    </div>
  );
}
