import { useTranslation } from 'react-i18next';

export interface OnlineResult {
  sources: { source: string; state: 'listed' | 'not_listed' | 'unavailable' }[];
  age_days: number | null;
}

/** Google asks for this wording and link beside its warnings. */
export function GoogleNotice() {
  const { t } = useTranslation();
  return (
    <p className="text-xs text-muted">
      {t('link.google')} <a href="https://developers.google.com/safe-browsing/v4/advisory" target="_blank" rel="noopener noreferrer" className="text-link underline">Advisory provided by Google</a>
    </p>
  );
}

/** What each outside service said about a website name, and how old the name is. */
export function OnlineChecks({ result }: { result: OnlineResult }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{t('link.onlineResults')}</p>
      <ul className="grid gap-2">
        {result.sources.map((entry) => (
          <li key={entry.source} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
            <span className="min-w-0 font-semibold">{entry.source}</span>
            <span className={`shrink-0 ${entry.state === 'listed' ? 'font-semibold text-high' : entry.state === 'unavailable' ? 'text-moderate' : 'text-muted'}`}>
              {t(`link.states.${entry.state}`)}
            </span>
          </li>
        ))}
      </ul>
      {result.sources.some((s) => s.source === 'Google Safe Browsing' && s.state === 'listed') && <GoogleNotice />}
      <p className="text-sm text-muted">{result.age_days === null ? t('link.ageUnknown') : t('link.age', { count: result.age_days, days: result.age_days.toLocaleString() })}</p>
    </div>
  );
}
