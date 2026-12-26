/** Four real numbers from the database. Nothing is shown in their place if they cannot be read. */
import { BadgeCheck, CalendarDays, Flag, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam } from '../../services/scam';
import { number, rupees } from '../../utils/format';
import { CountUp } from '../scam/shared';
import { SkeletonLoader } from '../ui/feedback';

export function Stats({ version = 0 }: { version?: number }) {
  const { t } = useTranslation();
  const data = useAsync(() => scam.data({ range: 'all' }), [version]);
  const warnings = useAsync(() => scam.warnings({ limit: 50 }), [version]);

  if (!data.data) return data.error ? <p role="alert" className="text-muted">{t('site.stats.unavailable')}</p> : <SkeletonLoader lines={3} />;
  const cards = data.data.cards;
  const items = [
    { label: t('site.stats.total'), value: cards?.total ?? null, icon: Flag },
    { label: t('site.stats.week'), value: cards?.week ?? null, icon: CalendarDays },
    { label: t('site.stats.warnings'), value: warnings.data ? warnings.data.items.length : null, icon: BadgeCheck },
    { label: t('site.stats.loss'), value: cards?.loss ?? null, icon: Wallet, format: rupees },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon, format = number }) => (
        <div key={label} className="glass relative overflow-hidden rounded-2xl p-4 sm:p-5">
          <span aria-hidden className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-electric to-transparent" />
          <Icon className="size-4 text-link" aria-hidden />
          <dt className="mt-3 text-sm text-muted">{label}</dt>
          <dd className="mt-1 break-words text-2xl font-semibold tabular-nums sm:text-4xl">
            {value === null ? <span className="text-base font-medium text-muted">{t('site.stats.hidden')}</span> : <CountUp value={value} format={format} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
