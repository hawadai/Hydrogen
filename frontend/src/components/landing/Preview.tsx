/** A window onto the scam dashboard. Everything in it comes from the live service; nothing is illustrative. */
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Meta, NewsData, SourceInfo } from '../../services/scam';
import { dateOnly, dateTime, number } from '../../utils/format';

export function Preview({ news, meta, sources, failed }: { news: NewsData | null; meta: Meta | null; sources: SourceInfo[] | null; failed: boolean }) {
  const { t } = useTranslation();
  const names = new Map((meta?.categories ?? []).map((c) => [c.slug, c.name]));
  const nameOf = (kind: string) => (kind === 'other' ? t('scam.latest.other') : (names.get(kind) ?? kind));
  const automatic = sources?.filter((s) => s.enabled && ['rss', 'wpjson', 'blocklist'].includes(s.method) && s.status !== 'standby') ?? [];
  const connected = automatic.filter((s) => s.status === 'connected').length;
  const peak = Math.max(1, ...(news?.trends.timeline.map((p) => p.count) ?? []));

  return (
    <div className="lit overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="mono-label">{t('home.preview.title')}</p>
        <p className="mono-label flex items-center gap-2">
          <span aria-hidden className={`size-1.5 rounded-full ${news?.updated ? 'bg-low' : 'bg-unknown'}`} />
          {news?.updated ? t('scam.synced', { time: dateTime(news.updated) }) : failed ? t('home.preview.unavailable') : t('home.preview.loading')}
        </p>
      </div>
      <div className="grid lg:grid-cols-[1.5fr_1fr]">
        <div className="border-line p-4 lg:border-r">
          <p className="text-sm font-semibold">{t('scam.latest.news')}</p>
          {!news ? (
            <div className="mt-3 space-y-3" aria-hidden>
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-9 animate-pulse rounded-md bg-raised" />)}
            </div>
          ) : !news.stories.length ? (
            <p className="mt-2 text-sm text-muted">{t('scam.latest.none')}</p>
          ) : (
            <ul className="mt-1 divide-y divide-line">
              {news.stories.slice(0, 4).map((s) => (
                <li key={s.id} className="py-3">
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-medium hover:text-link">
                    {s.title} <ExternalLink className="inline size-3" aria-hidden />
                  </a>
                  <p className="mono-label mt-1">{nameOf(s.kind)} / {s.source}{s.date && ` / ${dateOnly(s.date)}`}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-5 border-t border-line p-4 lg:border-t-0">
          <div>
            <p className="text-sm font-semibold">{t('scam.latest.coverage')}</p>
            <div className="mt-3 flex h-24 items-end gap-1" role="img" aria-label={(news?.trends.timeline ?? []).map((p) => `${p.start.slice(0, 7)}: ${p.count}`).join(', ')}>
              {(news?.trends.timeline ?? []).map((p) => (
                <span key={p.start} className="flex-1 rounded-t-sm bg-[var(--accent)]" style={{ height: `${Math.max(3, (p.count / peak) * 100)}%`, opacity: p.count ? 1 : 0.25 }} />
              ))}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
            <div className="bg-card p-3">
              <dt className="mono-label">{t('home.preview.stories')}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{news ? number(news.total) : '–'}</dd>
            </div>
            <div className="bg-card p-3">
              <dt className="mono-label">{t('home.preview.connected')}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{sources ? `${number(connected)}/${number(automatic.length)}` : '–'}</dd>
            </div>
          </dl>
          <Link to="/scam-dashboard" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link">
            {t('home.preview.open')} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
