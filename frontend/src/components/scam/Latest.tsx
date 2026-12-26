import { ExternalLink, Newspaper, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Meta, NewsData, NewsFilters, Story, StoryGroup } from '../../services/scam';
import { dateOnly } from '../../utils/format';
import { EmptyState } from '../ui/feedback';
import { Button, cx, Input, Select } from '../ui/primitives';
import { Section } from './shared';

function Source({ story }: { story: Story }) {
  const { t } = useTranslation();
  return <span className="block text-xs text-muted">{story.source} · {story.date ? dateOnly(story.date) : t('scam.latest.undated')}</span>;
}

function Headline({ story }: { story: Story }) {
  return (
    <a href={story.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-link">
      {story.title} <ExternalLink className="inline size-3" aria-hidden />
    </a>
  );
}

/** Each kind of scam that is in the news, newest first: what it is, how to stay safe, and the story itself. */
export function ScamKinds({ meta, kinds }: { meta: Meta; kinds: StoryGroup[] }) {
  const { t } = useTranslation();
  const info = new Map(meta.categories.map((c) => [c.slug, c]));
  return (
    <Section id="latest" title={t('scam.latest.kinds')} note={t('scam.latest.kindsNote')}>
      {!kinds.length ? (
        <EmptyState icon={Newspaper} title={t('scam.latest.none')} />
      ) : (
        <ol className="grid items-start gap-3 md:grid-cols-2">
          {kinds.map((group) => {
            const known = group.kind === 'other' ? undefined : info.get(group.kind);
            const [first, ...more] = group.stories;
            return (
              <li key={group.kind} className="rounded-xl border border-line p-4">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <span aria-hidden>{known?.icon ?? '⚠️'}</span>
                  {known?.name ?? t('scam.latest.other')}
                </h3>
                <p className="mt-2 text-sm">{known?.how ?? t('scam.latest.otherHow')}</p>
                <details className="mt-1 text-sm">
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium text-link">{t('scam.latest.safe')}</summary>
                  <ul className="list-disc pl-5">
                    {(known?.tips.slice(0, 2) ?? [t('scam.latest.otherTip')]).map((tip) => <li key={tip}>{tip}</li>)}
                  </ul>
                </details>
                <div className="mt-3 border-t border-line pt-3 text-sm">
                  <Headline story={first} />
                  <Source story={first} />
                </div>
                {more.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-medium text-link">{t('scam.latest.more', { total: more.length })}</summary>
                    <ul className="mt-2 space-y-2">
                      {more.map((s) => <li key={s.id}><Headline story={s} /><Source story={s} /></li>)}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

export const NO_FILTERS: NewsFilters = { q: '', language: '', source: '', kind: '', days: 365 };

interface NewsProps {
  meta: Meta;
  data: NewsData;
  filters: NewsFilters;
  onChange: (filters: NewsFilters) => void;
}

export function ScamNews({ meta, data, filters, onChange }: NewsProps) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(5);
  const [q, setQ] = useState(filters.q);
  const [open, setOpen] = useState(false);
  const chosen = [filters.kind, filters.language, filters.source, filters.days !== NO_FILTERS.days].filter(Boolean).length;
  const names = new Map(meta.categories.map((c) => [c.slug, c.name]));
  const nameOf = (kind: string) => (kind === 'other' ? t('scam.latest.other') : (names.get(kind) ?? kind));
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  const current = useRef(filters); // a search that starts after a pause must keep choices made meanwhile
  current.current = filters;
  const set = (change: Partial<NewsFilters>) => {
    setLimit(5);
    onChange({ ...current.current, ...change });
  };

  // wait for a pause in typing before searching
  useEffect(() => {
    if (q === filters.q) return;
    const timer = window.setTimeout(() => set({ q }), 350);
    return () => window.clearTimeout(timer);
  }, [q]);

  const all = { value: '', label: t('scam.filters.all') };
  return (
    <Section id="news" title={t('scam.latest.news')} note={t('scam.latest.newsNote')}>
      <div className="mb-3 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input label={t('scam.latest.search')} type="search" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button variant="secondary" className="min-h-11.5" aria-expanded={open} aria-controls="news-filters" onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="size-4" aria-hidden />
          {t('scam.latest.filters')}{chosen > 0 && ` (${chosen})`}
        </Button>
      </div>
      <div id="news-filters" className={cx('mb-4 grid-cols-2 gap-2 lg:grid-cols-4', open ? 'grid' : 'hidden')}>
        <Select label={t('scam.latest.type')} value={filters.kind} onChange={(e) => set({ kind: e.target.value })}
          options={[all, ...data.kinds.map((k) => ({ value: k.kind, label: nameOf(k.kind) }))]} />
        <Select label={t('scam.latest.language')} value={filters.language} onChange={(e) => set({ language: e.target.value })}
          options={[all, { value: 'en', label: 'English' }, { value: 'ne', label: 'नेपाली' }]} />
        <Select label={t('scam.latest.source')} value={filters.source} onChange={(e) => set({ source: e.target.value })}
          options={[all, ...data.sources.map((name) => ({ value: name, label: name }))]} />
        <Select label={t('scam.latest.when')} value={String(filters.days)} onChange={(e) => set({ days: Number(e.target.value) })}
          options={[7, 30, 90, 365].map((d) => ({ value: String(d), label: t(`scam.latest.days${d}`) }))} />
      </div>
      <p role="status" className="mb-2 flex flex-wrap items-center gap-3 text-sm text-muted">
        {t('scam.latest.found', { count: data.total })}
        {filtered && <button type="button" className="font-medium text-link underline" onClick={() => { setQ(''); set(NO_FILTERS); }}>{t('scam.filters.reset')}</button>}
      </p>
      {!data.stories.length ? (
        <EmptyState icon={Newspaper} title={filtered ? t('scam.empty.filtered') : t('scam.latest.none')} />
      ) : (
        <ul className="divide-y divide-line">
          {data.stories.slice(0, limit).map((s) => (
            <li key={s.id} className="py-3 first:pt-0">
              <span className="mb-1 inline-block rounded border border-line px-2 py-0.5 text-xs">{nameOf(s.kind)}</span>
              <p><Headline story={s} /></p>
              {s.excerpt && <p className="line-clamp-2 text-sm text-muted">{s.excerpt}</p>}
              <Source story={s} />
              {s.also.length > 0 && (
                <span className="block text-xs text-muted">
                  {t('scam.latest.also')}{' '}
                  {s.also.map((a, n) => (
                    <span key={a.source}>{n > 0 && ', '}<a className="underline hover:text-link" href={a.url} target="_blank" rel="noopener noreferrer">{a.source}</a></span>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {data.stories.length > limit && <Button variant="secondary" className="mt-3" onClick={() => setLimit((n) => n + 10)}>{t('scam.feed.more')}</Button>}
    </Section>
  );
}

export function Advisories({ stories }: { stories: Story[] }) {
  const { t } = useTranslation();
  return (
    <Section id="advisories" title={t('scam.latest.advisories')} note={t('scam.latest.advisoriesNote')}>
      {!stories.length ? (
        <p className="text-sm text-muted">{t('scam.latest.noAdvisories')}</p>
      ) : (
        <ul className="space-y-3">
          {stories.map((s) => <li key={s.id}><Headline story={s} /><Source story={s} /></li>)}
        </ul>
      )}
    </Section>
  );
}
