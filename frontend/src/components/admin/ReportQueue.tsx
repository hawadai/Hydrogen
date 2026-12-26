/** Community reports: read, then approve, verify or reject. English only, like the rest of the admin area. */
import { BadgeCheck, Check, ChevronLeft, ChevronRight, Image as ImageIcon, Search, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { file, useRows, type Act, type Row } from '../../services/admin';
import { errorMessage } from '../../services/api';
import { dateTime } from '../../utils/format';
import { SkeletonLoader } from '../ui/feedback';
import { Button, cx, Input, Select, Textarea } from '../ui/primitives';

const VIEWS = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'duplicate', label: 'Copies' },
  { key: 'fraudulent', label: 'Fake' },
  { key: 'all', label: 'All' },
] as const;
const PAGE = 20;
const words = (value: string) => value.replace(/_/g, ' ');

function State({ r }: { r: Row }) {
  const [text, tone] =
    r.moderation === 'pending' ? ['Waiting for review', 'border-moderate/40 bg-moderate/10 text-moderate']
    : r.moderation !== 'approved' ? [r.moderation === 'fraudulent' ? 'Fake report' : r.moderation === 'duplicate' ? `Copy of #${r.duplicate_of}` : 'Rejected', 'border-high/40 bg-high/10 text-high']
    : r.status === 'verified' ? ['Public, verified', 'border-low/40 bg-low/10 text-low']
    : r.status === 'archived' ? ['Archived, not public', 'border-line text-muted']
    : [`Public, ${words(r.status)}`, 'border-line text-fg'];
  return <span className={cx('rounded-full border px-2.5 py-1 text-xs font-semibold', tone)}>{text}</span>;
}

function ReportItem({ r, act, isAdmin }: { r: Row; act: Act; isAdmin: boolean }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [summary, setSummary] = useState<string>(r.public_summary ?? '');
  const [into, setInto] = useState('');
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(image), [image]);

  const patch = async (body: object, done: string) => {
    setBusy(true);
    await act('patch', `reports/${r.id}`, body, done);
    setBusy(false);
  };
  const approve = (status: 'verified' | 'unverified') =>
    patch({ moderation: 'approved', status, public_summary: summary.trim() || null }, status === 'verified' ? 'Approved and marked verified' : 'Approved. It is public now');
  const facts = [
    ['How it reached them', t(`scam.platforms.${r.platform}`, { defaultValue: words(r.platform) })],
    ['Reported', r.identifier && `${r.identifier} (${words(r.identifier_type)})`],
    ['Pretended to be', r.brand && words(r.brand)],
    ['Money lost', r.amount_npr ? `Rs ${Number(r.amount_npr).toLocaleString()}` : null],
    ['Date it happened', r.incident_date],
    ['Risk', r.risk],
    ['Demo desk', r.desk && words(r.desk)],
    ['Added by', r.source_type === 'import' ? 'File import' : null],
  ].filter(([, value]) => value);

  return (
    <li className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <State r={r} />
        <span className="font-semibold">{t(`categories.${r.category}`, { defaultValue: words(r.category) })}</span>
        <span className="text-muted">#{r.id}, {r.province ? t(`provinces.${r.province}`) : 'no province'}, {dateTime(r.created_at)}</span>
      </div>
      <p className="whitespace-pre-line break-words">{r.description}</p>
      {r.message && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Message they received</p>
          <p className="whitespace-pre-line break-words rounded-xl bg-raised p-3 text-sm">{r.message}</p>
        </div>
      )}
      {r.extra && <p className="break-words text-sm text-muted">{r.extra}</p>}
      {facts.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt className="text-xs text-muted">{name}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {r.evidence && (image ? (
        <img src={image} alt="Submitted screenshot" className="max-h-96 rounded-xl border border-line" />
      ) : (
        <Button variant="secondary" onClick={() => file(`reports/${r.id}/evidence`).then((blob) => setImage(URL.createObjectURL(blob))).catch((e) => toast(errorMessage(e)))}>
          <ImageIcon className="size-4" aria-hidden />View screenshot
        </Button>
      ))}

      <div className="flex flex-wrap gap-2">
        {r.moderation === 'pending' && (
          <>
            <Button disabled={busy} onClick={() => approve('unverified')}><Check className="size-4" aria-hidden />Approve</Button>
            <Button disabled={busy} variant="secondary" onClick={() => approve('verified')}><BadgeCheck className="size-4 text-low" aria-hidden />Approve as verified</Button>
            <Button disabled={busy} variant="danger" onClick={() => patch({ moderation: 'rejected' }, 'Rejected')}><X className="size-4" aria-hidden />Reject</Button>
          </>
        )}
        {r.moderation === 'approved' && (
          <>
            {r.status === 'verified'
              ? <Button disabled={busy} variant="secondary" onClick={() => patch({ status: 'unverified' }, 'Marked unverified')}>Remove verified mark</Button>
              : <Button disabled={busy} onClick={() => patch({ status: 'verified' }, 'Marked verified')}><BadgeCheck className="size-4" aria-hidden />Mark verified</Button>}
            <Button disabled={busy} variant="danger" onClick={() => patch({ moderation: 'rejected' }, 'Taken down')}><X className="size-4" aria-hidden />Take down</Button>
          </>
        )}
        {!['pending', 'approved'].includes(r.moderation) && (
          <Button disabled={busy} variant="secondary" onClick={() => patch({ moderation: 'pending', status: 'unverified' }, 'Moved back to waiting')}><Undo2 className="size-4" aria-hidden />Move back to waiting</Button>
        )}
      </div>

      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-link">Edit public text and more</summary>
        <div className="mt-2 space-y-3">
          <Textarea label="Public text (replaces what the person wrote)" hint="Leave out names, numbers and other private details. Empty shows the person's own words." className="min-h-24" value={summary} maxLength={600} onChange={(e) => setSummary(e.target.value)} />
          <Button disabled={busy} variant="secondary" onClick={() => patch({ public_summary: summary.trim() || null }, 'Public text saved')}>Save public text</Button>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Risk" value={r.risk ?? ''} onChange={(e) => patch({ risk: e.target.value || null }, 'Risk saved')} options={['', 'critical', 'high', 'medium', 'low'].map((v) => ({ value: v, label: v || 'not set' }))} />
            <Select label="Verification" value={r.status} onChange={(e) => patch({ status: e.target.value }, 'Verification saved')} options={['unverified', 'under_review', 'verified', 'archived', ...(r.status === 'rejected' ? ['rejected'] : [])].map((v) => ({ value: v, label: words(v) }))} />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Input label="Copy of report number" inputMode="numeric" value={into} onChange={(e) => setInto(e.target.value.replace(/\D/g, ''))} />
            <Button variant="secondary" disabled={!into || busy} onClick={() => patch({ duplicate_of: Number(into) }, 'Marked as a copy')}>Mark as copy</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {r.moderation !== 'fraudulent' && <Button disabled={busy} variant="secondary" onClick={() => patch({ moderation: 'fraudulent' }, 'Marked as fake')}>Mark as fake</Button>}
            {isAdmin && <Button disabled={busy} variant="danger" onClick={() => window.confirm(`Permanently delete report #${r.id}? This cannot be undone.`) && act('delete', `reports/${r.id}`, {}, 'Deleted')}>Delete forever</Button>}
          </div>
        </div>
      </details>
    </li>
  );
}

export function ReportQueue({ isAdmin, counts, onChanged }: { isAdmin: boolean; counts: Record<string, number>; onChanged: () => void }) {
  const [view, setView] = useState<string>('pending');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, act } = useRows(`reports?moderation=${view}&offset=${offset}&q=${encodeURIComponent(q)}`);
  const change: Act = async (...args) => {
    const result = await act(...args);
    onChanged();
    return result;
  };
  useEffect(() => {
    const id = window.setTimeout(() => {
      setQ(typed.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(id);
  }, [typed]);
  // Handling the last report of a later page leaves that page empty.
  useEffect(() => {
    if (data && !data.items.length && offset > 0) setOffset(Math.max(0, offset - PAGE));
  }, [data, offset]);
  const all = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <section aria-label="Community reports" className="space-y-4">
      <div role="group" aria-label="Which reports" className="flex flex-wrap gap-1.5">
        {VIEWS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setOffset(0); }} className={cx('flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold', view === key ? 'border-transparent bg-primary text-on-primary' : 'border-line text-muted hover:text-fg')}>
            {label}
            <span className="tabular-nums opacity-80">{key === 'all' ? all : counts[key] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="relative">
        <Input label="Search words or a report number" type="search" value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} className="pr-10" />
        <Search className="pointer-events-none absolute bottom-3.5 right-3.5 size-4 text-muted" aria-hidden />
      </div>
      {view === 'pending' && (
        <p className="rounded-xl bg-raised p-3 text-sm text-muted">
          <strong className="text-fg">Approve</strong> shows the report on the public Scam Reports page, labelled Unverified. Choose <strong className="text-fg">Approve as verified</strong> only when you have proof that it is true. <strong className="text-fg">Reject</strong> keeps it private.
        </p>
      )}
      {!data ? <SkeletonLoader lines={6} /> : data.items.length ? (
        <ul className="space-y-4">{data.items.map((r: Row) => <ReportItem key={`${r.id}-${r.moderation}-${r.status}`} r={r} act={change} isAdmin={isAdmin} />)}</ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-muted">
          {q ? 'No report matches this search.' : view === 'pending' ? 'No reports are waiting. New ones appear here when someone sends the Report a Scam form.' : 'No reports here.'}
        </p>
      )}
      {data && data.total > PAGE && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <Button variant="secondary" disabled={!offset} onClick={() => setOffset(offset - PAGE)}><ChevronLeft className="size-4" aria-hidden />Newer</Button>
          <span className="text-muted">{offset + 1} to {Math.min(offset + PAGE, data.total)} of {data.total}</span>
          <Button variant="secondary" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Older<ChevronRight className="size-4" aria-hidden /></Button>
        </div>
      )}
    </section>
  );
}
