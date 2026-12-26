import { useTranslation } from 'react-i18next';

export interface OnlineResult {
  sources: { source: string; state: 'listed' | 'not_listed' | 'unavailable' }[];
  age_days: number | null;
}

/** What each outside service said about a website name, and how old the name is. */
export function OnlineChecks({ result }: { result: OnlineResult }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{t('link.onlineResults')}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {result.sources.map((entry) => (
          <li key={entry.source} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
            <span className="font-semibold">{entry.source}</span>
            <span className={entry.state === 'listed' ? 'font-semibold text-high' : entry.state === 'unavailable' ? 'text-moderate' : 'text-muted'}>
              {t(`link.states.${entry.state}`)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{result.age_days === null ? t('link.ageUnknown') : t('link.age', { count: result.age_days, days: result.age_days.toLocaleString() })}</p>
    </div>
  );
}
