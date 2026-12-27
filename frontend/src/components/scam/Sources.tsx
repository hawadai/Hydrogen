import { ExternalLink, Newspaper } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam } from '../../services/scam';
import { dateOnly, dateTime, number } from '../../utils/format';
import { EmptyState, ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button, ButtonLink } from '../ui/primitives';
import { Dot, Chip, Section } from './shared';

export function External({ q, category, source, version }: { q: string; category: string; source: string; version: number }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState('news');
  const [limit, setLimit] = useState(6);
  const list = useAsync(
    () => scam.articles({ kind, limit, q: q || undefined, category: category || undefined, source: source || undefined }),
    [kind, limit, q, category, source, version],
  );
  return (
    <Section
      id="external"
      title={t('scam.external.title')}
      note={t('scam.external.note')}
      actions={<div className="flex flex-wrap gap-1">{['official', 'news', 'intelligence'].map((k) => <Chip key={k} active={kind === k} onClick={() => { setKind(k); setLimit(6); }}>{t(`scam.external.${k}`)}</Chip>)}</div>}
    >
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader />
      ) : !list.data.items.length ? (
        <EmptyState icon={Newspaper} title={t('scam.external.none')} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {list.data.items.map((a) => (
            <li key={a.id} className="rounded-xl border border-line p-3 text-sm">
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-link">
                {a.title} <ExternalLink className="inline size-3" aria-hidden />
              </a>
              {a.excerpt && <p className="mt-1 line-clamp-2 text-muted">{a.excerpt}</p>}
              <p className="mt-1 text-xs text-muted">
                {a.source} · {a.published_at ? t('scam.external.published', { date: dateOnly(a.published_at) }) : t('scam.external.imported', { date: dateOnly(a.imported_at) })}
              </p>
            </li>
          ))}
        </ul>
      )}
      {list.data && list.data.total > list.data.items.length && limit < 30 && <Button variant="secondary" className="mt-3" onClick={() => setLimit((n) => n + 6)}>{t('scam.feed.more')}</Button>}
    </Section>
  );
}

const TONE: Record<string, string> = { connected: 'bg-low', configuration_required: 'bg-moderate', api_key_required: 'bg-moderate', permission_required: 'bg-electric', connection_failed: 'bg-high' };

export function Sources({ version }: { version: number }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const list = useAsync(() => scam.sources(), [version]);
  const items = list.data?.items ?? [];
  const order = ['connected', 'connection_failed'];
  const sorted = [...items].sort((a, b) => (order.indexOf(a.status) + 1 || 9) - (order.indexOf(b.status) + 1 || 9));
  return (
    <Section id="sources" title={t('scam.sources.title')} note={t('scam.sources.note')} actions={<ButtonLink to="/admin" variant="ghost">{t('scam.sources.admin')}</ButtonLink>}>
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader />
      ) : (
        <>
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {(all ? sorted : sorted.slice(0, 9)).map((s) => (
              <li key={s.id} className="rounded-xl border border-line p-3 text-sm">
                <a href={s.website} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-link">{s.name}</a>
                <p className="mt-1"><span className="mr-1.5 inline-block align-middle"><Dot tone={TONE[s.status]} /></span>{t(`scam.sources.states.${s.status}`)} <span className="text-muted">· {t(`scam.sources.methods.${s.method}`)}</span></p>
                {(s.method === 'rss' || s.method === 'wpjson' || s.method === 'blocklist') && (
                  <p className="mt-1 text-xs text-muted">
                    {t('scam.sources.last')}: {s.last_success_at ? dateTime(s.last_success_at) : t('scam.sources.never')}
                    {s.next_due_at && <> · {t('scam.sources.next')}: {dateTime(s.next_due_at)}</>}
                  </p>
                )}
                <p className="text-xs text-muted">
                  {t('scam.sources.records')}: {number(s.imported)} · {t('scam.sources.failed')}: {number(s.failed)}
                  {(s.stale || (s.status === 'connection_failed' && s.last_success_at)) && <strong className="text-moderate"> · {t('scam.sources.outdated')}</strong>}
                </p>
                {s.note && <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer py-1">ⓘ</summary>{s.note}</details>}
              </li>
            ))}
          </ul>
          {items.length > 9 && !all && <Button variant="secondary" className="mt-3" onClick={() => setAll(true)}>{t('scam.sources.show', { total: number(items.length) })}</Button>}
        </>
      )}
    </Section>
  );
}
