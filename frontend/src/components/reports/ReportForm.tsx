import { CircleCheckBig, Copy, ExternalLink, Send, ShieldAlert } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { scam, type Challenge } from '../../services/scam';
import { CATEGORIES, PROVINCES, REPORT_TYPES, type Category, type Province, type ReportType } from '../../types/api';
import { CYBER_BUREAU } from '../scam/Categories';
import { Button, ButtonLink, cx, Input, Select, Textarea } from '../ui/primitives';

export interface ReportPrefill {
  type?: ReportType;
  category?: Category;
  identifier?: string;
  message?: string;
}

const PLATFORMS = ['sms', 'phone_call', 'whatsapp', 'viber', 'messenger', 'facebook', 'instagram', 'tiktok', 'telegram', 'email', 'website', 'esewa', 'khalti', 'bank_app', 'other'];
const MAX_FILE = 3 * 1024 * 1024;

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, options: { sitekey: string; callback: (token: string) => void }) => void };
  }
}

/** Finds a number that makes the hash start with enough zero bits: cheap for one person, costly for a flood. */
async function solve({ token, difficulty }: Challenge) {
  const encoder = new TextEncoder();
  for (let start = 0; ; start += 256) {
    const digests = await Promise.all(Array.from({ length: 256 }, (_, i) => crypto.subtle.digest('SHA-256', encoder.encode(`${token}:${start + i}`))));
    const found = digests.findIndex((d) => new DataView(d).getUint32(0) >>> (32 - difficulty) === 0);
    if (found >= 0) return String(start + found);
  }
}

function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => box.current && !box.current.childElementCount && window.turnstile?.render(box.current, { sitekey: siteKey, callback: onToken });
    if (window.turnstile) {
      draw();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = draw;
    document.head.appendChild(script);
  }, [siteKey, onToken]);
  return <div ref={box} />;
}

function Tips() {
  const { t } = useTranslation();
  return (
    <details className="rounded-2xl border border-line px-4 text-sm">
      <summary className="flex min-h-12 cursor-pointer items-center font-medium">{t('report.tips.title')}</summary>
      <ul className="list-disc space-y-1 pb-4 pl-5 text-muted">
        {(['how', 'asked', 'paid', 'number'] as const).map((key) => <li key={key}>{t(`report.tips.${key}`)}</li>)}
      </ul>
    </details>
  );
}

const EMPTY = { description: '', message: '', identifier: '', province: '' as Province | '', date: '', amount: '', extra: '', brand: '' };

export function ReportForm({ prefill, onSubmitted }: { prefill?: ReportPrefill; onSubmitted?: () => void }) {
  const { t, i18n } = useTranslation();
  const { health, toast } = useApp();
  const brands = useAsync(() => scam.meta().then((m) => m.brands), [i18n.language]);
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<Category | ''>(prefill?.category ?? '');
  const [type, setType] = useState<ReportType>(prefill?.type ?? 'phone');
  const [platform, setPlatform] = useState('other');
  const [fields, setFields] = useState({ ...EMPTY, identifier: prefill?.identifier ?? '', message: prefill?.message?.slice(0, 2000) ?? '' });
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [turnstile, setTurnstile] = useState('');
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const heading = useRef<HTMLParagraphElement>(null);
  const steps = t('site.form.steps', { returnObjects: true }) as string[];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());

  useEffect(() => {
    scam.challenge().then((c) => setSiteKey(c.turnstile_site_key)).catch(() => undefined);
  }, []);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));
  const go = (next: number) => {
    setError(null);
    setStep(next);
    heading.current?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 0 && (!category || fields.description.trim().length < 20)) return setError(t('scam.form.needCategory'));
    if (step < 2) return go(step + 1);
    if (!consent) return setError(t('scam.form.needConsent'));
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(null);
    try {
      const challenge = await scam.challenge();
      const body = {
        category, description: fields.description, message: fields.message, extra: fields.extra, platform,
        brand: fields.brand || null, province: fields.province || null, incident_date: fields.date || null,
        amount_npr: fields.amount ? Number(fields.amount) : null, identifier: fields.identifier.trim(), identifier_type: type,
        consent: true, challenge: challenge.token, nonce: await solve(challenge), turnstile, website,
      };
      const form = new FormData();
      form.append('data', JSON.stringify(body));
      if (file) form.append('screenshot', file);
      setReference((await scam.report(form)).reference);
      onSubmitted?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const police = (
    <a href={CYBER_BUREAU} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-link">
      {t('scam.form.police')}<ExternalLink className="size-4" aria-hidden />
    </a>
  );

  if (reference) {
    return (
      <div role="status" className="flex flex-col items-center py-4 text-center">
        <CircleCheckBig className="mb-3 size-12 text-low" aria-hidden />
        <p className="text-lg font-semibold">{t('report.done')}</p>
        <p className="mt-1 text-sm text-muted">{t('scam.form.done')}</p>
        <p className="mt-4 text-sm">{t('scam.form.reference')}</p>
        <p className="mt-1 select-all rounded-xl border border-line bg-raised px-4 py-2 font-mono text-xl font-bold">{reference}</p>
        <Button variant="ghost" onClick={() => navigator.clipboard.writeText(reference).then(() => toast(t('scam.form.copied')))}>
          <Copy className="size-4" aria-hidden />{t('scam.form.copy')}
        </Button>
        <p className="max-w-sm text-sm text-muted">{t('scam.form.referenceHint')}</p>
        <p className="mt-4 max-w-sm text-sm">{t('scam.form.notPolice')}</p>
        {police}
        <ButtonLink to="/emergency" variant="secondary">{t('report.lost')}</ButtonLink>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setReference(null);
              setFields({ ...EMPTY });
              setFile(null);
              setConsent(false);
              setStep(0);
            }}
          >
            {t('report.another')}
          </Button>
          {!onSubmitted && <ButtonLink to="/scam-dashboard">{t('scam.nav')}</ButtonLink>}
        </div>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {health?.temporary_storage && <p className="rounded-xl border border-line p-3 text-sm text-muted">{t('report.temporary')}</p>}
      <p className="flex gap-2 rounded-xl border border-high/40 bg-high/10 p-3 text-sm">
        <ShieldAlert className="size-5 shrink-0 text-high" aria-hidden />
        {t('scam.form.never')}
      </p>
      <div>
        <p ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
          {t('scam.form.progress', { step: step + 1, total: 3 })}: {steps[step]}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-1" aria-hidden>
          {steps.map((s, i) => <span key={s} className={cx('h-1.5 rounded-full transition-colors', i <= step ? 'bg-electric' : 'bg-raised')} />)}
        </div>
      </div>

      {step === 0 && (
        <>
          {(fields.message || fields.identifier) && <p className="rounded-xl border border-line bg-surface p-3 text-sm">{t('report.filled')}</p>}
          <Tips />
          <Select label={t('report.category')} value={category} onChange={(e) => setCategory(e.target.value as Category)} options={[{ value: '', label: t('report.select') }, ...CATEGORIES.map((v) => ({ value: v, label: t(`categories.${v}`) }))]} />
          <Textarea label={t('report.description')} hint={t('report.descHint')} value={fields.description} maxLength={1500} onChange={set('description')} />
          <Select label={t('scam.form.platform')} value={platform} onChange={(e) => setPlatform(e.target.value)} options={PLATFORMS.map((v) => ({ value: v, label: t(`scam.platforms.${v}`) }))} />
        </>
      )}
      {step === 1 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t('scam.form.date')} type="date" max={today} value={fields.date} onChange={set('date')} />
            <Select label={t('report.province')} value={fields.province} onChange={set('province')} options={[{ value: '', label: t('report.select') }, ...PROVINCES.map((v) => ({ value: v, label: t(`provinces.${v}`) }))]} />
            <Input label={t('scam.form.amount')} inputMode="numeric" value={fields.amount} onChange={(e) => setFields((f) => ({ ...f, amount: e.target.value.replace(/\D/g, '').slice(0, 8) }))} />
          </div>
          <Input
            label={t('scam.form.screenshot')}
            hint={file ? file.name : t('scam.form.screenshotHint')}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              const ok = !picked || (picked.size <= MAX_FILE && /^image\/(png|jpeg|webp)$/.test(picked.type));
              setFile(ok ? picked : null);
              setError(ok ? null : t('scam.form.badFile'));
              if (!ok) e.target.value = '';
            }}
          />
          <details className="rounded-2xl border border-line px-4" open={Boolean(fields.message || fields.identifier || fields.brand || fields.extra) || undefined}>
            <summary className="flex min-h-12 cursor-pointer items-center text-sm font-medium">{t('site.form.more')}</summary>
            <div className="space-y-4 pb-4">
              <Textarea label={t('scam.form.message')} hint={t('scam.form.messageHint')} value={fields.message} maxLength={2000} onChange={set('message')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label={t('report.type')} value={type} onChange={(e) => setType(e.target.value as ReportType)} options={REPORT_TYPES.map((v) => ({ value: v, label: t(`report.types.${v}`) }))} />
                <Input label={t('report.identifier')} value={fields.identifier} maxLength={300} autoComplete="off" onChange={set('identifier')} />
              </div>
              <Select label={t('scam.form.brand')} value={fields.brand} onChange={set('brand')} options={[{ value: '', label: t('scam.form.noBrand') }, ...(brands.data ?? []).map((b) => ({ value: b.slug, label: b.name }))]} />
              <Textarea label={t('scam.form.extra')} value={fields.extra} maxLength={500} onChange={set('extra')} />
            </div>
          </details>
        </>
      )}
      {step === 2 && (
        <>
          <dl className="space-y-1.5 rounded-2xl border border-line p-4 text-sm">
            {[
              [t('report.category'), category ? t(`categories.${category}`) : ''],
              [t('scam.form.platform'), t(`scam.platforms.${platform}`)],
              [t('report.description'), fields.description],
              [t('scam.form.message'), fields.message],
              [t('report.identifier'), fields.identifier],
              [t('scam.form.date'), fields.date],
              [t('report.province'), fields.province ? t(`provinces.${fields.province}`) : ''],
              [t('scam.form.amount'), fields.amount],
              [t('scam.form.screenshot'), file?.name ?? ''],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted">{k}</dt>
                <dd className="line-clamp-3 break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            {t('scam.form.consent')}
          </label>
          {siteKey && <Turnstile siteKey={siteKey} onToken={setTurnstile} />}
          <p className="text-sm text-muted">{t('scam.form.notPolice')} {police}</p>
        </>
      )}

      {/* Honeypot for bots */}
      <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] size-px" />
      {error && <p role="alert" className="text-sm text-high">{error}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        {step > 0 ? <Button variant="secondary" onClick={() => go(step - 1)} disabled={sending}>{t('scam.form.back')}</Button> : <span />}
        <Button type="submit" disabled={sending}>
          {step === 2 && <Send className="size-4" aria-hidden />}
          {sending ? t('scam.form.sending') : step === 2 ? t('scam.form.send') : t('scam.form.next')}
        </Button>
      </div>
    </form>
  );
}
