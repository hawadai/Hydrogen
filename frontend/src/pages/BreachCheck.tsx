import { DatabaseZap, ExternalLink, Lock, ScanSearch } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, Input } from '../components/ui/primitives';
import { emailBreaches, RateLimited, siteBreaches, type EmailBreach, type SiteBreach } from '../services/breaches';

/** Trusted services, opened only when the visitor clicks. Nothing they typed is added to the address. */
const SERVICES = [
  { key: 'hibp', name: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/' },
  { key: 'passwords', name: 'Pwned Passwords', url: 'https://haveibeenpwned.com/Passwords' },
  { key: 'safeBrowsing', name: 'Google Safe Browsing', url: 'https://transparencyreport.google.com/safe-browsing/search' },
  { key: 'virustotal', name: 'VirusTotal', url: 'https://www.virustotal.com/' },
  { key: 'phishtank', name: 'PhishTank', url: 'https://phishtank.org/' },
  { key: 'cyberBureau', name: 'Nepal Police Cyber Bureau', url: 'https://cyberbureau.nepalpolice.gov.np/' },
] as const;

const SHOWN = 8;

function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-link underline underline-offset-4">
      {children}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function Entry({ title, meta, data }: { title: string; meta: string; data: string[] }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-3 text-sm">
      <p className="font-semibold break-words">{title}</p>
      <p className="text-muted break-words">{meta}</p>
      {data.length > 0 && <p className="mt-1 break-words">{data.join(', ')}</p>}
    </li>
  );
}

function EmailCheck() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ breaches: EmailBreach[]; pastes: number } | null>(null);
  const [all, setAll] = useState(false);

  const change = (value: string) => {
    setEmail(value);
    setInvalid(false);
    setError('');
    setResult(null);
    setAll(false);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const address = email.trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
    setInvalid(!ok);
    if (!ok || loading) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await emailBreaches(address));
    } catch (failure) {
      setError(t(failure instanceof RateLimited ? 'breach.limit' : 'breach.failed'));
    } finally {
      setLoading(false);
    }
  };

  const passwords = result?.breaches.filter((b) => b.data.some((d) => /password/i.test(d))).length ?? 0;

  return (
    <Card>
      <h2 className="text-lg font-bold">{t('breach.emailTitle')}</h2>
      <form noValidate onSubmit={submit} className="mt-3 space-y-3">
        <Input label={t('breach.email')} type="email" value={email} onChange={(e) => change(e.target.value)} maxLength={254} autoComplete="off" spellCheck={false} disabled={loading} aria-invalid={invalid} />
        {invalid && (
          <p role="alert" className="text-sm text-high">
            {t('breach.invalid')}
          </p>
        )}
        <p className="flex items-start gap-2 text-xs text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('breach.sent')}
        </p>
        <Button type="submit" disabled={loading}>
          <ScanSearch className="size-4" aria-hidden />
          {t('breach.check')}
        </Button>
      </form>
      <div className="mt-4" aria-live="polite">
        {loading && <SkeletonLoader lines={4} />}
        {error && <ErrorState message={error} onRetry={() => void submit()} />}
        {result && result.breaches.length === 0 && <p className="rounded-xl border border-line bg-surface p-3 text-sm">{t('breach.none')}</p>}
        {result && result.breaches.length > 0 && (
          <div className="space-y-3">
            <p className="text-base font-bold text-high">{t('breach.found', { total: result.breaches.length })}</p>
            {passwords > 0 && <p className="text-sm font-semibold">{t('breach.passwords', { total: passwords })}</p>}
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>{t('breach.step1')}</li>
              <li>{t('breach.step2')}</li>
              <li>{t('breach.step3')}</li>
            </ul>
            <ul className="space-y-2">
              {(all ? result.breaches : result.breaches.slice(0, SHOWN)).map((b) => (
                <Entry key={`${b.name}-${b.year}`} title={`${b.name} (${b.year})`} meta={[b.domain, b.records ? t('breach.records', { n: b.records.toLocaleString() }) : ''].filter(Boolean).join(' · ')} data={b.data} />
              ))}
            </ul>
            {!all && result.breaches.length > SHOWN && (
              <Button variant="secondary" onClick={() => setAll(true)}>
                {t('breach.showAll', { total: result.breaches.length })}
              </Button>
            )}
          </div>
        )}
        {result && result.pastes > 0 && <p className="mt-2 text-sm">{t('breach.pastes', { total: result.pastes })}</p>}
      </div>
      <Source href="https://xposedornot.com/">{t('breach.sourceEmail')}</Source>
    </Card>
  );
}

function SiteCheck() {
  const { t } = useTranslation();
  const [list, setList] = useState<SiteBreach[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');

  const load = () => {
    setFailed(false);
    siteBreaches().then(setList, () => setFailed(true));
  };
  useEffect(load, []);

  const needle = query.trim().toLowerCase();
  const searching = needle.length >= 3;
  const matches = searching ? (list ?? []).filter((b) => b.title.toLowerCase().includes(needle) || b.domain.toLowerCase().includes(needle)) : (list ?? []);

  return (
    <Card>
      <h2 className="text-lg font-bold">{t('breach.siteTitle')}</h2>
      <div className="mt-3 space-y-3">
        <Input label={t('breach.site')} hint={t('breach.siteHint')} value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} />
        {failed && <ErrorState message={t('breach.failed')} onRetry={load} />}
        {!failed && !list && <SkeletonLoader lines={5} />}
        {list && (
          <>
            <p className="text-sm font-medium" aria-live="polite">
              {searching ? t(matches.length ? 'breach.matches' : 'breach.noMatch', { total: matches.length }) : t('breach.latest', { total: list.length.toLocaleString() })}
            </p>
            <ul className="space-y-2">
              {matches.slice(0, searching ? 20 : 6).map((b) => (
                <Entry key={b.name} title={b.title} meta={[b.domain, b.date, t('breach.accounts', { n: b.accounts.toLocaleString() })].filter(Boolean).join(' · ')} data={b.data} />
              ))}
            </ul>
          </>
        )}
      </div>
      <Source href="https://haveibeenpwned.com/">{t('breach.sourceSite')}</Source>
    </Card>
  );
}

export default function BreachCheck() {
  const { t } = useTranslation();
  return (
    <div>
      <header className="mb-6 flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-high/15 text-high">
          <DatabaseZap className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t('breach.title')}</h1>
          <p className="mt-1 max-w-2xl text-muted">{t('breach.desc')}</p>
        </div>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <EmailCheck />
        <SiteCheck />
      </div>
      <Card className="mt-5">
        <h2 className="text-lg font-bold">{t('breach.servicesTitle')}</h2>
        <ul className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ key, name, url }) => (
            <li key={key}>
              <Source href={url}>{name}</Source>
              <p className="text-sm text-muted">{t(`breach.services.${key}`)}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
