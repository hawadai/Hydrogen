/** The three newest verified warnings. Until there are any, news stories are shown and clearly labelled as news. */
import { ArrowRight, BadgeCheck, ExternalLink, Newspaper } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam, type Meta, type Warning } from '../../services/scam';
import { dateOnly } from '../../utils/format';
import { NO_FILTERS } from '../scam/Latest';
import { SkeletonLoader } from '../ui/feedback';
import { ButtonLink } from '../ui/primitives';
import { iconFor } from './icons';

const pill = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium';

function Summary({ children }: { children: string }) {
  return <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-link">{children}</summary>;
}

function WarningCard({ w }: { w: Warning }) {
  const { t } = useTranslation();
  const Icon = iconFor(w.category);
  return (
    <li className="glass rounded-2xl p-5">
      <Icon className="size-5 text-link" aria-hidden />
      <h3 className="mt-3 text-lg font-semibold">{w.title}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{w.description}</p>
      <p className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`${pill} border-low/50 text-low`}><BadgeCheck className="size-3.5" aria-hidden />{t('site.alerts.verified')}</span>
        <span className="text-xs text-muted">{dateOnly(w.published_at)}</span>
      </p>
      <details className="mt-1 text-sm">
        <Summary>{t('site.alerts.details')}</Summary>
        <p className="whitespace-pre-line">{w.description}</p>
        {w.signs.length > 0 && <ul className="mt-2 list-disc pl-5">{w.signs.map((s) => <li key={s}>{s}</li>)}</ul>}
        {w.actions.length > 0 && <ul className="mt-2 list-disc pl-5">{w.actions.map((s) => <li key={s}>{s}</li>)}</ul>}
      </details>
    </li>
  );
}

export function Alerts({ meta }: { meta: Meta | null }) {
  const { t, i18n } = useTranslation();
  const warnings = useAsync(() => scam.warnings({ limit: 3 }), [i18n.language]);
  const news = useAsync(() => scam.latest(NO_FILTERS), []);
  const names = new Map(meta?.categories.map((c) => [c.slug, c.name]));
  const verified = warnings.data?.items ?? [];

  if (warnings.error && news.error && !warnings.data && !news.data) return <p role="alert" className="text-muted">{t('site.alerts.unavailable')}</p>;
  // as tall as three stories, so a link further down the page still lands in the right place
  if ((!warnings.data && !warnings.error) || (!verified.length && !news.data && !news.error)) return <SkeletonLoader lines={5} className="min-h-[46rem] sm:min-h-[35rem]" />;

  return (
    <>
      {verified.length > 0 ? (
        <ul className="grid items-start gap-4 lg:grid-cols-3">{verified.map((w) => <WarningCard key={w.id} w={w} />)}</ul>
      ) : (
        <>
          <p className="flex items-center gap-2 text-sm text-muted"><BadgeCheck className="size-4 shrink-0" aria-hidden />{t('site.alerts.none')}</p>
          {news.data && news.data.stories.length > 0 && (
            <div className="mt-8">
              <h3 className="text-lg font-semibold">{t('site.alerts.fromNews')}</h3>
              <p className="text-sm text-muted">{t('site.alerts.fromNewsNote')}</p>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {news.data.stories.slice(0, 3).map((s) => {
                  const Icon = iconFor(s.kind);
                  return (
                    <li key={s.id} className="flex gap-4 py-4">
                      <Icon className="mt-1 size-5 shrink-0 text-link" aria-hidden />
                      <div className="min-w-0">
                        <p className="font-semibold">{s.title}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className={`${pill} border-line`}><Newspaper className="size-3.5" aria-hidden />{t('site.alerts.news')}</span>
                          {names.get(s.kind) && <span>{names.get(s.kind)}</span>}
                          <span>{s.source}{s.date && `, ${dateOnly(s.date)}`}</span>
                        </p>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link">
                          {t('site.alerts.source')}<ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      <ButtonLink to="/scam-dashboard" variant="secondary" className="mt-6">{t('site.alerts.all')}<ArrowRight className="size-4" aria-hidden /></ButtonLink>
    </>
  );
}
