import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { errorMessage } from '../../services/api';
import { scam, type Meta } from '../../services/scam';
import { dateOnly, dateTime } from '../../utils/format';
import { load, save } from '../../utils/storage';
import { Button, Input, Select, Textarea } from '../ui/primitives';
import { PROVINCES } from '../../types/api';
import { Section } from './shared';

/** A short practice round using made-up messages only. */
export function SpotTheScam({ meta }: { meta: Meta }) {
  const { t } = useTranslation();
  const safe = t('scam.learn.safe', { returnObjects: true }) as { text: string; why: string }[];
  const rounds = useMemo(() => {
    const scams = meta.categories.filter((c) => c.example && ['wallet_reward', 'delivery', 'account_suspension'].includes(c.slug));
    return safe.flatMap((s, i) => (scams[i] ? [{ text: scams[i].example, scam: true, why: scams[i].signs.join(' · ') }, { text: s.text, scam: false, why: s.why }] : []));
  }, [meta, safe]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  if (!rounds.length) return null;
  const round = rounds[index % rounds.length];
  return (
    <Section id="learn" title={t('scam.learn.title')} note={t('scam.learn.intro')}>
      <p className="rounded-xl border border-dashed border-line bg-raised p-4">{round.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {answer === null ? (
          <>
            <Button variant="danger" onClick={() => setAnswer(true)}>{t('scam.learn.scam')}</Button>
            <Button variant="secondary" onClick={() => setAnswer(false)}>{t('scam.learn.genuine')}</Button>
          </>
        ) : (
          <>
            <p role="status" className="w-full text-sm">
              <strong className={answer === round.scam ? 'text-low' : 'text-high'}>{answer === round.scam ? t('scam.learn.right') : t('scam.learn.wrong')}</strong>{' '}
              {round.scam ? t('scam.learn.scam') : t('scam.learn.genuine')}. {round.why}
            </p>
            <Button onClick={() => { setIndex((i) => i + 1); setAnswer(null); }}>{t('scam.learn.next')}</Button>
          </>
        )}
      </div>
    </Section>
  );
}

const TOPICS = ['verified', 'high_risk', 'province', 'phishing', 'financial', 'weekly'] as const;

const keyBytes = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)), (c) => c.charCodeAt(0));

export function Alerts({ meta }: { meta: Meta }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [topics, setTopics] = useState<string[]>(['high_risk']);
  const [province, setProvince] = useState('');
  const [consent, setConsent] = useState(false);
  const [email, setEmail] = useState('');
  const [on, setOn] = useState(() => load('cs.alerts', false));
  const [message, setMessage] = useState('');
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const token = params.get('confirm');
  useEffect(() => {
    if (!token) return;
    scam.confirm(token).then(() => setMessage(t('scam.alerts.confirmed'))).catch((e) => setMessage(errorMessage(e)));
    params.delete('confirm');
    setParams(params, { replace: true });
  }, [token, params, setParams, t]);

  const choice = () => ({ topics, province: province || null, consent: true });
  const ready = () => {
    const ok = consent && topics.length > 0;
    if (!ok) setMessage(t('scam.alerts.pick'));
    return ok;
  };

  const enable = async () => {
    if (!ready()) return;
    try {
      if ((await Notification.requestPermission()) !== 'granted') return setMessage(t('scam.alerts.denied'));
      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(meta.push_key) });
      await scam.subscribe({ ...choice(), push: subscription.toJSON() });
      setOn(true);
      save('cs.alerts', true);
      setMessage(t('scam.alerts.on'));
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  const disable = async () => {
    const subscription = await (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription();
    if (subscription) {
      await scam.unsubscribe({ endpoint: subscription.endpoint }).catch(() => undefined);
      await subscription.unsubscribe();
    }
    setOn(false);
    save('cs.alerts', false);
    setMessage(t('scam.alerts.stopped'));
  };

  const mail = async (stop: boolean) => {
    if (!email.includes('@') || (!stop && !ready())) return setMessage(t('scam.alerts.pick'));
    try {
      if (stop) {
        await scam.unsubscribe({ email });
        setMessage(t('scam.alerts.stopped'));
      } else {
        await scam.subscribe({ ...choice(), email });
        setMessage(t('scam.alerts.check'));
      }
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  return (
    <Section id="alerts" title={t('scam.alerts.title')} note={t('scam.alerts.note')}>
      <div className="grid gap-1 sm:grid-cols-2">
        {TOPICS.map((topic) => (
          <label key={topic} className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" checked={topics.includes(topic)} onChange={(e) => setTopics((now) => (e.target.checked ? [...now, topic] : now.filter((x) => x !== topic)))} />
            {t(`scam.alerts.topics.${topic}`)}
          </label>
        ))}
      </div>
      {topics.includes('province') && (
        <div className="mt-2 max-w-xs">
          <Select label={t('scam.filters.province')} value={province} onChange={(e) => setProvince(e.target.value)} options={[{ value: '', label: t('report.select') }, ...PROVINCES.map((p) => ({ value: p, label: t(`provinces.${p}`) }))]} />
        </div>
      )}
      <label className="my-3 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        {t('scam.alerts.consent')}
      </label>
      {!supported ? (
        <p className="text-sm text-muted">{t('scam.alerts.unsupported')}</p>
      ) : on ? (
        <Button variant="secondary" onClick={disable}>{t('scam.alerts.off')}</Button>
      ) : (
        <Button onClick={enable}>{t('scam.alerts.push')}</Button>
      )}
      {meta.email_alerts ? (
        <div className="mt-3 flex max-w-xl flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1"><Input label={t('scam.alerts.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <Button variant="secondary" onClick={() => mail(false)}>{t('scam.alerts.emailButton')}</Button>
          <Button variant="ghost" onClick={() => mail(true)}>{t('scam.alerts.off')}</Button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">{t('scam.alerts.emailOff')}</p>
      )}
      {message && <p role="status" className="mt-2 text-sm font-medium">{message}</p>}
    </Section>
  );
}

export function AboutData({ coverage, updated }: { coverage: { from: string | null; to: string | null }; updated: string }) {
  const { t } = useTranslation();
  const steps = t('scam.verify.steps', { returnObjects: true }) as string[];
  return (
    <>
      <Section id="verify" title={t('scam.verify.title')}>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </Section>
      <Section id="about-data" title={t('scam.about.title')}>
        <p className="rounded-xl border border-line bg-raised p-4 text-sm font-medium">{t('scam.about.disclaimer')}</p>
        <ul className="mt-3 space-y-1.5 text-sm text-muted">
          {(['sources', 'frequency', 'community', 'loss', 'limits'] as const).map((k) => <li key={k}>{t(`scam.about.${k}`)}</li>)}
          <li>{coverage.from && coverage.to ? t('scam.about.coverage', { from: dateOnly(coverage.from), to: dateOnly(coverage.to) }) : t('scam.about.noCoverage')}</li>
          <li>{t('scam.about.updated', { time: dateTime(updated) })}</li>
        </ul>
      </Section>
    </>
  );
}

export function Track() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState('');

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!reference.trim()) return;
    try {
      const found = await scam.reportStatus(reference.trim());
      setStatus(t('scam.track.found', { status: t(`scam.statuses.${found.status === 'rejected' ? 'archived' : found.status}`), date: dateOnly(found.received_at) }));
    } catch (error) {
      setStatus(errorMessage(error));
    }
  };

  const correct = async (e: FormEvent) => {
    e.preventDefault();
    if (!target.trim() || message.trim().length < 10) return;
    try {
      await scam.correction(target, message);
      setTarget('');
      setMessage('');
      toast(t('scam.track.sent'));
    } catch (error) {
      toast(errorMessage(error));
    }
  };

  return (
    <Section id="track" title={t('scam.track.title')}>
      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={check} className="space-y-3">
          <Input label={t('scam.track.reference')} value={reference} maxLength={20} autoComplete="off" placeholder="NS-" onChange={(e) => setReference(e.target.value)} />
          <Button type="submit" variant="secondary">{t('scam.track.check')}</Button>
          {status && <p role="status" className="text-sm font-medium">{status}</p>}
        </form>
        <form onSubmit={correct} className="space-y-3">
          <Input label={t('scam.track.target')} value={target} maxLength={60} onChange={(e) => setTarget(e.target.value)} />
          <Textarea label={t('scam.track.correction')} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} />
          <Button type="submit" variant="secondary">{t('scam.track.send')}</Button>
        </form>
      </div>
    </Section>
  );
}
