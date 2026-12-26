/** Charts of how much the news is covering scams. Loaded after the headlines so they appear first. */
import { TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Meta, NewsData } from '../../services/scam';
import { bucketLabel, number } from '../../utils/format';
import { Section } from './shared';

const axis = { fill: 'var(--muted)', fontSize: 12 };

export default function NewsTrends({ meta, trends }: { meta: Meta; trends: NewsData['trends'] }) {
  const { t } = useTranslation();
  const names = new Map(meta.categories.map((c) => [c.slug, c.name]));
  const nameOf = (kind: string) => (kind === 'other' ? t('scam.latest.other') : (names.get(kind) ?? kind));
  const series = trends.timeline.map((p) => ({ label: bucketLabel(p.unit === 'month' ? p.start.slice(0, 7) : p.start), count: p.count }));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rising = trends.types.filter((x) => x.kind !== 'other' && x.now > x.before);
  const most = Math.max(1, ...trends.types.map((x) => x.now));

  return (
    <Section id="trends" title={t('scam.latest.coverage')} note={t('scam.latest.coverageNote')}>
      <figure className="min-w-0">
        <div className="h-52" role="img" aria-label={t('scam.latest.coverage')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} minTickGap={8} />
              <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'var(--line)', opacity: 0.4 }} contentStyle={{ background: 'var(--glass-solid)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--fg)' }} />
              <Bar dataKey="count" name={t('scam.latest.stories')} fill="var(--cat1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={!still} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 text-muted">{t('scam.trends.table')}</summary>
          <table className="w-full text-left">
            <tbody>
              {series.map((p) => <tr key={p.label} className="border-b border-line/60"><th scope="row" className="py-1 font-normal">{p.label}</th><td className="tabular-nums">{number(p.count)}</td></tr>)}
            </tbody>
          </table>
        </details>
      </figure>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('scam.latest.trending')}</h3>
          {!trends.types.length && <p className="mt-1 text-sm text-muted">{t('scam.latest.quiet')}</p>}
          <ul className="mt-2 space-y-2 text-sm">
            {trends.types.map((x) => (
              <li key={x.kind}>
                <span className="flex justify-between gap-2"><span>{nameOf(x.kind)}</span><span className="tabular-nums text-muted">{number(x.now)}</span></span>
                <span aria-hidden className="mt-1 block h-1.5 rounded bg-[var(--cat1)] transition-[width] duration-500" style={{ width: `${(x.now / most) * 100}%` }} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">{t('scam.latest.emerging')}</h3>
          {!rising.length && <p className="mt-1 text-sm text-muted">{t('scam.latest.quiet')}</p>}
          <ul className="mt-2 space-y-1 text-sm">
            {rising.map((x) => (
              <li key={x.kind} className="flex items-center gap-2">
                <TrendingUp className="size-4 shrink-0 text-moderate" aria-hidden />
                {t('scam.latest.rose', { name: nameOf(x.kind), now: x.now, before: x.before })}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 font-semibold">{t('scam.latest.brands')}</h3>
          {!trends.brands.length && <p className="mt-1 text-sm text-muted">{t('scam.latest.quiet')}</p>}
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {trends.brands.map((b) => <li key={b.brand} className="rounded border border-line px-2 py-1">{b.brand} · {number(b.count)}</li>)}
          </ul>
          <p className="mt-2 text-xs text-muted">{t('scam.latest.brandsNote')}</p>
        </div>
      </div>
    </Section>
  );
}
