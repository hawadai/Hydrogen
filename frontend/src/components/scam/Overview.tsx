import { TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DashboardData } from '../../services/scam';
import { dateTime, number, percent, rupees } from '../../utils/format';
import { cx } from '../ui/primitives';
import { CountUp } from './shared';

function Stat({ label, value, note, format, accent }: { label: string; value: number | null; note?: string; format?: (n: number) => string; accent?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cx('min-w-0 rounded-2xl border border-line bg-card p-4', accent)}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 break-words text-2xl font-bold sm:text-3xl">{value === null ? <span className="text-base font-medium text-muted">{t('scam.cards.hidden')}</span> : <CountUp value={value} format={format} />}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function Overview({ data, categoryName }: { data: DashboardData; categoryName: (slug: string) => string }) {
  const { t } = useTranslation();
  const c = data.cards;
  if (!c) return null;
  const Trend = (c.change ?? 0) >= 0 ? TrendingUp : TrendingDown;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('scam.cards.total')} value={c.total} accent="border-t-2 border-t-high" />
        <Stat label={t('scam.cards.verified')} value={c.verified} accent="border-t-2 border-t-low" />
        <Stat label={t('scam.cards.unconfirmed')} value={c.unconfirmed} />
        <Stat label={t('scam.cards.loss')} value={c.loss} format={rupees} note={c.loss_reports ? t('scam.cards.selfReported', { total: number(c.loss_reports) }) : undefined} accent="border-t-2 border-t-electric" />
        <Stat label={t('scam.cards.highRisk')} value={data.high_risk_warnings} />
        <Stat label={t('scam.cards.awaiting')} value={c.awaiting} />
        <div className="min-w-0 rounded-2xl border border-line bg-card p-4">
          <p className="text-sm text-muted">{t('scam.cards.top')}</p>
          <p className="mt-1 text-lg font-bold">{c.top_category ? categoryName(c.top_category) : t('scam.cards.none')}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-card p-4">
          <p className="text-sm text-muted">{t('scam.cards.change')}</p>
          {c.change === null ? (
            <p className="mt-1 font-medium text-muted">{t('scam.cards.noBase')}</p>
          ) : (
            <p className="mt-1 flex items-center gap-2 text-2xl font-bold sm:text-3xl">
              <Trend className="size-6 text-muted" aria-hidden />
              {percent(c.change)}
            </p>
          )}
        </div>
      </div>
      <details className="rounded-2xl border border-line bg-card px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('scam.cards.details')}</summary>
        <div className="grid grid-cols-2 gap-3 pb-3 lg:grid-cols-4">
          <Stat label={t('scam.cards.today')} value={c.today} />
          <Stat label={t('scam.cards.week')} value={c.week} />
          <Stat label={t('scam.cards.month')} value={c.month} />
          <div className="min-w-0 rounded-2xl border border-line p-4">
            <p className="text-sm text-muted">{t('scam.cards.lastReport')}</p>
            <p className="mt-1 text-sm font-semibold">{data.last_report ? dateTime(data.last_report) : t('scam.cards.none')}</p>
          </div>
        </div>
        <ul className="space-y-1 pb-3 text-sm text-muted">
          {c.previous_total !== null && <li>{t('scam.cards.previous', { total: number(c.previous_total) })}</li>}
          {c.loss_change !== null && <li>{t('scam.cards.lossChange', { value: percent(c.loss_change) })}</li>}
          {c.loss_verified !== null && <li>{t('scam.cards.lossVerified', { value: rupees(c.loss_verified) })}</li>}
        </ul>
      </details>
    </div>
  );
}
