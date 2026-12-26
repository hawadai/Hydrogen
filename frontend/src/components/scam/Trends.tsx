import { ChartColumn } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardData } from '../../services/scam';
import { bucketLabel, number, rupees } from '../../utils/format';
import { EmptyState } from '../ui/feedback';
import { Chip, Section } from './shared';

const tooltip = { contentStyle: { background: 'var(--glass-solid)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--fg)' }, itemStyle: { color: 'var(--fg)' } };
const axis = { fill: 'var(--muted)', fontSize: 12 };
const SLICES = ['var(--cat1)', 'var(--cat2)', 'var(--cat3)', 'var(--cat4)', 'var(--cat5)', 'var(--unknown)'];

function Figure({ title, head, rows, children }: { title: string; head: string[]; rows: (string | number)[][]; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 font-semibold">{title}</figcaption>
      {children}
      <details className="mt-1 text-sm">
        <summary className="min-h-11 cursor-pointer py-2 text-muted">{t('scam.trends.table')}</summary>
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line">{head.map((h) => <th key={h} className="py-1 pr-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row[0])} className="border-b border-line/60">
                  {row.map((cell, i) => <td key={i} className="py-1 pr-2 tabular-nums">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <ul className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: color }} />
          {label}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  data: DashboardData;
  bucket: string;
  onBucket: (bucket: string) => void;
  categoryName: (slug: string) => string;
}

export function Trends({ data, bucket, onBucket, categoryName }: Props) {
  const { t } = useTranslation();
  const series = data.series.map((p) => ({ ...p, label: bucketLabel(p.date) }));
  const top = data.categories.slice(0, 5).map((c) => ({ name: categoryName(c.key), count: c.count }));
  const rest = data.categories.slice(5).reduce((sum, c) => sum + c.count, 0);
  if (rest) top.push({ name: t('scam.trends.others'), count: rest });
  const shareTotal = top.reduce((sum, s) => sum + s.count, 0);
  const platforms = data.platforms.slice(0, 8).map((p) => ({ name: t(`scam.platforms.${p.key}`), count: p.count }));
  const empty = !data.cards?.total;
  const loss = series.some((p) => p.loss > 0);
  const verified = t('scam.statuses.verified');
  const unconfirmed = t('scam.statuses.unconfirmed');

  return (
    <Section
      id="trends"
      title={t('scam.trends.title')}
      actions={
        <div role="group" aria-label={t('scam.trends.bucket')} className="flex flex-wrap gap-1">
          {['day', 'week', 'month', 'year'].map((b) => (
            <Chip key={b} active={(bucket || data.range.bucket) === b} onClick={() => onBucket(b)}>{t(`scam.trends.${b}`)}</Chip>
          ))}
        </div>
      }
    >
      {empty ? (
        <EmptyState icon={ChartColumn} title={t('scam.empty.title')} text={t('scam.trends.noChart')} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.restricted ? (
            <p className="text-sm text-muted lg:col-span-2">{t('scam.trends.restricted')}</p>
          ) : (
            <>
              <Figure title={t('scam.trends.activity')} head={[t('scam.trends.period'), t('scam.trends.reports')]} rows={series.filter((p) => p.count).map((p) => [p.label, number(p.count)])}>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={series} margin={{ left: -24, right: 8, top: 8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={28} />
                    <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
                    <Tooltip {...tooltip} />
                    <Line type="linear" dataKey="count" name={t('scam.trends.reports')} stroke="var(--chart)" strokeWidth={2} dot={series.length < 2} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </Figure>
              <Figure title={t('scam.trends.verifiedSplit')} head={[t('scam.trends.period'), verified, unconfirmed]} rows={series.filter((p) => p.count).map((p) => [p.label, number(p.verified), number(p.unconfirmed)])}>
                <Legend items={[[verified, 'var(--low)'], [unconfirmed, 'var(--unknown)']]} />
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={series} margin={{ left: -24, right: 8, top: 8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={28} />
                    <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
                    <Tooltip {...tooltip} cursor={{ fill: 'var(--raised)' }} />
                    <Bar dataKey="verified" name={verified} stackId="s" fill="var(--low)" maxBarSize={24} stroke="var(--card)" />
                    <Bar dataKey="unconfirmed" name={unconfirmed} stackId="s" fill="var(--unknown)" maxBarSize={24} stroke="var(--card)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Figure>
              {loss && (
                <Figure title={t('scam.trends.loss')} head={[t('scam.trends.period'), t('scam.trends.amount')]} rows={series.filter((p) => p.loss).map((p) => [p.label, rupees(p.loss)])}>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={series} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                      <CartesianGrid stroke="var(--line)" vertical={false} />
                      <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={28} />
                      <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: number) => new Intl.NumberFormat('en', { notation: 'compact' }).format(v)} />
                      <Tooltip {...tooltip} formatter={(v) => rupees(Number(v))} />
                      <Line type="linear" dataKey="loss" name={t('scam.cards.loss')} stroke="var(--high)" strokeWidth={2} dot={series.length < 2} />
                    </LineChart>
                  </ResponsiveContainer>
                </Figure>
              )}
            </>
          )}
          {top.length > 0 && (
            <Figure title={t('scam.trends.share')} head={[t('scam.filters.category'), t('scam.trends.reports'), '%']} rows={top.map((s) => [s.name, number(s.count), number(Math.round((s.count * 100) / shareTotal))])}>
              <div className="flex flex-col items-center gap-3 sm:flex-row">
                <div className="h-48 w-48 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={top} dataKey="count" nameKey="name" innerRadius="58%" outerRadius="95%" stroke="var(--card)" strokeWidth={2}>
                        {top.map((s, i) => <Cell key={s.name} fill={s.name === t('scam.trends.others') ? SLICES[5] : SLICES[i]} />)}
                      </Pie>
                      <Tooltip {...tooltip} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-0 space-y-1 text-sm">
                  {top.map((s, i) => (
                    <li key={s.name} className="flex items-center gap-2">
                      <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: s.name === t('scam.trends.others') ? SLICES[5] : SLICES[i] }} />
                      <span className="min-w-0">{s.name}</span>
                      <span className="ml-auto pl-2 tabular-nums text-muted">{number(Math.round((s.count * 100) / shareTotal))}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Figure>
          )}
          {platforms.length > 0 && (
            <Figure title={t('scam.trends.platforms')} head={[t('scam.filters.platform'), t('scam.trends.reports')]} rows={platforms.map((p) => [p.name, number(p.count)])}>
              <ResponsiveContainer width="100%" height={platforms.length * 32 + 12}>
                <BarChart data={platforms} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={96} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} interval={0} />
                  <Tooltip {...tooltip} cursor={{ fill: 'var(--raised)' }} />
                  <Bar dataKey="count" name={t('scam.trends.reports')} fill="var(--chart)" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </Figure>
          )}
        </div>
      )}
      {!empty && !data.restricted && (
        <div className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">{t('scam.trends.spikes')}</h3>
            {data.spikes.length ? (
              <ul className="mt-1 space-y-1">
                {data.spikes.map((s) => <li key={s.category}>⚠️ {t('scam.trends.spikeItem', { name: categoryName(s.category), now: number(s.this_week), usual: number(s.usual_week) })}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-muted">{t('scam.trends.quiet')}</p>
            )}
          </div>
          {data.emerging.length > 0 && (
            <div>
              <h3 className="font-semibold">{t('scam.trends.emerging')}</h3>
              <ul className="mt-1 space-y-1">
                {data.emerging.map((e) => <li key={e.category}>{t('scam.trends.emergingItem', { name: categoryName(e.category), now: number(e.count), before: number(e.previous) })}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
