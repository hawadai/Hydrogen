/** First screen of the admin area: what is waiting, and the numbers so far. All counts come from the database. */
import { BadgeCheck, ChevronRight, FileWarning, Flag, MessageSquareText, PencilLine } from 'lucide-react';
import type { Row } from '../../services/admin';

export function AdminHome({ overview, open }: { overview: Row; open: (tab: string) => void }) {
  const waiting = [
    { tab: 'reports', icon: Flag, count: overview.pending, title: 'Community reports', note: 'Approve, verify or reject' },
    { tab: 'messages', icon: MessageSquareText, count: overview.patterns, title: 'Scam messages', note: 'Check before they join the library' },
    { tab: 'corrections', icon: PencilLine, count: overview.corrections, title: 'Correction requests', note: 'People asking to fix or remove something' },
  ];
  const plans = overview.plans as Record<string, number> | undefined;
  const numbers = [
    ['Reports received', overview.total],
    ['Received in the last 7 days', overview.week],
    ['Approved', overview.reports.approved ?? 0],
    ['Verified', overview.verified],
    ['Active warnings', overview.warnings],
    ...(overview.assistant ? [['Assistant answers marked helpful, 30 days', overview.assistant.helpful], ['Marked not helpful', overview.assistant.unhelpful]] : []),
    ...(plans ? [['Active Standard plans', plans.standard ?? 0], ['Active Premium plans', plans.premium ?? 0]] : []),
  ];
  return (
    <div className="space-y-6">
      <section aria-labelledby="waiting">
        <h2 id="waiting" className="mb-3 text-lg font-bold">Waiting for you</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {waiting.map(({ tab, icon: Icon, count, title, note }) => (
            <li key={tab}>
              <button type="button" onClick={() => open(tab)} className="glass flex h-full w-full cursor-pointer items-start gap-3 rounded-2xl p-5 text-left hover:border-electric">
                <Icon className="mt-1 size-5 shrink-0 text-link" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-3xl font-bold tabular-nums">{count}</span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-muted">{note}</span>
                </span>
                <ChevronRight className="mt-1 size-5 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="numbers">
        <h2 id="numbers" className="mb-3 flex items-center gap-2 text-lg font-bold"><BadgeCheck className="size-5 text-link" aria-hidden />So far</h2>
        <dl className="glass grid gap-x-8 rounded-2xl px-5 py-2 sm:grid-cols-2">
          {numbers.map(([name, value]) => (
            <div key={name} className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0">
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {plans && <p className="mt-2 text-xs text-muted">Plans switched on in demo checkout are counted too.</p>}
      </section>
      {overview.failing.length > 0 && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-moderate/50 p-4 text-sm">
          <FileWarning className="mt-0.5 size-4 shrink-0 text-moderate" aria-hidden />
          <span>These news sources failed to update: {overview.failing.join(', ')}. <button type="button" onClick={() => open('sources')} className="cursor-pointer text-link underline underline-offset-4">Open news sources</button></span>
        </p>
      )}
    </div>
  );
}
