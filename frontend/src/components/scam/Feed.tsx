import { motion, useReducedMotion } from 'framer-motion';
import { Pause, Play, Radio } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { useAsync } from '../../hooks/useAsync';
import { scam, type FeedItem } from '../../services/scam';
import { dateTime, number } from '../../utils/format';
import { EmptyState, ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button, Select } from '../ui/primitives';
import { RiskBadge, Section, StatusBadge } from './shared';
import { clean } from './Warnings';

export function Feed({ categories, categoryName, version }: { categories: { value: string; label: string }[]; categoryName: (slug: string) => string; version: number }) {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const reduce = useReducedMotion();
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(8);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(version);
  useEffect(() => {
    if (!paused) setSeen(version);
  }, [version, paused]);
  const list = useAsync(() => scam.feed({ ...clean({ category, status }), limit }), [category, status, limit, seen, i18n.language]);

  // Announce only items that really arrived since the last load of the same view.
  const known = useRef<{ view: string; ids: Set<string> }>({ view: '', ids: new Set() });
  const items: FeedItem[] = list.data?.items ?? [];
  useEffect(() => {
    if (!list.data) return;
    const view = `${category}|${status}|${limit}|${i18n.language}`;
    const fresh = known.current.view === view ? list.data.items.filter((i) => !known.current.ids.has(i.id)).length : 0;
    known.current = { view, ids: new Set(list.data.items.map((i) => i.id)) };
    if (fresh) toast(t('scam.feed.fresh', { total: number(fresh) }));
    // Only a new response should announce anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  return (
    <Section
      id="feed"
      title={t('scam.feed.title')}
      note={t('scam.feed.note')}
      actions={
        <Button variant="secondary" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
          {paused ? t('scam.feed.resume') : t('scam.feed.pause')}
        </Button>
      }
    >
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <Select label={t('scam.filters.category')} value={category} onChange={(e) => setCategory(e.target.value)} options={[{ value: '', label: t('scam.filters.all') }, ...categories]} />
        <Select label={t('scam.filters.status')} value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: t('scam.filters.all') }, ...['unverified', 'under_review', 'verified'].map((v) => ({ value: v, label: t(`scam.statuses.${v}`) }))]} />
      </div>
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader />
      ) : !items.length ? (
        <EmptyState icon={Radio} title={t('scam.feed.none')} />
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <motion.li key={item.id} initial={reduce ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {item.type === 'warning' && <strong className="text-high">{t('scam.feed.warning')}</strong>}
                <StatusBadge status={item.status} />
                {item.risk && <RiskBadge risk={item.risk} />}
                <span>{categoryName(item.category)} · {t(`scam.platforms.${item.platform}`)}{item.province ? ` · ${t(`provinces.${item.province}`)}` : ''}</span>
                <time className="ml-auto" dateTime={item.at}>{dateTime(item.at)}</time>
              </div>
              <p className="mt-1.5 break-words text-sm">{item.summary}</p>
            </motion.li>
          ))}
        </ul>
      )}
      {list.data?.more && limit < 30 && <Button variant="secondary" className="mt-3" onClick={() => setLimit((n) => Math.min(30, n + 8))}>{t('scam.feed.more')}</Button>}
    </Section>
  );
}
