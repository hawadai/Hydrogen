/** Moderator and administrator panel (English only). */
import axios from 'axios';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CYBER_BUREAU } from '../components/scam/Categories';
import { Button, Card, Input, Select, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { errorMessage } from '../services/api';
import { scamClient } from '../services/scam';
import { PROVINCES } from '../types/api';
import { dateTime } from '../utils/format';

const TOKEN = 'cs.admin';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

async function call<T = Row>(method: string, path: string, data?: unknown): Promise<T> {
  const headers = { Authorization: `Bearer ${sessionStorage.getItem(TOKEN) ?? ''}` };
  const response = await scamClient.request<T>({ method, url: `/admin/${path}`, data: data ?? (method === 'get' ? undefined : {}), headers });
  return response.data;
}

const toOptions = (values: readonly string[], empty?: string) => [...(empty !== undefined ? [{ value: '', label: empty }] : []), ...values.map((v) => ({ value: v, label: v.replace(/_/g, ' ') }))];

/** Loads a list and gives back a way to reload it after a change. */
function useRows(path: string) {
  const [data, setData] = useState<Row | null>(null);
  const { toast } = useApp();
  const reload = useCallback(() => call('get', path).then(setData).catch((e) => toast(errorMessage(e))), [path, toast]);
  useEffect(() => {
    setData(null);
    void reload();
  }, [reload]);
  /** Runs a change, reports the result and reloads. */
  const act = async (method: string, url: string, body?: unknown, done = 'Saved') => {
    try {
      const result = await call(method, url, body);
      toast(done);
      await reload();
      return result;
    } catch (error) {
      toast(errorMessage(error));
      return null;
    }
  };
  return { data, reload, act };
}

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [state, setState] = useState<Row | null>(null);
  const [form, setForm] = useState({ username: '', password: '', setup_key: '' });
  const [error, setError] = useState('');
  const load = () => call('get', 'state').then(setState).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);
  const setup = state?.needs_setup;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (setup) await call('post', 'setup', form);
      const result = await call<Row>('post', 'login', { username: form.username, password: form.password });
      sessionStorage.setItem(TOKEN, result.token);
      onSignedIn();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-xl font-bold">{setup ? 'Create the first administrator' : 'Staff sign in'}</h1>
      {setup && !state?.setup_enabled ? (
        <p className="mt-3 text-sm text-muted">
          No administrator exists yet. Set <code>ADMIN_SETUP_KEY</code> on the server (and redeploy), or run <code>python admin_user.py yourname</code> in the backend folder with the live <code>DATABASE_URL</code>.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          {setup && <Input label="Setup key" type="password" autoComplete="off" {...field('setup_key')} />}
          <Input label="User name" autoComplete="username" {...field('username')} />
          <Input label={setup ? 'Password (12 characters or more)' : 'Password'} type="password" autoComplete={setup ? 'new-password' : 'current-password'} {...field('password')} />
          {error && <p role="alert" className="text-sm text-high">{error}</p>}
          <Button type="submit">{setup ? 'Create account' : 'Sign in'}</Button>
        </form>
      )}
    </Card>
  );
}

function Item({ children }: { children: ReactNode }) {
  return <li className="space-y-2 rounded-xl border border-line p-3 text-sm">{children}</li>;
}

function Report({ r, act, isAdmin }: { r: Row; act: ReturnType<typeof useRows>['act']; isAdmin: boolean }) {
  const { toast } = useApp();
  const [summary, setSummary] = useState<string>(r.public_summary ?? '');
  const [into, setInto] = useState('');
  const [image, setImage] = useState('');
  const patch = (body: object) => act('patch', `reports/${r.id}`, body);
  const evidence = async () => {
    try {
      const response = await scamClient.get(`/admin/reports/${r.id}/evidence`, { responseType: 'blob', headers: { Authorization: `Bearer ${sessionStorage.getItem(TOKEN)}` } });
      setImage(URL.createObjectURL(response.data));
    } catch (error) {
      toast(errorMessage(error));
    }
  };
  return (
    <Item>
      <p className="font-semibold">#{r.id} · {r.category} · {r.province ?? 'no province'} · {dateTime(r.created_at)}</p>
      <p className="text-muted">{r.moderation} · {r.status} · {r.platform} · {r.brand ?? 'no brand'} · {r.amount_npr ? `Rs ${r.amount_npr}` : 'no loss'} · {r.source_type}{r.duplicate_of ? ` · copy of #${r.duplicate_of}` : ''}</p>
      <p className="whitespace-pre-line break-words">{r.description}</p>
      {r.message && <p className="break-words rounded-lg bg-raised p-2">{r.message}</p>}
      {r.extra && <p className="break-words text-muted">{r.extra}</p>}
      {r.evidence && (image ? <img src={image} alt="Submitted screenshot" className="max-h-96 rounded-lg border border-line" /> : <Button variant="ghost" onClick={evidence}>View screenshot</Button>)}
      <Textarea label="Public summary (shown in the live feed; no private details)" value={summary} maxLength={600} onChange={(e) => setSummary(e.target.value)} />
      <div className="grid gap-2 sm:grid-cols-3">
        <Select label="Verification" value={r.status} onChange={(e) => patch({ status: e.target.value })} options={toOptions(['unverified', 'under_review', 'verified', 'archived', 'rejected'])} />
        <Select label="Risk" value={r.risk ?? ''} onChange={(e) => patch({ risk: e.target.value || null })} options={toOptions(['critical', 'high', 'medium', 'low'], 'not set')} />
        <Input label="Merge into report #" inputMode="numeric" value={into} onChange={(e) => setInto(e.target.value.replace(/\D/g, ''))} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => patch({ moderation: 'approved', public_summary: summary || null })}>Approve</Button>
        <Button variant="secondary" onClick={() => patch({ public_summary: summary || null })}>Save summary</Button>
        <Button variant="secondary" onClick={() => patch({ moderation: 'rejected' })}>Reject</Button>
        <Button variant="secondary" onClick={() => patch({ moderation: 'fraudulent' })}>Mark fraudulent</Button>
        <Button variant="secondary" disabled={!into} onClick={() => patch({ duplicate_of: Number(into) })}>Merge as duplicate</Button>
        {isAdmin && <Button variant="danger" onClick={() => window.confirm(`Permanently delete report #${r.id}? This cannot be undone.`) && act('delete', `reports/${r.id}`, {}, 'Deleted')}>Delete</Button>}
      </div>
    </Item>
  );
}

function Reports({ isAdmin }: { isAdmin: boolean }) {
  const [moderation, setModeration] = useState('pending');
  const [offset, setOffset] = useState(0);
  const { data, act } = useRows(`reports?moderation=${moderation}&offset=${offset}`);
  return (
    <>
      <Select label="Show" value={moderation} onChange={(e) => { setModeration(e.target.value); setOffset(0); }} options={toOptions(['pending', 'approved', 'rejected', 'duplicate', 'fraudulent', 'all'])} />
      <ul className="mt-3 space-y-3">{data?.items.map((r: Row) => <Report key={r.id} r={r} act={act} isAdmin={isAdmin} />)}</ul>
      {data && !data.items.length && <p className="py-4 text-sm text-muted">Nothing here.</p>}
      <div className="mt-3 flex gap-2">
        {offset > 0 && <Button variant="secondary" onClick={() => setOffset(offset - 20)}>Newer</Button>}
        {data?.items.length === 20 && <Button variant="secondary" onClick={() => setOffset(offset + 20)}>Older</Button>}
      </div>
    </>
  );
}

function Pattern({ p, act }: { p: Row; act: ReturnType<typeof useRows>['act'] }) {
  const [text, setText] = useState<string>(p.text);
  const patch = (body: object) => act('patch', `patterns/${p.id}`, body);
  return (
    <Item>
      <p className="text-muted">{p.category} · reported {p.count}× · {p.verification} · {p.status}</p>
      <Textarea label="Message (remove any private detail before approving)" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => patch({ text, status: 'approved' })}>Approve for library</Button>
        <Button variant="secondary" onClick={() => patch({ status: 'hidden' })}>Hide</Button>
        <Button variant="secondary" onClick={() => patch({ verification: p.verification === 'verified' ? 'unconfirmed' : 'verified' })}>{p.verification === 'verified' ? 'Mark unconfirmed' : 'Mark verified (needs evidence)'}</Button>
      </div>
    </Item>
  );
}

function Messages() {
  const [status, setStatus] = useState('pending');
  const { data, act } = useRows(`patterns?status=${status}`);
  return (
    <>
      <Select label="Show" value={status} onChange={(e) => setStatus(e.target.value)} options={toOptions(['pending', 'approved', 'hidden'])} />
      <ul className="mt-3 space-y-3">{data?.items.map((p: Row) => <Pattern key={p.id} p={p} act={act} />)}</ul>
      {data && !data.items.length && <p className="py-4 text-sm text-muted">Nothing here.</p>}
    </>
  );
}

const BLANK = { title: '', title_ne: '', description: '', description_ne: '', category: 'phishing', risk: 'medium', status: 'verified', lifecycle: 'active', pinned: false, platform: 'other', brand: '', province: '', example: '', signs: '', actions: '', source_name: '', source_url: '' };

function Warnings() {
  const { data, act } = useRows('warnings');
  const catalogue = useRows('categories').data;
  const [form, setForm] = useState<Row>(BLANK);
  const [id, setId] = useState<number | null>(null);
  const field = (key: string) => ({ value: form[key] ?? '', onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })) });
  const body = (w: Row) => ({ ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, w[k]])), brand: w.brand || null, province: w.province || null, source_url: w.source_url || null });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act(id ? 'put' : 'post', id ? `warnings/${id}` : 'warnings', body(form), id ? 'Updated' : 'Published');
    if (ok) {
      setForm(BLANK);
      setId(null);
    }
  };
  return (
    <div className="space-y-4">
      <form onSubmit={save} className="space-y-3 rounded-xl border border-line p-3">
        <h3 className="font-semibold">{id ? `Edit warning #${id}` : 'Publish a warning (only with evidence or an official source)'}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Title" {...field('title')} />
          <Input label="Title in Nepali (optional)" {...field('title_ne')} />
          <Textarea label="Description" {...field('description')} />
          <Textarea label="Description in Nepali (optional)" {...field('description_ne')} />
          <Select label="Category" {...field('category')} options={(catalogue?.categories ?? []).map((c: Row) => ({ value: c.slug, label: c.name_en }))} />
          <Select label="Risk" {...field('risk')} options={toOptions(['critical', 'high', 'medium', 'low'])} />
          <Select label="Verification" {...field('status')} options={toOptions(['verified', 'official_advisory'])} />
          <Select label="State" {...field('lifecycle')} options={toOptions(['active', 'resolved', 'archived'])} />
          <Select label="Platform" {...field('platform')} options={toOptions(['other', 'sms', 'phone_call', 'whatsapp', 'viber', 'messenger', 'facebook', 'instagram', 'tiktok', 'telegram', 'email', 'website', 'esewa', 'khalti', 'bank_app'])} />
          <Select label="Organisation" {...field('brand')} options={[{ value: '', label: 'none' }, ...(catalogue?.brands ?? []).map((b: Row) => ({ value: b.slug, label: b.name }))]} />
          <Select label="Province" {...field('province')} options={toOptions(PROVINCES, 'all of Nepal')} />
          <Input label="Source name" {...field('source_name')} />
          <Input label="Source link (https, required for official advisories)" placeholder={CYBER_BUREAU} {...field('source_url')} />
          <Textarea label="Anonymised example" {...field('example')} />
          <Textarea label="Warning signs (one per line)" {...field('signs')} />
          <Textarea label="Recommended actions (one per line)" {...field('actions')} />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />Pin to the top</label>
        <div className="flex gap-2">
          <Button type="submit">{id ? 'Save' : 'Publish'}</Button>
          {id && <Button variant="secondary" onClick={() => { setId(null); setForm(BLANK); }}>Cancel</Button>}
        </div>
      </form>
      <ul className="space-y-2">
        {data?.items.map((w: Row) => (
          <Item key={w.id}>
            <p className="font-semibold">{w.title}</p>
            <p className="text-muted">{w.risk} · {w.status} · {w.lifecycle}{w.pinned ? ' · pinned' : ''}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => { setId(w.id); setForm({ ...w, signs: w.signs, actions: w.actions, brand: w.brand ?? '', province: w.province ?? '', source_url: w.source_url ?? '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</Button>
              <Button variant="secondary" onClick={() => act('put', `warnings/${w.id}`, body({ ...w, pinned: !w.pinned }))}>{w.pinned ? 'Unpin' : 'Pin'}</Button>
              <Button variant="secondary" onClick={() => act('put', `warnings/${w.id}`, body({ ...w, lifecycle: 'resolved' }))}>Resolved</Button>
              <Button variant="secondary" onClick={() => act('put', `warnings/${w.id}`, body({ ...w, lifecycle: 'archived' }))}>Archive</Button>
            </div>
          </Item>
        ))}
      </ul>
    </div>
  );
}

function Source({ s, act, isAdmin }: { s: Row; act: ReturnType<typeof useRows>['act']; isAdmin: boolean }) {
  const [url, setUrl] = useState<string>(s.url ?? '');
  const [minutes, setMinutes] = useState(String(s.interval_minutes));
  const automatic = s.method === 'rss' || s.method === 'wpjson' || s.method === 'blocklist';
  const [tested, setTested] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true);
    setTested(await call('post', `sources/${s.id}/test`).catch((e) => ({ ok: false, error: errorMessage(e) })));
    setBusy(false);
  };
  return (
    <Item>
      <p className="font-semibold">
        <span aria-hidden className={`mr-2 inline-block size-2.5 rounded-full ${s.status === 'connected' ? 'bg-low' : s.status === 'connection_failed' ? 'bg-high' : 'bg-unknown'}`} />
        {s.name} <span className="font-normal text-muted">· {s.status === 'connected' ? 'Connected' : s.status.replace(/_/g, ' ')}{s.enabled ? '' : ' · off'}</span>
      </p>
      <p className="text-muted">{s.format}{s.fallback_for ? ` · stand-in for ${s.fallback_for}` : ''}{s.url && <> · <a className="break-all text-link underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a></>}</p>
      <p className="text-muted">Last successful sync {s.last_success_at ? dateTime(s.last_success_at) : 'never'} · next {s.next_due_at ? dateTime(s.next_due_at) : 'not scheduled'}</p>
      <p className="text-muted">
        Articles imported {s.imported} · failed checks {s.failed}
        {s.read !== null && ` · last check: ${s.read} read, ${s.filtered} filtered out, ${s.duplicates} already stored`}
      </p>
      {s.error && <p className="text-high">{s.error}</p>}
      {tested && <p role="status" className={tested.ok ? 'text-low' : 'text-high'}>{tested.ok ? `Test passed: ${tested.read} read, ${tested.relevant} relevant. Nothing was saved.` : `Test failed: ${tested.error}`}</p>}
      <p className="text-muted">{s.note || 'Public feed.'} <a className="text-link underline" href={s.website} target="_blank" rel="noopener noreferrer">Website</a></p>
      {isAdmin && (
        <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
          <Input label="Feed address (https, only one you are permitted to read)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <Input label="Every (minutes)" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {automatic && <Button onClick={() => act('post', `sources/${s.id}/refresh`, {}, 'Synced')}>Sync now</Button>}
        {automatic && <Button variant="secondary" disabled={busy} onClick={test}>{busy ? 'Testing…' : 'Test connection'}</Button>}
        {isAdmin && <Button variant="secondary" onClick={() => act('patch', `sources/${s.id}`, { url: url && url !== s.url ? url : null, interval_minutes: Number(minutes) || null })}>Save settings</Button>}
        {isAdmin && s.url && <Button variant="secondary" onClick={() => act('patch', `sources/${s.id}`, { enabled: !s.enabled })}>{s.enabled ? 'Disable' : 'Enable'}</Button>}
      </div>
    </Item>
  );
}

function Sources({ isAdmin }: { isAdmin: boolean }) {
  const { data, act } = useRows('sources');
  const [advisory, setAdvisory] = useState({ source_id: 'police_cyber', url: '', title: '', excerpt: '', published: '' });
  const [upload, setUpload] = useState({ kind: 'advisories', content: '', format: 'csv', name: '' });
  const [result, setResult] = useState('');
  const [fresh, setFresh] = useState({ id: '', name: '', website: '', url: '', kind: 'official' });
  const sourceOptions = (data?.items ?? []).map((s: Row) => ({ value: s.id, label: s.name }));
  const field = <T extends Row>(state: T, set: (v: T) => void, key: keyof T & string) => ({ value: state[key], onChange: (e: { target: { value: string } }) => set({ ...state, [key]: e.target.value }) });

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await act('post', 'articles', { ...advisory, published: advisory.published || null }, 'Advisory added')) setAdvisory({ ...advisory, url: '', title: '', excerpt: '' });
  };
  const run = async (e: FormEvent) => {
    e.preventDefault();
    const done = await act('post', 'import', { kind: upload.kind, format: upload.format, content: upload.content, source_id: advisory.source_id, confirm: true }, 'Import finished');
    if (done) setResult(`Imported ${done.imported}, skipped ${done.skipped} duplicates, ${done.errors.length} errors. ${done.errors.join(' | ')}`);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="space-y-2 rounded-xl border border-line p-3">
        <h3 className="font-semibold">Add an advisory by link (the page is not fetched; type its headline)</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <Select label="Source" {...field(advisory, setAdvisory, 'source_id')} options={sourceOptions} />
          <Input label="Link (https)" {...field(advisory, setAdvisory, 'url')} />
          <Input label="Headline" {...field(advisory, setAdvisory, 'title')} />
          <Input label="Publication date" type="date" {...field(advisory, setAdvisory, 'published')} />
        </div>
        <Textarea label="Short summary in your own words" {...field(advisory, setAdvisory, 'excerpt')} maxLength={400} />
        <Button type="submit">Add</Button>
      </form>
      <form onSubmit={run} className="space-y-2 rounded-xl border border-line p-3">
        <h3 className="font-semibold">Import CSV or JSON (up to 500 rows)</h3>
        <p className="text-sm text-muted">Advisories: url, title, excerpt, date (uses the source chosen above). Incidents: category, description, message, platform, brand, province, incident_date, amount_npr. Import only real records you are permitted to use.</p>
        <Select label="What is in the file" {...field(upload, setUpload, 'kind')} options={toOptions(['advisories', 'incidents'])} />
        <Input label={upload.name || 'File'} type="file" accept=".csv,.json" onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) setUpload({ ...upload, content: await file.text(), format: file.name.endsWith('.json') ? 'json' : 'csv', name: file.name });
        }} />
        <Button type="submit" disabled={!upload.content}>Import</Button>
        {result && <p role="status" className="text-sm">{result}</p>}
      </form>
      {isAdmin && (
        <form onSubmit={async (e) => { e.preventDefault(); await act('post', 'sources', { ...fresh, url: fresh.url || null }, 'Source added'); }} className="space-y-2 rounded-xl border border-line p-3">
          <h3 className="font-semibold">Add a source</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input label="Short id (letters, numbers, _)" {...field(fresh, setFresh, 'id')} />
            <Input label="Name" {...field(fresh, setFresh, 'name')} />
            <Input label="Website (https)" {...field(fresh, setFresh, 'website')} />
            <Input label="RSS or Atom address (optional)" {...field(fresh, setFresh, 'url')} />
            <Select label="Kind" {...field(fresh, setFresh, 'kind')} options={toOptions(['official', 'news', 'intelligence'])} />
          </div>
          <Button type="submit">Add source</Button>
        </form>
      )}
      <ul className="space-y-3">{data?.items.map((s: Row) => <Source key={s.id} s={s} act={act} isAdmin={isAdmin} />)}</ul>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Recent imports</summary>
        <ul className="space-y-1 text-xs text-muted">{data?.logs.map((x: Row, i: number) => <li key={i}>{dateTime(x.at)} · {x.source} · {x.ok ? `ok, ${x.imported} new, ${x.skipped} already had` : `failed: ${x.error}`}</li>)}</ul>
      </details>
    </div>
  );
}

function Catalogue() {
  const { data, act } = useRows('categories');
  const [category, setCategory] = useState({ slug: '', name_en: '', name_ne: '', icon: '🚨' });
  const [brand, setBrand] = useState({ slug: '', name: '', official_url: '' });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <h3 className="font-semibold">Categories</h3>
        {(['slug', 'name_en', 'name_ne', 'icon'] as const).map((k) => <Input key={k} label={k} value={category[k]} onChange={(e) => setCategory({ ...category, [k]: e.target.value })} />)}
        <Button onClick={() => act('put', 'categories', { ...category, active: true })}>Save category</Button>
        <p className="text-xs text-muted">The public report form lists the built-in categories; a new one appears in the dashboard, moderation and warnings.</p>
        <ul className="space-y-1 text-sm">
          {data?.categories.map((c: Row) => (
            <li key={c.slug} className="flex items-center justify-between gap-2"><span>{c.icon} {c.name_en}</span><Button variant="ghost" onClick={() => act('put', 'categories', { ...c, active: !c.active })}>{c.active ? 'Hide' : 'Show'}</Button></li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Organisations</h3>
        {(['slug', 'name', 'official_url'] as const).map((k) => <Input key={k} label={k} value={brand[k]} onChange={(e) => setBrand({ ...brand, [k]: e.target.value })} />)}
        <Button onClick={() => act('put', 'brands', { ...brand, official_url: brand.official_url || null, active: true })}>Save organisation</Button>
        <ul className="space-y-1 text-sm">
          {data?.brands.map((b: Row) => (
            <li key={b.slug} className="flex items-center justify-between gap-2"><span>{b.name}</span><Button variant="ghost" onClick={() => act('put', 'brands', { ...b, active: !b.active })}>{b.active ? 'Hide' : 'Show'}</Button></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Corrections() {
  const { data, act } = useRows('corrections');
  return (
    <ul className="space-y-2">
      {data?.items.map((c: Row) => (
        <Item key={c.id}>
          <p className="font-semibold">{c.target}</p>
          <p className="break-words">{c.message}</p>
          <p className="text-muted">{dateTime(c.at)}</p>
          <Button variant="secondary" onClick={() => act('post', `corrections/${c.id}/close`)}>Mark handled</Button>
        </Item>
      ))}
      {data && !data.items.length && <p className="text-sm text-muted">No open requests.</p>}
    </ul>
  );
}

function Users() {
  const { data, act } = useRows('users');
  const [form, setForm] = useState({ username: '', password: '', role: 'moderator' });
  return (
    <div className="space-y-3">
      <form onSubmit={async (e) => { e.preventDefault(); if (await act('post', 'users', form, 'Account created')) setForm({ username: '', password: '', role: 'moderator' }); }} className="grid items-end gap-2 sm:grid-cols-4">
        <Input label="User name" autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <Input label="Password (12+)" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={toOptions(['moderator', 'admin'])} />
        <Button type="submit">Add</Button>
      </form>
      <ul className="space-y-2">
        {data?.items.map((u: Row) => (
          <Item key={u.id}>
            <p>{u.username} · {u.role}{u.active ? '' : ' · disabled'}</p>
            <Button variant="secondary" onClick={() => act('patch', `users/${u.id}`, { active: !u.active })}>{u.active ? 'Disable' : 'Enable'}</Button>
          </Item>
        ))}
      </ul>
    </div>
  );
}

function Log() {
  const { data } = useRows('logs');
  return <ul className="space-y-1 text-sm">{data?.items.map((x: Row, i: number) => <li key={i} className="break-words">{dateTime(x.at)} · <strong>{x.actor}</strong> {x.action} {x.target} <span className="text-muted">{x.detail}</span></li>)}</ul>;
}

export default function Admin() {
  const [signedIn, setSignedIn] = useState(() => !!sessionStorage.getItem(TOKEN));
  const [overview, setOverview] = useState<Row | null>(null);
  const [tab, setTab] = useState('Reports');
  const { toast } = useApp();

  const signOut = useCallback(() => {
    sessionStorage.removeItem(TOKEN);
    setSignedIn(false);
    setOverview(null);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    // Only a refused session signs out; a server that is briefly unreachable does not.
    call('get', 'overview').then(setOverview).catch((e) => (axios.isAxiosError(e) && e.response?.status === 401 ? signOut() : toast(errorMessage(e))));
  }, [signedIn, tab, signOut, toast]);

  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />;
  if (!overview) return <p className="text-muted">Loading…</p>;
  const isAdmin = overview.user.role === 'admin';

  const exportCsv = async () => {
    try {
      const response = await scamClient.get('/admin/export', { responseType: 'blob', headers: { Authorization: `Bearer ${sessionStorage.getItem(TOKEN)}` } });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(response.data);
      link.download = 'scam-reports-aggregated.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast(errorMessage(error));
    }
  };

  const tabs = ['Reports', 'Messages', 'Warnings', 'Sources', 'Corrections', 'Log', ...(isAdmin ? ['Catalogue', 'Users'] : [])];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Scam Dashboard admin</h1>
          <p className="text-sm text-muted">{overview.user.username} ({overview.user.role}) · {overview.pending} reports and {overview.patterns} messages awaiting review · {overview.corrections} correction requests</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={exportCsv}>Export counts (CSV)</Button>
          <Button variant="ghost" onClick={() => call('post', 'logout').finally(signOut)}>Sign out</Button>
        </div>
      </div>
      {overview.failing.length > 0 && <p role="alert" className="rounded-xl border border-moderate p-3 text-sm">⚠️ These sources failed to update: {overview.failing.join(', ')}</p>}
      <div role="tablist" className="flex flex-wrap gap-1">
        {tabs.map((name) => <Button key={name} role="tab" aria-selected={tab === name} variant={tab === name ? 'primary' : 'secondary'} onClick={() => setTab(name)}>{name}</Button>)}
      </div>
      <Card>
        {tab === 'Reports' && <Reports isAdmin={isAdmin} />}
        {tab === 'Messages' && <Messages />}
        {tab === 'Warnings' && <Warnings />}
        {tab === 'Sources' && <Sources isAdmin={isAdmin} />}
        {tab === 'Corrections' && <Corrections />}
        {tab === 'Log' && <Log />}
        {tab === 'Catalogue' && <Catalogue />}
        {tab === 'Users' && <Users />}
      </Card>
    </div>
  );
}
