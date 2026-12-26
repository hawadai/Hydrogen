import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ActionItem, ProviderCard } from '../components/cleanup/cards';
import { Chips, ProgressRing, Reasons, SeverityBadge, BreachDetails } from '../components/cleanup/shared';
import { ErrorState, Modal, SkeletonLoader } from '../components/ui/feedback';
import { Button, ButtonLink, Card, Select } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { errorMessage } from '../services/api';
import { cleanupApi, getKey, REGIONS, requestFor, sitesOf, type AddResult, type Findings, type NewRequest, type Provider, type Region, type Workspace } from '../services/cleanup';

const STEPS = 7;

export default function CleanupWizard() {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const passed = useLocation().state as { findings?: Findings; maskedEmail?: string } | null;
  const [step, setStep] = useState(1);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [region, setRegion] = useState<Region>('NP');
  const [consent, setConsent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [sites, setSites] = useState<string[]>([]);
  const [results, setResults] = useState<AddResult[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setProblem(null);
    try {
      setProviders(await cleanupApi.providers());
      if (getKey()) {
        const saved = await cleanupApi.workspace();
        setWorkspace(saved);
        if (saved.session) setRegion(saved.preferences.region);
      }
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load, i18n.language]);

  /** Runs one server call at a time, so a double click cannot submit twice. */
  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await task();
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const session = workspace?.session ?? null;
  // What step 1 shows: the check just made, or the one saved earlier.
  const fresh = passed?.findings;
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof cleanupApi.analyse>> | null>(null);
  useEffect(() => {
    if (fresh) cleanupApi.analyse(fresh).then(setPreview, (e) => setProblem(errorMessage(e)));
  }, [fresh]);
  const shown = preview ?? session;

  const save = () =>
    run(async () => {
      await cleanupApi.ensureKey();
      await cleanupApi.preferences({ region });
      const next = await cleanupApi.saveSession(fresh ?? { breaches: session?.breaches ?? [], extra_types: [], unnamed: 0 }, passed?.maskedEmail ?? session?.masked_email ?? '');
      setWorkspace(next);
      setPicked(next.suggested_providers.filter((id) => ['hibp_optout', 'google_results_about_you'].includes(id)));
      setStep(2);
    });

  const saveWithoutCheck = () =>
    run(async () => {
      await cleanupApi.ensureKey();
      await cleanupApi.preferences({ region });
      setWorkspace(await cleanupApi.saveSession({ breaches: [], extra_types: [], unnamed: 0 }, ''));
      setStep(2);
    });

  const categories = workspace?.session?.categories ?? [];
  const byId = (id: string) => providers.find((p) => p.id === id);
  const offered = (workspace?.suggested_providers ?? []).filter((id) => id !== 'site_account_deletion' && id !== 'data_deletion_request');
  const accounts = sitesOf(workspace?.session?.breaches ?? []);

  const items: NewRequest[] = [
    ...picked.flatMap((id) => {
      const provider = byId(id);
      return provider ? [requestFor(provider, categories, region)] : [];
    }),
    ...sites.flatMap((site) => {
      const provider = byId('site_account_deletion');
      return provider ? [requestFor(provider, categories, region, site)] : [];
    }),
  ];
  const label = (item: { provider_id: string; target: string }) => [byId(item.provider_id)?.name ?? item.provider_id, item.target].filter(Boolean).join(': ');

  const execute = (list: NewRequest[]) =>
    run(async () => {
      setConfirm(false);
      const added = await cleanupApi.addRequests(list, workspace?.session?.id ?? null);
      setWorkspace(added.workspace);
      setResults(added.results);
      toast(t('cleanup.wizard.added'));
    });

  const update = (id: string, change: { status: string }) => run(async () => setWorkspace(await cleanupApi.updateRequest(id, change)));
  const open = (workspace?.requests ?? []).filter((r) => ['not_started', 'in_progress', 'awaiting_verification'].includes(r.status));

  const toggle = (list: string[], set: (value: string[]) => void, value: string) => set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  if (loading) return <SkeletonLoader lines={8} />;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t('cleanup.start')}</h1>
        <p className="text-sm text-muted">
          {t('cleanup.wizard.step', { step, total: STEPS })}: {t(`cleanup.wizard.steps.${step}`)}
        </p>
        <progress className="mt-2 h-2 w-full accent-[#22d3ee]" max={STEPS} value={step} aria-label={t('cleanup.wizard.step', { step, total: STEPS })} />
      </header>
      {problem && <ErrorState message={problem} onRetry={() => void load()} />}

      {step === 1 && (
        <Card className="space-y-4">
          {shown ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge level={shown.severity} />
                <p className="font-semibold">{shown.breach_count ? t('cleanup.detected', { total: shown.breach_count }) : t('cleanup.preventive')}</p>
              </div>
              <Chips categories={shown.categories} />
              <Reasons reasons={shown.reasons} />
              {session && !fresh && <BreachDetails breaches={session.breaches} />}
            </>
          ) : (
            <div className="space-y-3">
              <p>{t('cleanup.wizard.noCheck')}</p>
              <ButtonLink to="/breach-check">{t('cleanup.runCheck')}</ButtonLink>
            </div>
          )}
          <Select label={t('cleanup.region')} value={region} onChange={(e) => setRegion(e.target.value as Region)} options={REGIONS.map((r) => ({ value: r, label: t(`cleanup.regions.${r}`) }))} />
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{t('cleanup.wizard.consent')}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {shown && (
              <Button disabled={!consent || busy} onClick={save}>
                {t('cleanup.next')}
              </Button>
            )}
            {!shown && (
              <Button variant="secondary" disabled={!consent || busy} onClick={saveWithoutCheck}>
                {t('cleanup.wizard.preventiveOnly')}
              </Button>
            )}
          </div>
        </Card>
      )}

      {step === 2 && workspace && (
        <Card className="space-y-4">
          {offered.length + accounts.length === 0 && <p className="text-sm text-muted">{t('cleanup.wizard.noRemovals')}</p>}
          {offered.length > 0 && (
            <fieldset>
              <legend className="font-semibold">{t('cleanup.wizard.removals')}</legend>
              {offered.map((id) => (
                <label key={id} className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-4" checked={picked.includes(id)} onChange={() => toggle(picked, setPicked, id)} />
                  {byId(id)?.name}
                </label>
              ))}
            </fieldset>
          )}
          {accounts.length > 0 && (
            <fieldset>
              <legend className="font-semibold">{t('cleanup.wizard.accounts')}</legend>
              <p className="text-xs text-muted">{t('cleanup.wizard.accountsNote')}</p>
              {accounts.map((site) => (
                <label key={site} className="flex min-h-11 items-center gap-3 break-all text-sm">
                  <input type="checkbox" className="size-4" checked={sites.includes(site)} onChange={() => toggle(sites, setSites, site)} />
                  {site}
                </label>
              ))}
            </fieldset>
          )}
          <p className="text-sm text-muted">{t('cleanup.wizard.security', { total: workspace.actions.length })}</p>
          <Button onClick={() => setStep(3)}>{t('cleanup.next')}</Button>
        </Card>
      )}

      {step === 3 && (
        <>
          {[...new Set(items.map((i) => i.provider_id))].map((id) => {
            const provider = byId(id);
            return provider && <ProviderCard key={id} provider={provider} />;
          })}
          {items.length === 0 && <Card>{t('cleanup.wizard.nothingChosen')}</Card>}
          <Button onClick={() => setStep(items.length ? 4 : 7)}>{t('cleanup.next')}</Button>
        </>
      )}

      {step === 4 && (
        <Card className="space-y-4">
          <p className="font-semibold">{t('cleanup.wizard.will', { total: items.length })}</p>
          <ul className="list-disc pl-5 text-sm">
            {items.map((item) => (
              <li key={label(item)}>{label(item)}</li>
            ))}
          </ul>
          <p className="text-sm">{t('cleanup.wizard.nothingSent')}</p>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 size-4 shrink-0" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t('cleanup.wizard.agree')}</span>
          </label>
          <Button disabled={!agreed} onClick={() => setStep(5)}>
            {t('cleanup.next')}
          </Button>
        </Card>
      )}

      {step === 5 && (
        <Card className="space-y-4">
          {!results ? (
            <>
              <p className="text-sm">{t('cleanup.wizard.supported')}</p>
              <Button disabled={busy} onClick={() => setConfirm(true)}>
                {t('cleanup.runAll')}
              </Button>
            </>
          ) : (
            <>
              <ul className="space-y-1 text-sm" aria-live="polite">
                {results.map((r) => (
                  <li key={r.provider_id + r.target}>
                    {label(r)}: <span className="font-semibold">{t(`cleanup.wizard.outcome.${r.outcome}`)}</span>
                  </li>
                ))}
              </ul>
              <Button onClick={() => setStep(6)}>{t('cleanup.next')}</Button>
            </>
          )}
          <Modal open={confirm} title={t('cleanup.runAll')} onClose={() => setConfirm(false)}>
            <ul className="list-disc pl-5 text-sm">
              {items.map((item) => (
                <li key={label(item)}>{t('cleanup.wizard.addLine', { name: label(item) })}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">{t('cleanup.wizard.nothingSent')}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void execute(items)}>
                {t('common.confirm')}
              </Button>
            </div>
          </Modal>
        </Card>
      )}

      {step === 6 && (
        <>
          <p className="text-sm">{t('cleanup.wizard.manualIntro')}</p>
          {open.map((request) => {
            const provider = byId(request.provider_id);
            return (
              provider && (
                <ProviderCard key={request.id} provider={request.target ? { ...provider, name: `${provider.name}: ${request.target}` } : provider}>
                  <Button disabled={busy} onClick={() => void update(request.id, { status: 'submitted' })}>
                    {t('cleanup.wizard.iSent')}
                  </Button>
                </ProviderCard>
              )
            );
          })}
          {open.length === 0 && <Card>{t('cleanup.wizard.noneLeft')}</Card>}
          <Button onClick={() => setStep(7)}>{t('cleanup.next')}</Button>
        </>
      )}

      {step === 7 && workspace && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <ProgressRing percent={workspace.progress.percent} />
            <ul className="text-sm">
              <li>{t('cleanup.metrics.security', { done: workspace.progress.security_done, total: workspace.progress.security_total })}</li>
              <li>{t('cleanup.metrics.submitted', { total: workspace.progress.submitted })}</li>
              <li>{t('cleanup.metrics.confirmed', { total: workspace.progress.confirmed })}</li>
              <li>{t('cleanup.metrics.outstanding', { total: workspace.progress.outstanding })}</li>
            </ul>
          </div>
          <p className="text-xs text-muted">{t('cleanup.progressNote')}</p>
          <ul className="space-y-2">
            {workspace.actions.filter((a) => a.status === 'todo').slice(0, 5).map((action) => (
              <ActionItem key={action.id} action={action} region={region} disabled={busy} onChange={(status) => void run(async () => setWorkspace(await cleanupApi.action(action.id, status)))} />
            ))}
          </ul>
          <p className="text-sm">{t('cleanup.notice')}</p>
          <ButtonLink to="/privacy-cleanup">{t('cleanup.viewDashboard')}</ButtonLink>
        </Card>
      )}

      {step > 1 && step < 7 && (
        <Button variant="ghost" onClick={() => setStep(step - 1)}>
          {t('cleanup.back')}
        </Button>
      )}
    </div>
  );
}
