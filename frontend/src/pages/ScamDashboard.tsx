import { ExternalLink, Siren } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { CYBER_BUREAU } from '../components/scam/Categories';
import { Quiz } from '../components/home/Quiz';
import { Stats } from '../components/home/Stats';
import { AboutData, Alerts, Track } from '../components/scam/Extras';
import { Advisories, NO_FILTERS, ScamKinds, ScamNews } from '../components/scam/Latest';
import { NewsMap } from '../components/scam/NewsMap';
import { Sources } from '../components/scam/Sources';
import { Warnings } from '../components/scam/Warnings';
import { ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { ButtonLink, cx } from '../components/ui/primitives';
import { useAsync } from '../hooks/useAsync';
import { useLive } from '../hooks/useLive';
import { scam } from '../services/scam';
import { dateTime } from '../utils/format';

const NewsTrends = lazy(() => import('../components/scam/NewsTrends'));
const Community = lazy(() => import('../components/scam/Community'));

/** Real numbers first, then verified warnings and the news. Visitors' reports stay folded away until asked for. */
export default function ScamDashboard() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const live = useLive(refresh);

  // Without a live connection the page is still refreshed now and then.
  useEffect(() => {
    if (live) return;
    const timer = window.setInterval(() => !document.hidden && refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [live, refresh]);

  const meta = useAsync(() => scam.meta(), [i18n.language]);
  const [filters, setFilters] = useState(NO_FILTERS);
  const latest = useAsync(() => scam.latest(filters), [version, JSON.stringify(filters)]);
  const data = useAsync(() => scam.data({}), [version]); // only for when sources were last checked

  if (meta.error && !meta.data) return <ErrorState message={meta.error} onRetry={meta.retry} />;
  if (latest.error && !latest.data) return <ErrorState message={latest.error} onRetry={latest.retry} />;
  if (!meta.data || !latest.data) return <SkeletonLoader lines={10} />;

  const m = meta.data;
  const names = new Map(m.categories.map((c) => [c.slug, c.name]));
  const categoryName = (slug: string) => names.get(slug) ?? slug;
  const synced = latest.data.updated;

  return (
    <div className="space-y-10 sm:space-y-14">
      <header>
        <h1 className="page-title">{t('site.nav.dashboard')}</h1>
        <p className="mt-2 max-w-2xl text-muted">{t('scam.latest.lead')}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span role="status" className={cx('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium', live ? 'border-low text-low' : 'border-line')}>
            <span aria-hidden className={cx('size-2 rounded-full', live ? 'animate-pulse bg-low motion-reduce:animate-none' : 'bg-unknown')} />
            {live ? t('scam.live') : t('scam.offline')}
          </span>
          {synced && <span>{t('scam.synced', { time: dateTime(synced) })}</span>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink to="/report-scam"><Siren className="size-4" aria-hidden />{t('scam.report')}</ButtonLink>
          <ButtonLink to="/emergency" variant="secondary">{t('nav.emergency')}</ButtonLink>
        </div>
      </header>

      <div>
        <Stats version={version} />
        <p className="mt-3 text-xs text-muted">{t('site.stats.note')}</p>
      </div>

      {latest.error && <p role="alert" className="rounded-2xl border border-moderate p-4 text-sm">⚠️ {t('scam.latest.stale')}</p>}

      <Warnings filters={{ q: '', category: '', province: '', risk: '', brand: '' }} categoryName={categoryName} version={version} openId={Number(params.get('warning')) || null} hideWhenEmpty />
      <NewsMap data={latest.data} />
      <ScamNews meta={m} data={latest.data} filters={filters} onChange={setFilters} />
      <ScamKinds meta={m} kinds={latest.data.kinds} />
      <Suspense fallback={<SkeletonLoader lines={6} />}>
        <NewsTrends meta={m} trends={latest.data.trends} />
      </Suspense>
      <Advisories stories={latest.data.advisories} />

      <Suspense fallback={<SkeletonLoader lines={3} />}>
        <Community meta={m} version={version} hash={hash} />
      </Suspense>

      <section aria-labelledby="steps-title" className="glass rounded-2xl p-5 sm:p-6">
        <h2 id="steps-title" className="text-lg font-semibold">{t('scam.latest.steps')}</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {[1, 2, 3].map((n) => <li key={n}>{t(`scam.latest.step${n}`)}</li>)}
        </ol>
        <a href={CYBER_BUREAU} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 font-medium text-link">
          {t('scam.detail.police')}<ExternalLink className="size-4" aria-hidden />
        </a>
      </section>

      {/* links such as /scam-dashboard#alerts must find their section open */}
      <details open={['#alerts', '#sources', '#track', '#about-data'].includes(hash) || undefined} className="rounded-2xl border border-line px-4 sm:px-5">
        <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{t('site.board.more')}</summary>
        <div className="space-y-8 pb-5">
          <Quiz />
          <Alerts meta={m} />
          <Sources version={version} />
          <Track />
          {data.data && <AboutData coverage={data.data.coverage} updated={data.data.generated_at} />}
        </div>
      </details>
    </div>
  );
}
