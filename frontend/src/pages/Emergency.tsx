import { Banknote, Copy, Download, ExternalLink, FileWarning, KeyRound, LockKeyhole, Mail, Phone, ShieldAlert, ShieldQuestion, Siren, UserRoundX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Checklist } from '../components/emergency/Checklist';
import { ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, cx, Input, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import type { Category, EmergencyPlan, IncidentType } from '../types/api';
import { downloadText } from '../utils/storage';

const INCIDENTS = [
  ['money', Banknote], ['otp', KeyRound], ['password', LockKeyhole], ['malware', FileWarning], ['account', ShieldQuestion], ['impersonation', UserRoundX], ['blackmail', ShieldAlert],
] as const;
const REPORT_AS: Record<IncidentType, Category> = { money: 'other', otp: 'otp', password: 'phishing', malware: 'support_call', account: 'social_media', impersonation: 'impersonation', blackmail: 'other' };
const BLANK = { when: '', amount: '', txn: '', suspect: '', notes: '' };

export default function Emergency() {
  const { t } = useTranslation();
  const { lang, toast } = useApp();
  const navigate = useNavigate();
  const [type, setType] = useState<IncidentType | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [form, setForm] = useState(BLANK);
  const plan = useAsync<EmergencyPlan | null>(() => (type ? api.emergency(type) : Promise.resolve(null)), [type, lang]);
  const data = plan.data?.incident_type === type ? plan.data : null;

  const field = (key: keyof typeof BLANK) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });

  const download = () => {
    if (!data) return;
    const line = (label: string, value: string) => `${label}: ${value || '-'}`;
    downloadText(
      `cybersaathi-incident-${new Date().toISOString().slice(0, 10)}.txt`,
      [
        `CyberSaathi: ${t('emergency.summary')}`,
        line(t('emergency.title'), data.title),
        line(t('emergency.when'), form.when),
        line(t('emergency.amount'), form.amount),
        line(t('emergency.txn'), form.txn),
        line(t('emergency.suspect'), form.suspect),
        line(t('emergency.notes'), form.notes),
        '',
        ...data.steps.map((s, i) => `[${done.has(i) ? 'x' : ' '}] ${i + 1}. ${s}`),
        '',
        t('emergency.evidence'),
        ...data.evidence.map((e) => `- ${e}`),
        '',
        t('emergency.contacts'),
        ...data.contacts.map((c) => `- ${c.name}: ${[...c.phones, c.email, c.url].filter(Boolean).join(', ')}`),
      ].join('\r\n'),
    );
  };

  /** A letter the person can paste into an email or print. It is made here and sent to nobody. */
  const complaint = () => {
    if (!data) return;
    const facts = (['when', 'amount', 'txn', 'suspect'] as const).filter((key) => form[key]).map((key) => `${t(`emergency.${key}`)}: ${form[key].replace('T', ' ')}`);
    const letter = [
      t('emergency.letter.to'), '', `${t('emergency.letter.subject')}: ${data.title}`, '', t('emergency.letter.open'), '',
      form.notes || t('emergency.letter.story'), '', ...facts, ...(facts.length ? [''] : []), t('emergency.letter.evidence'), t('emergency.letter.ask'), '', t('emergency.letter.sign'),
    ].join('\n');
    navigator.clipboard.writeText(letter).then(() => toast(t('emergency.letter.copied')), () => toast(t('common.copyFailed')));
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">{t('emergency.title')}</h1>
        <p className="mt-1 text-muted">{t('emergency.desc')}</p>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-high/40 bg-high/10 backdrop-blur-xl p-3 text-sm">
          <Siren className="size-5 shrink-0 text-high" aria-hidden />
          {t('emergency.urgent')}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {INCIDENTS.map(([key, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={type === key}
            onClick={() => {
              setType(key);
              setDone(new Set());
            }}
            className={cx('flex min-h-24 cursor-pointer flex-col items-start gap-2 rounded-2xl border p-4 text-left font-semibold', type === key ? 'border-electric bg-electric/15 backdrop-blur-xl' : 'glass hover:border-electric')}
          >
            <Icon className="size-6 text-link" aria-hidden />
            {t(`emergency.types.${key}`)}
          </button>
        ))}
      </div>

      {!type ? (
        <p className="text-muted">{t('emergency.pick')}</p>
      ) : plan.error ? (
        <ErrorState message={plan.error} onRetry={plan.retry} />
      ) : !data ? (
        <SkeletonLoader lines={6} />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
          <div className="space-y-5">
            <Card>
              <h2 className="mb-3 text-xl font-bold">{data.title}</h2>
              <Checklist
                steps={data.steps}
                done={done}
                onToggle={(i) => setDone((previous) => {
                  const next = new Set(previous);
                  if (!next.delete(i)) next.add(i);
                  return next;
                })}
              />
            </Card>
            <Card>
              <h2 className="mb-2 font-semibold">{t('emergency.evidence')}</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {data.evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Card>
          </div>
          <div className="space-y-5">
            <Card>
              <h2 className="mb-3 font-semibold">{t('emergency.contacts')}</h2>
              <ul className="space-y-3">
                {data.contacts.map((c) => (
                  <li key={c.name} className="rounded-xl border border-line bg-surface p-3">
                    <p className="font-semibold">{c.name}</p>
                    <div className="flex flex-wrap gap-x-4 text-sm text-link">
                      {c.phones.map((p) => (
                        <a key={p} href={`tel:${p.replace(/-/g, '')}`} className="inline-flex min-h-11 items-center gap-1.5 font-mono">
                          <Phone className="size-4" aria-hidden />
                          {p}
                        </a>
                      ))}
                      {c.email && (
                        <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center gap-1.5 break-all">
                          <Mail className="size-4 shrink-0" aria-hidden />
                          {c.email}
                        </a>
                      )}
                      <a href={c.url} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center gap-1.5">
                        <ExternalLink className="size-4" aria-hidden />
                        {t('emergency.visit')}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{t('emergency.checked', { date: data.contacts_checked_on })}</p>
            </Card>
            <Card className="space-y-4">
              <div>
                <h2 className="font-semibold">{t('emergency.summary')}</h2>
                <p className="text-sm text-muted">{t('emergency.summaryText')}</p>
              </div>
              <Input label={t('emergency.when')} type="datetime-local" {...field('when')} />
              <Input label={t('emergency.amount')} inputMode="decimal" maxLength={40} {...field('amount')} />
              <Input label={t('emergency.txn')} maxLength={80} autoComplete="off" {...field('txn')} />
              <Input label={t('emergency.suspect')} maxLength={200} autoComplete="off" {...field('suspect')} />
              <Textarea label={t('emergency.notes')} maxLength={2000} {...field('notes')} />
              <Button onClick={download} className="w-full">
                <Download className="size-4" aria-hidden />
                {t('emergency.download')}
              </Button>
              <Button variant="secondary" onClick={complaint} className="w-full">
                <Copy className="size-4" aria-hidden />
                {t('emergency.letter.button')}
              </Button>
              <p className="text-sm text-muted">{t('emergency.letter.note')}</p>
              <Button variant="ghost" className="w-full" onClick={() => navigate('/report-scam', { state: { type: 'other', category: REPORT_AS[type], identifier: form.suspect } })}>{t('emergency.warn')}</Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
