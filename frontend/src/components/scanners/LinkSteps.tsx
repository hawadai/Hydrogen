/** What the link scanner did, step by step. Every line comes from the server when that step has really finished. */
import { Check, CircleHelp, Loader2, Minus, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { LinkStep, ScanResult } from '../../types/api';
import { cx } from '../ui/primitives';
import { GoogleNotice } from './OnlineChecks';

type Mark = 'busy' | 'clear' | 'flagged' | 'none' | 'skipped';
interface Test { code: string; title: string; state: 'flagged' | 'clear' | 'skipped' }
interface Entry { source: string; state: 'listed' | 'not_listed' | 'unavailable'; ms?: number | null }
interface List extends Entry { date: string; stale: boolean }

const MARKS = {
  busy: { icon: Loader2, tone: 'text-link', box: 'bg-raised' },
  clear: { icon: Check, tone: 'text-low', box: 'bg-low/15' },
  flagged: { icon: TriangleAlert, tone: 'text-high', box: 'bg-high/15' },
  none: { icon: CircleHelp, tone: 'text-moderate', box: 'bg-moderate/15' },
  skipped: { icon: Minus, tone: 'text-muted', box: 'bg-raised' },
} as const;
const STATE_MARK = { listed: 'flagged', not_listed: 'clear', unavailable: 'none' } as const;

function Icon({ mark, small }: { mark: Mark; small?: boolean }) {
  const { icon: Shape, tone, box } = MARKS[mark];
  return (
    <span key={mark} className={cx('flex shrink-0 items-center justify-center rounded-full', mark !== 'busy' && 'pop-in', small ? 'size-5' : cx('size-8', box), tone)}>
      <Shape className={cx(small ? 'size-4' : 'size-4.5', mark === 'busy' && 'animate-spin')} aria-hidden />
    </span>
  );
}

function Step({ mark, title, note, last, children }: { mark: Mark; title: string; note?: string; last?: boolean; children?: ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && <span aria-hidden className="absolute bottom-1 left-4 top-9 w-px bg-line" />}
      <Icon mark={mark} />
      <div className="min-w-0 flex-1 pt-1">
        <p className="font-semibold">{title}</p>
        {note && <p className="break-words text-sm text-muted">{note}</p>}
        {children}
      </div>
    </li>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface text-sm">{children}</ul>;
}

function Row({ mark, name, answer }: { mark: Mark; name: string; answer: string }) {
  return (
    <li className="flex min-h-10 items-center gap-2 px-3 py-1.5">
      <Icon mark={mark} small />
      <span className="min-w-27 flex-1 break-words">{name}</span>
      <span className={cx('text-right text-xs', mark === 'flagged' ? 'font-semibold text-high' : 'text-muted')}>{answer}</span>
    </li>
  );
}

export function LinkSteps({ steps, result, asked }: { steps: LinkStep[]; result: ScanResult | null; asked: boolean }) {
  const { t } = useTranslation();
  const read = steps.find((s) => s.step === 'read');
  const tests = (read?.tests ?? []) as Test[];
  const lists = (read?.phishing_lists ?? []) as List[];
  const names = read?.services ?? [];
  const answers = steps.filter((s) => s.step === 'service') as Entry[];
  const online = result?.details.online as { sources: Entry[]; age_days: number | null; exists: boolean | null } | undefined;

  const checks = [...lists, ...answers];
  const flagged = checks.filter((c) => c.state === 'listed').length;
  const answered = checks.filter((c) => c.state !== 'unavailable').length;
  const hits = tests.filter((x) => x.state === 'flagged');
  const ran = tests.filter((x) => x.state !== 'skipped').length;
  const found = (list: Entry[]): Mark => (list.some((x) => x.state === 'listed') ? 'flagged' : list.some((x) => x.state === 'not_listed') ? 'clear' : 'none');
  const servicesMark: Mark = !read ? 'busy' : !names.length ? 'skipped' : answers.length < names.length ? 'busy' : found(answers);
  const fresh = online?.age_days !== null && online?.age_days !== undefined && online.age_days <= 30;
  const registryMark: Mark = !names.length && read ? 'skipped' : !online ? 'busy' : online.exists === false || fresh ? 'flagged' : online.age_days === null ? 'none' : 'clear';
  const skipped = t(asked ? 'link.steps.noName' : 'link.steps.off');

  return (
    <section aria-label={t('link.steps.title')} className="space-y-4">
      {result && checks.length > 0 && (
        <div className={cx('flex items-center gap-4 rounded-2xl border p-4', flagged ? 'border-high/40 bg-high/10' : 'border-line bg-surface')}>
          <p className={cx('shrink-0 text-3xl font-bold tabular-nums', flagged ? 'text-high' : 'text-fg')}>
            {flagged}
            <span className="text-lg font-semibold text-muted"> / {answered}</span>
          </p>
          <div className="min-w-0">
            <p className="font-semibold">{t(flagged ? 'link.steps.flagged' : 'link.steps.notFlagged', { count: flagged })}</p>
            <p className="text-sm text-muted">{t(flagged ? 'link.steps.flaggedNote' : 'link.list.note')}</p>
          </div>
        </div>
      )}
      <h3 className="font-semibold">{t('link.steps.title')}</h3>
      <ol aria-live="off">
        <Step mark={!read ? 'busy' : 'clear'} title={t('link.steps.read')} note={read?.domain ? `${t('link.domain')}: ${read.domain}` : undefined} />
        <Step mark={!read ? 'busy' : hits.length ? 'flagged' : 'clear'} title={t('link.steps.tests')} note={read && t('link.steps.testsNote', { found: hits.length, total: ran })}>
          {hits.length > 0 && <Rows>{hits.map((x) => <Row key={x.code} mark="flagged" name={x.title} answer={t('link.steps.states.flagged')} />)}</Rows>}
          {tests.length > hits.length && (
            <details className="mt-1 text-sm">
              <summary className="min-h-11 cursor-pointer py-2.5 text-link">{t('link.steps.allTests')}</summary>
              <Rows>{tests.map((x) => <Row key={x.code} mark={x.state} name={x.title} answer={t(`link.steps.states.${x.state}`)} />)}</Rows>
            </details>
          )}
        </Step>
        <Step mark={!read ? 'busy' : lists.length ? found(lists) : 'skipped'} title={t('link.steps.lists')} note={t('link.steps.listsNote')}>
          {lists.length > 0 && (
            <Rows>
              {lists.map((x) => <Row key={x.source} mark={STATE_MARK[x.state]} name={x.date ? `${x.source} (${x.date}${x.stale ? `, ${t('link.steps.old')}` : ''})` : x.source} answer={t(`link.states.${x.state}`)} />)}
            </Rows>
          )}
        </Step>
        <Step mark={servicesMark} title={t('link.steps.services')} note={read && !names.length ? skipped : names.length ? t('link.steps.servicesNote', { done: answers.length, total: names.length }) : undefined}>
          {names.length > 0 && (
            <Rows>
              {names.map((name) => {
                const entry = answers.find((x) => x.source === name);
                const time = entry?.ms ? ` · ${(entry.ms / 1000).toFixed(1)} s` : '';
                return <Row key={name} mark={entry ? STATE_MARK[entry.state] : 'busy'} name={name} answer={entry ? t(`link.states.${entry.state}`) + time : t('link.steps.asking')} />;
              })}
            </Rows>
          )}
          {answers.some((x) => x.source === 'Google Safe Browsing' && x.state === 'listed') && <GoogleNotice />}
        </Step>
        <Step mark={registryMark} last title={t('link.steps.registry')} note={registryMark === 'skipped' ? skipped : !online ? undefined : online.exists === false ? t('link.steps.missing') : online.age_days === null ? t('link.ageUnknown') : t('link.age', { count: online.age_days, days: online.age_days.toLocaleString() })} />
      </ol>
    </section>
  );
}
