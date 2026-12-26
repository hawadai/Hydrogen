import { MessageSquareWarning } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam, type Pattern } from '../../services/scam';
import { dateOnly, number } from '../../utils/format';
import { EmptyState, ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button } from '../ui/primitives';
import { Chip, Section, StatusBadge } from './shared';
import { clean } from './Warnings';

/** React escapes the text, and links arrive already disarmed, so nothing here can be clicked. */
function Highlighted({ pattern }: { pattern: Pattern }) {
  const parts: ReactNode[] = [];
  const letters = Array.from(pattern.text); // the server counts an emoji as one letter, JavaScript strings as two
  const slice = (from: number, to?: number) => letters.slice(from, to).join('');
  let at = 0;
  pattern.highlights.forEach(([start, end]) => {
    parts.push(slice(at, start));
    parts.push(<mark key={start} className="rounded bg-high/20 px-0.5 font-semibold text-high">{slice(start, end)}</mark>);
    at = end;
  });
  parts.push(slice(at));
  return <p lang={pattern.language === 'ne' ? 'ne' : undefined} className="whitespace-pre-line break-words rounded-xl bg-raised p-3 text-sm">{parts}</p>;
}

export function Messages({ filters, categoryName, version }: { filters: { q: string; category: string; lang: string }; categoryName: (slug: string) => string; version: number }) {
  const { t, i18n } = useTranslation();
  const [lang, setLang] = useState(filters.lang);
  const [limit, setLimit] = useState(6);
  const list = useAsync(() => scam.messages({ ...clean({ q: filters.q, category: filters.category, lang }), limit }), [filters.q, filters.category, lang, limit, version, i18n.language]);
  return (
    <Section
      id="messages"
      title={t('scam.messages.title')}
      note={t('scam.messages.note')}
      actions={
        <div role="group" aria-label={t('scam.filters.language')} className="flex flex-wrap gap-1">
          {['', 'en', 'ne', 'rn'].map((l) => <Chip key={l} active={lang === l} onClick={() => setLang(l)}>{l ? t(`scam.languages.${l}`) : t('scam.filters.all')}</Chip>)}
        </div>
      }
    >
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader />
      ) : !list.data.items.length ? (
        <EmptyState icon={MessageSquareWarning} title={t('scam.messages.none')} />
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {list.data.items.map((m) => (
              <li key={m.id} className="space-y-2 rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <StatusBadge status={m.status} />
                  <span>{categoryName(m.category)} · {t(`scam.platforms.${m.platform}`)}</span>
                </div>
                <Highlighted pattern={m} />
                <p className="text-xs text-muted">
                  {t('scam.messages.count', { count: m.count, total: number(m.count) })} · {t('scam.messages.first', { date: dateOnly(m.first_at) })} · {t('scam.messages.last', { date: dateOnly(m.last_at) })}
                </p>
                <details className="text-sm">
                  <summary className="min-h-10 cursor-pointer py-2 font-medium">{t('scam.messages.why')}</summary>
                  <ul className="list-disc pl-5">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                  <p className="mt-2"><strong>{t('scam.messages.respond')}:</strong> {t('scam.messages.respondText')}</p>
                </details>
              </li>
            ))}
          </ul>
          {list.data.total > list.data.items.length && limit < 30 && (
            <Button variant="secondary" className="mt-3" onClick={() => setLimit((n) => Math.min(30, n + 6))}>{t('scam.messages.more')}</Button>
          )}
        </>
      )}
    </Section>
  );
}
