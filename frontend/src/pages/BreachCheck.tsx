import { DatabaseZap, ExternalLink, Lock, ScanSearch } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CleanupSummary } from '../components/cleanup/CleanupSummary';
import { ChecksLeft, LockedCard } from '../components/plans/PlanParts';
import { ErrorState } from '../components/ui/feedback';
import { Button, Card, Input } from '../components/ui/primitives';
import { maskEmail, type Findings } from '../services/cleanup';
import { EMAIL_SOURCES, groupBySite, lookupSource, NoChecksLeft, RateLimited, siteBreaches, startCheck, type EmailSource, type SiteBreach, type SourceResult, type Ticket } from '../services/breaches';

/** Trusted services, opened only when the visitor clicks. Nothing they typed is added to the address. */
const SERVICES = [
  { key: 'hibp', name: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/' },
  { key: 'passwords', name: 'Pwned Passwords', url: 'https://haveibeenpwned.com/Passwords' },
  { key: 'hpi', name: 'HPI Identity Leak Checker', url: 'https://ilc.hpi.de/' },
  { key: 'bonn', name: 'University of Bonn Leak Checker', url: 'https://leakchecker.uni-bonn.de/en/index' },
  { key: 'cybernews', name: 'Cybernews', url: 'https://cybernews.com/personal-data-leak-check/' },
  { key: 'fsecure', name: 'F-Secure', url: 'https://www.f-secure.com/us-en/identity-theft-checker' },
  { key: 'bitdefender', name: 'Bitdefender', url: 'https://www.bitdefender.com/en-us/consumer/digital-footprint-checker' },
  { key: 'safeBrowsing', name: 'Google Safe Browsing', url: 'https://transparencyreport.google.com/safe-browsing/search' },
  { key: 'virustotal', name: 'VirusTotal', url: 'https://www.virustotal.com/' },
  { key: 'phishtank', name: 'PhishTank', url: 'https://phishtank.org/' },
  { key: 'cyberBureau', name: 'Nepal Police Cyber Bureau', url: 'https://cyberbureau.nepalpolice.gov.np/' },
] as const;

const SHOWN = 8;

const SOURCE_INFO: Record<EmailSource, { name: string; url: string }> = {
  xposedornot: { name: 'XposedOrNot', url: 'https://xposedornot.com/' },
  leakcheck: { name: 'LeakCheck', url: 'https://leakcheck.io/' },
  orelys: { name: 'Orelys', url: 'https://docs.orelys.io/data-breaches/breach-search' },
  projectdiscovery: { name: 'ProjectDiscovery', url: 'https://docs.projectdiscovery.io/api-reference/leaks/get-email-stats' },
  infosearch: { name: 'InfoSearch', url: 'https://infosearch.io/docs' },
};

type Outcome = SourceResult | 'limited' | 'failed';

function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-link underline underline-offset-4">
      {children}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function Entry({ title, meta, data, details }: { title: string; meta: string; data: string[]; details?: ReactNode }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-3 text-sm">
      <p className="font-semibold break-words">{title}</p>
      <p className="text-muted break-words">{meta}</p>
      {data.length > 0 && <p className="mt-1 break-words">{data.join(', ')}</p>}
      {details}
    </li>
  );
}

function EmailCheck() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [asked, setAsked] = useState(false);
  const [outcomes, setOutcomes] = useState<Partial<Record<EmailSource, Outcome>>>({});
  const [catalog, setCatalog] = useState<SiteBreach[]>([]);
  const [filter, setFilter] = useState('');
  const [all, setAll] = useState(false);
  const [stopped, setStopped] = useState<string | null>(null);
  const [full, setFull] = useState(true);
  const pass = useRef<Ticket & { until: number } | null>(null); // lets failed sources be asked again without a second check
  const run = useRef(0);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => () => void run.current++, []); // leaving the page during the wait stops the check

  const change = (value: string) => {
    run.current++; // answers for the previous address are ignored
    setEmail(value);
    setInvalid(false);
    setAsked(false);
    setStopped(null);
    setWaiting(0);
    pass.current = null;
    setOutcomes({});
    setFilter('');
    setAll(false);
  };

  const done = Object.keys(outcomes).length;
  const loading = asked && !stopped && done < EMAIL_SOURCES.length;

  const submit = async (again: boolean) => {
    const address = email.trim();
    const ok = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(address);
    setInvalid(!ok);
    if (!ok || loading) return;
    const mine = ++run.current;
    const known = again && pass.current && pass.current.until > Date.now() ? pass.current : null;
    const sources = EMAIL_SOURCES.filter((source) => !known || typeof outcomes[source] !== 'object');
    setAsked(true);
    setStopped(null);
    setOutcomes(known ? Object.fromEntries(Object.entries(outcomes).filter(([, o]) => typeof o === 'object')) : {});
    setAll(false);
    let ticket: Ticket;
    try {
      ticket = known ?? (await startCheck(address));
    } catch (failure) {
      if (mine === run.current) setStopped(t(failure instanceof NoChecksLeft ? 'plans.limitReached' : failure instanceof RateLimited ? 'breach.limit' : 'errors.network'));
      return;
    }
    if (mine !== run.current) return;
    if (!known) pass.current = { ...ticket, until: Date.now() + 13 * 60_000 };
    setFull(ticket.full);
    if (!known) {
      for (let left = ticket.wait; left > 0; left--) {
        setWaiting(left);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (mine !== run.current) return;
      }
      setWaiting(0);
    }
    // Public incident descriptions for the sites that match. The address is not part of this request.
    if (ticket.full) siteBreaches().then(setCatalog, () => {});
    for (const source of sources) {
      lookupSource(source, address, ticket)
        .catch((failure: unknown): Outcome => (failure instanceof RateLimited ? 'limited' : 'failed'))
        .then((outcome) => mine === run.current && setOutcomes((previous) => ({ ...previous, [source]: outcome })));
    }
  };

  const answered = EMAIL_SOURCES.flatMap((source) => {
    const outcome = outcomes[source];
    return typeof outcome === 'object' && !outcome.skipped ? [{ source, ...outcome }] : [];
  });
  const groups = groupBySite(answered);
  const failed = Object.values(outcomes).filter((o) => typeof o === 'string').length;
  const skipped = Object.values(outcomes).some((o) => typeof o === 'object' && o.skipped);
  const flagged = answered.some((r) => r.flagged);
  const hidden = answered.reduce((total, r) => total + (r.hidden ?? 0), 0);
  const pastes = answered.reduce((total, r) => total + (r.pastes ?? 0), 0);
  const fields = answered.find((r) => r.fields?.length)?.fields;
  // Sources overlap and cannot be compared without names, so the largest single answer is the safe number.
  const locked = Math.max(0, ...answered.map((r) => r.locked ?? 0));
  const kinds = [...new Set(answered.flatMap((r) => r.kinds ?? []))];
  const found = groups.length > 0 || locked > 0 || flagged || hidden > 0 || pastes > 0;
  const passwords = groups.filter((g) => g.rows.some((r) => r.data?.some((d) => /password/i.test(d)))).length;

  const needle = filter.trim().toLowerCase();
  const matches = groups.filter((g) => g.key.includes(needle) || g.rows.some((r) => `${r.name} ${SOURCE_INFO[r.source].name}`.toLowerCase().includes(needle)));

  // What the cleanup feature works from: only what the sources reported, and no email address.
  // Very long results are summed up after the first 200, to keep the request small.
  const labels = (values: string[]) => [...new Set(values)].slice(0, 40).map((d) => d.slice(0, 80));
  const beyond = groups.slice(200);
  const findings: Findings = {
    breaches: groups.slice(0, 200).map((g) => ({
      name: (g.key.includes('.') ? g.key : g.rows[0].name).slice(0, 120),
      date: (g.latest ?? '').slice(0, 80),
      data: labels(g.rows.flatMap((r) => r.data ?? [])),
    })),
    extra_types: labels([...(fields ?? []), ...beyond.flatMap((g) => g.rows.flatMap((r) => r.data ?? []))]),
    unnamed: beyond.length + (hidden || (flagged && !groups.length ? 1 : 0)),
  };

  const status = (source: EmailSource) => {
    const outcome = outcomes[source];
    if (!outcome) return t(waiting ? 'plans.breach.queued' : 'breach.checking');
    if (typeof outcome === 'string') return t(outcome === 'limited' ? 'breach.limited' : 'breach.unavailable');
    if (outcome.skipped) return t('breach.skipped');
    const reports = outcome.rows.length || outcome.locked;
    if (reports) return t('breach.reports', { count: reports });
    if (outcome.flagged) return t('breach.flagged');
    return t(outcome.pastes ? 'breach.textMatch' : 'breach.noneShort');
  };

  const headline = () => {
    if (groups.length) return t('breach.found', { count: groups.length });
    if (locked) return t('plans.breach.atLeast', { count: locked });
    if (found) return t('breach.exposed');
    if (waiting) return t('plans.breach.waitTitle');
    if (loading) return t('breach.checking');
    if (!answered.length) return t('breach.failed');
    // A source that did not answer is a gap, so this is not the same as "not found".
    return t(failed ? 'breach.incomplete' : 'breach.none');
  };

  return (
    <Card>
      <h2 className="text-lg font-bold">{t('breach.emailTitle')}</h2>
      <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void submit(false); }} className="mt-3 space-y-3">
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
        <ChecksLeft />
      </form>

      {stopped && <ErrorState message={stopped} onRetry={() => void submit(false)} />}
      {asked && !stopped && (
        <div className="mt-4 space-y-3">
          <p role="status" className={`text-base font-bold ${found ? 'text-high' : ''}`}>
            {headline()}
          </p>
          {waiting > 0 && (
            <p className="text-sm text-muted">
              {t('plans.breach.wait', { count: waiting })}{' '}
              <Link to="/plans" className="text-link underline underline-offset-4">{t('plans.see')}</Link>
            </p>
          )}
          <ul className="grid gap-2 sm:grid-cols-2">
            {EMAIL_SOURCES.map((source) => (
              <li key={source} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                <span className="font-semibold">{SOURCE_INFO[source].name}</span>
                <span className={typeof outcomes[source] === 'string' ? 'text-moderate' : 'text-muted'}>{status(source)}</span>
              </li>
            ))}
          </ul>
          {!loading && (failed > 0 || skipped) && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
              <span>{t('breach.gaps')}</span>
              {failed > 0 && (
                <Button variant="secondary" onClick={() => void submit(true)}>
                  {t('common.retry')}
                </Button>
              )}
            </div>
          )}
          {!loading && !found && answered.length > 0 && <p className="text-sm text-muted">{t('breach.noneNote')}</p>}
          {groups.length > 1 && <p className="text-sm text-muted">{t('breach.grouped')}</p>}
          {passwords > 0 && <p className="text-sm font-semibold">{t('breach.passwords', { total: passwords })}</p>}
          {flagged && <p className="text-sm">{t('breach.flaggedNote')}</p>}
          {hidden > 0 && <p className="text-sm">{t('breach.hidden', { total: hidden })}</p>}
          {pastes > 0 && <p className="text-sm">{t('breach.pastes', { count: pastes })}</p>}
          {fields && <p className="text-sm text-muted break-words">{t('breach.fields', { list: fields.join(', ') })}</p>}
          {kinds.length > 0 && <p className="break-words text-sm">{t('plans.breach.kinds', { list: kinds.join(', ') })}</p>}
          {kinds.some((kind) => /password/i.test(kind)) && <p className="text-sm font-semibold">{t('plans.breach.passwords')}</p>}
          {found && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>{t(full ? 'breach.step1' : 'plans.breach.step1')}</li>
              <li>{t('breach.step2')}</li>
              <li>{t('breach.step3')}</li>
            </ul>
          )}
          {groups.length > SHOWN && <Input label={t('breach.filter')} type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />}
          {groups.length > 0 && (
            <ul className="space-y-2">
              {(all ? matches : matches.slice(0, SHOWN)).map((group) => {
                const related = catalog.filter((b) => b.domain && b.domain.toLowerCase() === group.key);
                const summaries = group.rows.flatMap((r) => (r.details ? [r.details] : []));
                return (
                  <Entry
                    key={group.key}
                    title={group.key.includes('.') ? group.key : group.rows[0].name}
                    meta={group.rows
                      .map((r) => [SOURCE_INFO[r.source].name, r.date || t('breach.noDate'), r.unverified ? t('breach.unverified') : ''].filter(Boolean).join(' '))
                      .join(' · ')}
                    data={[...new Set(group.rows.flatMap((r) => r.data ?? []))]}
                    details={
                      (summaries.length > 0 || related.length > 0) && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-link">{t('breach.incident')}</summary>
                          {summaries.map((text) => (
                            <p key={text} className="mt-1 break-words text-muted">
                              {text}
                            </p>
                          ))}
                          {related.map((b) => (
                            <p key={b.name} className="mt-1 break-words text-muted">
                              {t('breach.publicIncident', { title: b.title, date: b.date, data: b.data.join(', ') })}
                            </p>
                          ))}
                        </details>
                      )
                    }
                  />
                );
              })}
            </ul>
          )}
          {!all && matches.length > SHOWN && (
            <Button variant="secondary" onClick={() => setAll(true)}>
              {t('breach.showAll', { total: matches.length })}
            </Button>
          )}
          {!full && !loading && found && <LockedCard title={t('plans.breach.title')} text={t('plans.breach.text')} />}
          {full && !loading && answered.length > 0 && <CleanupSummary findings={findings} maskedEmail={maskEmail(email)} />}
        </div>
      )}
      <p className="mt-2 text-sm text-muted">{t('breach.sourceEmail')}</p>
      <div className="flex flex-wrap gap-x-4">
        {EMAIL_SOURCES.map((source) => (
          <Source key={source} href={SOURCE_INFO[source].url}>
            {SOURCE_INFO[source].name}
          </Source>
        ))}
      </div>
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
        {!failed && !list && (
          <div role="status" aria-label={t('common.loading')} className="space-y-2 pt-8">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-raised" />)}
          </div>
        )}
        {list && (
          <>
            <p className="text-sm font-medium" aria-live="polite">
              {searching ? matches.length ? t('breach.matches', { count: matches.length }) : t('breach.noMatch') : t('breach.latest', { total: list.length.toLocaleString() })}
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
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-electric/15 text-link">
          <DatabaseZap className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="page-title">{t('breach.title')}</h1>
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
