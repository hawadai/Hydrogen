import { Link2, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import type { Meta } from '../../services/scam';
import { PROVINCES } from '../../types/api';
import { Button, Input, Select } from '../ui/primitives';
import { Chip } from './shared';

export const FILTER_KEYS = ['range', 'start', 'end', 'category', 'province', 'platform', 'brand', 'risk', 'status', 'source', 'language', 'loss_min', 'loss_max', 'q'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type FilterValues = Record<FilterKey, string>;

const PLATFORMS = ['sms', 'phone_call', 'whatsapp', 'viber', 'messenger', 'facebook', 'instagram', 'tiktok', 'telegram', 'email', 'website', 'esewa', 'khalti', 'bank_app', 'other'];

export function Filters({ meta, values, onChange, onReset }: { meta: Meta; values: FilterValues; onChange: (key: FilterKey, value: string) => void; onReset: () => void }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [q, setQ] = useState(values.q);
  useEffect(() => setQ(values.q), [values.q]);
  useEffect(() => {
    if (q === values.q) return;
    const timer = window.setTimeout(() => onChange('q', q), 400);
    return () => window.clearTimeout(timer);
  }, [q, values.q, onChange]);

  const select = (key: FilterKey, label: string, options: { value: string; label: string }[]) => (
    <Select label={label} value={values[key]} onChange={(e) => onChange(key, e.target.value)} options={[{ value: '', label: t('scam.filters.all') }, ...options]} />
  );
  const range = values.range || '30d';
  const extra = ['platform', 'brand', 'risk', 'status', 'source', 'language', 'loss_min', 'loss_max'].some((k) => values[k as FilterKey]);

  return (
    <search className="block rounded-2xl border border-line bg-card p-4" aria-label={t('scam.filters.title')}>
      <div role="group" aria-label={t('scam.filters.range')} className="flex flex-wrap gap-1.5">
        {['today', '7d', '30d', '90d', '12m', 'all', 'custom'].map((r) => <Chip key={r} active={range === r} onClick={() => onChange('range', r)}>{t(`scam.ranges.${r}`)}</Chip>)}
      </div>
      {range === 'custom' && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input label={t('scam.filters.from')} type="date" value={values.start} onChange={(e) => onChange('start', e.target.value)} />
          <Input label={t('scam.filters.to')} type="date" value={values.end} onChange={(e) => onChange('end', e.target.value)} />
        </div>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {select('category', t('scam.filters.category'), meta.categories.map((c) => ({ value: c.slug, label: c.name })))}
        {select('province', t('scam.filters.province'), PROVINCES.map((p) => ({ value: p, label: t(`provinces.${p}`) })))}
        <div className="relative">
          <Input label={t('scam.filters.search')} type="search" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />
          <Search className="pointer-events-none absolute bottom-3.5 right-3 size-4 text-muted" aria-hidden />
        </div>
      </div>
      <details className="mt-2" open={extra || undefined}>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-muted">{t('scam.filters.more')}</summary>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {select('platform', t('scam.filters.platform'), PLATFORMS.map((p) => ({ value: p, label: t(`scam.platforms.${p}`) })))}
          {select('brand', t('scam.filters.brand'), meta.brands.map((b) => ({ value: b.slug, label: b.name })))}
          {select('risk', t('scam.filters.risk'), ['critical', 'high', 'medium', 'low'].map((v) => ({ value: v, label: t(`scam.risks.${v}`) })))}
          {select('status', t('scam.filters.status'), ['unverified', 'under_review', 'verified', 'archived'].map((v) => ({ value: v, label: t(`scam.statuses.${v}`) })))}
          {select('source', t('scam.filters.source'), ['community', 'import'].map((v) => ({ value: v, label: t(`scam.sourceTypes.${v}`) })))}
          {select('language', t('scam.filters.language'), ['en', 'ne', 'rn'].map((v) => ({ value: v, label: t(`scam.languages.${v}`) })))}
          <Input label={t('scam.filters.lossMin')} type="number" min={0} inputMode="numeric" value={values.loss_min} onChange={(e) => onChange('loss_min', e.target.value.replace(/\D/g, '').slice(0, 9))} />
          <Input label={t('scam.filters.lossMax')} type="number" min={0} inputMode="numeric" value={values.loss_max} onChange={(e) => onChange('loss_max', e.target.value.replace(/\D/g, '').slice(0, 9))} />
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={onReset}><RotateCcw className="size-4" aria-hidden />{t('scam.filters.reset')}</Button>
        <Button variant="ghost" onClick={() => navigator.clipboard.writeText(location.href).then(() => toast(t('scam.filters.copied')))}>
          <Link2 className="size-4" aria-hidden />{t('scam.filters.share')}
        </Button>
      </div>
    </search>
  );
}
