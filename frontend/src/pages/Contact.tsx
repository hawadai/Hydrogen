/** Requests to the moderators, and the official places to turn to. */
import { ExternalLink, Phone } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, Input, Textarea } from '../components/ui/primitives';
import { useAsync } from '../hooks/useAsync';
import { api, errorMessage } from '../services/api';
import { scam } from '../services/scam';
import { dateOnly } from '../utils/format';

export default function Contact() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const plan = useAsync(() => api.emergency('money'), [i18n.language]);
  const [about, setAbout] = useState('');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hash === '#official' && plan.data) document.getElementById('official')?.scrollIntoView();
  }, [hash, plan.data]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!about.trim() || message.trim().length < 10) return setError(t('site.contact.short'));
    setError(null);
    setState('sending');
    try {
      await scam.correction(about.trim(), message.trim());
      setState('sent');
    } catch (failure) {
      setError(errorMessage(failure));
      setState('idle');
    }
  };

  return (
    <div className="mx-auto max-w-2xl lg:mx-0 space-y-10">
      <header>
        <h1 className="page-title">{t('site.contact.title')}</h1>
        <p className="mt-2 text-muted">{t('site.contact.lead')}</p>
      </header>
      <Card className="rounded-3xl sm:p-8">
        {state === 'sent' ? (
          <p role="status" className="py-6 text-center font-medium">{t('site.contact.sent')}</p>
        ) : (
          <form noValidate onSubmit={send} className="space-y-4">
            <Input label={t('site.contact.about')} value={about} maxLength={60} onChange={(e) => setAbout(e.target.value)} />
            <Textarea label={t('site.contact.message')} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} />
            <p className="text-xs text-muted">{t('site.contact.private')}</p>
            {error && <p role="alert" className="text-sm font-medium text-high">{error}</p>}
            <Button type="submit" disabled={state === 'sending'}>{t('site.contact.send')}</Button>
          </form>
        )}
      </Card>
      <section id="official" aria-labelledby="official-title" className="scroll-mt-24">
        <h2 id="official-title" className="text-xl font-semibold sm:text-2xl">{t('site.contact.official')}</h2>
        {plan.error && !plan.data ? (
          <ErrorState message={plan.error} onRetry={plan.retry} />
        ) : !plan.data ? (
          <SkeletonLoader />
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">{t('site.contact.officialNote', { date: dateOnly(plan.data.contacts_checked_on) })}</p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {plan.data.contacts.map((c) => (
                <li key={c.name} className="py-4">
                  <p className="font-semibold">{c.name}</p>
                  <div className="flex flex-wrap gap-x-5">
                    {c.phones.map((phone) => (
                      <a key={phone} href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-link"><Phone className="size-4" aria-hidden />{phone}</a>
                    ))}
                    {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center break-all text-sm text-link">{c.email}</a>}
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-link">{t('site.contact.visit')}<ExternalLink className="size-3.5" aria-hidden /></a>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
