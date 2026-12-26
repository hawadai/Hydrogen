import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Stats } from '../../types/api';

const tooltipStyle = { background: 'var(--glass-solid)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--fg)' };
const axis = { fill: 'var(--muted)', fontSize: 12 };

function DataTable({ head, rows }: { head: [string, string]; rows: [string, number][] }) {
  const { t } = useTranslation();
  return (
    <details className="mt-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-2 text-muted">{t('reports.table')}</summary>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="py-1 font-medium">{head[0]}</th>
            <th className="py-1 text-right font-medium">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, count]) => (
            <tr key={name} className="border-b border-line/60">
              <td className="py-1">{name}</td>
              <td className="py-1 text-right tabular-nums">{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** One series, one hue: length carries the value and labels carry identity. */
export function CategoryChart({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const data = stats.by_category.map((c) => ({ name: t(`categories.${c.key}`), count: c.count }));
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 font-semibold">{t('reports.byCategory')}</figcaption>
      <ResponsiveContainer width="100%" height={data.length * 34 + 10}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 28, top: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={132} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} interval={0} />
          <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: 'var(--fg)' }} cursor={{ fill: 'var(--raised)' }} />
          <Bar dataKey="count" name={t('reports.count')} fill="var(--chart)" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill="var(--muted)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <DataTable head={[t('reports.category'), t('reports.count')]} rows={data.map((d) => [d.name, d.count])} />
    </figure>
  );
}

export function TrendChart({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 font-semibold">{t('reports.trend')}</figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={stats.trend} margin={{ left: -28, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tickFormatter={(d: string) => d.slice(5)} minTickGap={28} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: 'var(--fg)' }} cursor={{ fill: 'var(--raised)' }} />
          <Bar dataKey="count" name={t('reports.count')} fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <DataTable head={[t('reports.date'), t('reports.count')]} rows={stats.trend.filter((d) => d.count).map((d) => [d.date, d.count])} />
    </figure>
  );
}
