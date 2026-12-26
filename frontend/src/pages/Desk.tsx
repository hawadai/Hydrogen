/**
 * Demonstration case desk: a separate-looking site that shows how a police cyber unit could receive community reports.
 * It must never look like, or claim to be, Nepal Police: made-up name, own look, no emblem, and a notice that cannot be closed.
 * English only, like the admin area.
 */
import axios from 'axios';
import { ArrowLeft, ArrowRight, FolderOpen, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CYBER_BUREAU } from '../components/scam/Categories';
import { SkeletonLoader } from '../components/ui/feedback';
import { Button, cx, Input, Textarea } from '../components/ui/primitives';
import i18n from '../locales';
import type { Row } from '../services/admin';
import { errorMessage } from '../services/api';
import { scamClient } from '../services/scam';
import { dateTime } from '../utils/format';

const TOKEN = 'cs.desk'; // apart from the admin session, as on a separate site
const PAGE = 25;
const STATES = [
  { key: 'new', label: 'New' },
  { key: 'reviewing', label: 'Reviewing' },
  { key: 'investigating', label: 'Investigating' },
  { key: 'closed', label: 'Closed' },
] as const;
const CHECKED: Record<string, string> = { waiting: 'Not checked by CyberSaathi yet', approved: 'Checked by CyberSaathi, not verified', verified: 'Verified by CyberSaathi' };
const label = (state: string) => STATES.find((s) => s.key === state)?.label ?? state;
const number = (id: number) => `DEMO-${String(id).padStart(5, '0')}`;
const words = (value: string) => value.replace(/_/g, ' ');
const en = i18n.getFixedT('en') as unknown as (key: string, options?: object) => string;
const category = (slug: string) => en(`categories.${slug}`, { defaultValue: words(slug) });

async function ask<T = Row>(method: string, url: string, data?: unknown): Promise<T> {
  return (await scamClient.request<T>({ method, url, data, headers: { Authorization: `Bearer ${sessionStorage.getItem(TOKEN) ?? ''}` } })).data;
}

function Notice() {
  return (
    <div role="note" className="sticky top-0 z-10 bg-[#f2b705] text-[#1b1d22]">
      <p className="mx-auto flex max-w-6xl items-start gap-2 px-4 py-2.5 text-sm font-medium">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Demonstration only. This is not Nepal Police, and nothing here is sent to the police. To report a real cybercrime, use the{' '}
          <a href={CYBER_BUREAU} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-4">Nepal Police Cyber Bureau</a>.
        </span>
      </p>
    </div>
  );
}

function State({ state }: { state: string }) {
  const tone = { new: 'bg-[#ff9b6b] text-[#33130a]', reviewing: 'bg-[#4d3f10] text-[#ffe08a]', investigating: 'bg-[#33386b] text-[#d5d9ff]', closed: 'bg-[#3b3f48] text-[#dcdee2]' }[state];
  return <span className={cx('shrink-0 rounded px-2 py-0.5 text-xs font-semibold', tone)}>{label(state)}</span>;
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      sessionStorage.setItem(TOKEN, (await ask('post', '/admin/login', form)).token);
      onDone();
    } catch (problem) {
      setError(errorMessage(problem));
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-10 py-10 lg:grid-cols-[1fr_22rem] lg:py-16">
      <div className="max-w-xl">
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">See where a scam report could go next</h1>
        <p className="mt-4 text-muted">
          CyberSaathi built this made-up case desk to show how a cybercrime unit could work with reports from the public. No police force runs it or has approved it.
        </p>
        <ol className="mt-8 border-l-2 border-line">
          {[
            ['Someone sends a report on CyberSaathi', 'Names, codes and numbers we recognise are removed before it is saved.'],
            ['It arrives here and in the CyberSaathi admin', 'Both see the same report at the same moment.'],
            ['An officer works on the case', 'They set its progress and write notes. The CyberSaathi team sees the progress.'],
          ].map(([title, text]) => (
            <li key={title} className="relative pb-6 pl-6 last:pb-0">
              <span className="absolute -left-[7px] top-1.5 size-3 rounded-full bg-[#f2b705]" aria-hidden />
              <p className="font-semibold">{title}</p>
              <p className="mt-0.5 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
      <form onSubmit={(e) => void submit(e)} className="h-fit space-y-4 rounded-lg border border-line bg-surface p-5">
        <div>
          <h2 className="text-lg font-bold">Demo sign in</h2>
          <p className="mt-1 text-sm text-muted">Use the account the CyberSaathi team gave you. Never type a real police or personal password here.</p>
        </div>
        <Input label="User name" autoComplete="username" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <Input label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        {error && <p role="alert" className="text-sm text-high">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>Open the case desk</Button>
      </form>
    </div>
  );
}

function CaseView({ item, onSave, onBack }: { item: Row; onSave: (id: number, body: object) => Promise<Row | null>; onBack: () => void }) {
  const [note, setNote] = useState<string>(item.note);
  const [busy, setBusy] = useState(false);
  const save = async (body: object) => {
    setBusy(true);
    const changed = await onSave(item.id, body);
    if (changed && 'note' in body) setNote(changed.note); // what was really saved, without private details
    setBusy(false);
  };
  const facts = [
    ['Received', dateTime(item.received)],
    ['CyberSaathi check', CHECKED[item.checked]],
    ['Province', item.province ? en(`provinces.${item.province}`) : 'Not given'],
    ['How it reached them', en(`scam.platforms.${item.platform}`, { defaultValue: words(item.platform) })],
    ['Reported number or link', item.identifier],
    ['Pretended to be', item.brand && words(item.brand)],
    ['Money lost', item.amount_npr ? `Rs ${Number(item.amount_npr).toLocaleString()}` : null],
    ['Date it happened', item.incident_date],
  ].filter(([, value]) => value);
  return (
    <article className="space-y-6 rounded-lg border border-line bg-surface p-5 sm:p-6">
      <button type="button" onClick={onBack} className="-ml-1 flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium text-link lg:hidden">
        <ArrowLeft className="size-4" aria-hidden />All cases
      </button>
      <header>
        <p className="flex items-center gap-3 text-sm tabular-nums text-muted">{number(item.id)}<State state={item.state} /></p>
        <h2 className="mt-1 text-xl font-bold">{category(item.category)}</h2>
      </header>
      <p className="whitespace-pre-line break-words">{item.description}</p>
      {item.message && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Message they received</h3>
          <p className="whitespace-pre-line break-words rounded bg-raised p-3 text-sm">{item.message}</p>
        </div>
      )}
      <dl className="grid gap-x-8 gap-y-3 border-y border-line py-4 text-sm sm:grid-cols-2">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-muted">{name}</dt>
            <dd className="break-words font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <fieldset disabled={busy}>
        <legend className="mb-2 text-sm font-semibold">Progress</legend>
        <div className="flex flex-wrap gap-2">
          {STATES.map(({ key, label: text }) => (
            <button key={key} type="button" aria-pressed={item.state === key} onClick={() => item.state !== key && void save({ state: key })} className={cx('min-h-11 cursor-pointer rounded border px-4 text-sm font-semibold', item.state === key ? 'border-transparent bg-primary text-on-primary' : 'border-line hover:bg-raised')}>
              {text}
            </button>
          ))}
        </div>
      </fieldset>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save({ note }); }}>
        <Textarea label="Case note" hint="Phone numbers, emails and codes are removed when you save." value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={busy || note === item.note}>Save note</Button>
      </form>
      {item.updated_by && <p className="text-xs text-muted">Last changed by {item.updated_by}, {dateTime(item.updated_at)}</p>}
    </article>
  );
}

function Cases({ onSignOut }: { onSignOut: () => void }) {
  const [data, setData] = useState<Row | null>(null);
  const [problem, setProblem] = useState('');
  const [state, setState] = useState('');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current; // a slow answer for an older filter is ignored
    try {
      const next = await ask('get', `/desk/cases?state=${state}&offset=${offset}&q=${encodeURIComponent(q)}`);
      if (mine !== latest.current) return;
      setData(next);
      setProblem('');
    } catch (error) {
      if (mine !== latest.current) return;
      if (axios.isAxiosError(error) && error.response?.status === 401) onSignOut();
      else setProblem(errorMessage(error));
    }
  }, [state, offset, q, onSignOut]);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === 'visible' && void load(), 10_000); // new reports appear by themselves
    return () => window.clearInterval(id);
  }, [load]);
  useEffect(() => {
    const id = window.setTimeout(() => { setQ(typed.trim()); setOffset(0); }, 300);
    return () => window.clearTimeout(id);
  }, [typed]);

  const save = async (id: number, body: object): Promise<Row | null> => {
    setSaved('');
    try {
      const { case: changed } = await ask('patch', `/desk/cases/${id}`, body);
      setData((now) => now && { ...now, items: now.items.map((c: Row) => (c.id === id ? changed : c)) });
      setSaved(`${number(id)} saved`);
      void load();
      return changed;
    } catch (error) {
      setProblem(errorMessage(error));
      return null;
    }
  };

  if (!data) return problem ? <p role="alert" className="py-16">{problem} <button type="button" className="cursor-pointer text-link underline" onClick={() => void load()}>Try again</button></p> : <div className="py-10"><SkeletonLoader lines={8} /></div>;
  const counts = data.counts as Record<string, number>;
  const all = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const item = data.items.find((c: Row) => c.id === picked) as Row | undefined;
  return (
    <div className="py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Cases</h1>
        <p className="flex items-center gap-1.5 text-sm text-muted"><RefreshCw className="size-3.5" aria-hidden />Updates every 10 seconds</p>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-line">
        <div role="group" aria-label="Which cases" className="-mb-px flex flex-wrap gap-x-5">
          {[{ key: '', label: 'All' }, ...STATES].map(({ key, label: text }) => (
            <button key={key} type="button" aria-pressed={state === key} onClick={() => { setState(key); setOffset(0); }} className={cx('min-h-11 cursor-pointer border-b-2 text-sm font-semibold', state === key ? 'border-[#f2b705]' : 'border-transparent text-muted hover:text-fg')}>
              {text} <span className="tabular-nums">{key ? counts[key] ?? 0 : all}</span>
            </button>
          ))}
        </div>
        <div className="w-full pb-3 sm:w-64"><Input label="Search words or a case number" type="search" maxLength={80} value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
      </div>
      <p role="status" className="sr-only">{saved}</p>
      {problem && <p role="alert" className="mt-4 text-sm text-high">{problem}</p>}
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
        <div className={cx(item && 'hidden lg:block')}>
          {data.items.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {data.items.map((c: Row) => (
                <li key={c.id}>
                  <button type="button" aria-current={c.id === picked || undefined} onClick={() => setPicked(c.id)} className={cx('w-full cursor-pointer px-4 py-3 text-left', c.id === picked ? 'bg-raised' : 'hover:bg-raised/60')}>
                    <span className="flex items-center justify-between gap-3 text-xs tabular-nums text-muted">{number(c.id)}<State state={c.state} /></span>
                    <span className="mt-1 block font-semibold">{category(c.category)}</span>
                    <span className="line-clamp-2 break-words text-sm text-muted">{c.description}</span>
                    <span className="mt-1 block text-xs text-muted">{dateTime(c.received)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
              {q || state ? 'No case matches.' : 'No reports yet. A case appears here as soon as someone sends the Report a Scam form on CyberSaathi.'}
            </p>
          )}
          {data.total > PAGE && (
            <div className="mt-3 flex items-center justify-between text-sm">
              <Button variant="secondary" disabled={!offset} onClick={() => setOffset(offset - PAGE)}><ArrowLeft className="size-4" aria-hidden />Newer</Button>
              <span className="text-muted">{offset + 1} to {Math.min(offset + PAGE, data.total)} of {data.total}</span>
              <Button variant="secondary" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Older<ArrowRight className="size-4" aria-hidden /></Button>
            </div>
          )}
        </div>
        {item ? <CaseView key={item.id} item={item} onSave={save} onBack={() => setPicked(null)} /> : (
          <p className="hidden rounded-lg border border-dashed border-line px-4 py-24 text-center text-muted lg:block">Pick a case to read it.</p>
        )}
      </div>
    </div>
  );
}

export default function Desk() {
  const [open, setOpen] = useState(() => Boolean(sessionStorage.getItem(TOKEN)));
  const signOut = useCallback(() => {
    sessionStorage.removeItem(TOKEN);
    setOpen(false);
  }, []);
  useEffect(() => {
    const before = document.title;
    document.title = 'Cyber Crime Desk (demonstration)';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.append(robots);
    return () => {
      document.title = before;
      robots.remove();
    };
  }, []);
  return (
    <div className="desk flex min-h-dvh flex-col bg-bg text-fg">
      <Notice />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 py-2">
          <p className="flex items-center gap-3">
            <FolderOpen className="size-6 shrink-0 text-[#f2b705]" aria-hidden />
            <span className="leading-tight"><span className="block font-bold">Cyber Crime Desk</span><span className="block text-xs text-muted">A demonstration by CyberSaathi</span></span>
          </p>
          {open && <button type="button" onClick={() => void ask('post', '/admin/logout', {}).catch(() => undefined).finally(signOut)} className="min-h-11 shrink-0 cursor-pointer rounded px-3 text-sm font-semibold hover:bg-raised">Sign out</button>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4">{open ? <Cases onSignOut={signOut} /> : <SignIn onDone={() => setOpen(true)} />}</main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-5 text-sm text-muted">A made-up desk for showing an idea. Not a police website, and not connected to Nepal Police or the Government of Nepal. <a href="/" className="text-link underline underline-offset-4">CyberSaathi</a></p>
      </footer>
    </div>
  );
}
