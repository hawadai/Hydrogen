import { Copy, Download, ShieldQuestion, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ActionItem, ProviderCard, RequestCard } from '../components/cleanup/cards';
import { LetterBuilder } from '../components/cleanup/LetterBuilder';
import { BreachDetails, Chips, ProgressRing, Reasons, SeverityBadge, StatusBadge, Tabs } from '../components/cleanup/shared';
import { ConfirmationDialog, EmptyState, ErrorState, Modal, SkeletonLoader } from '../components/ui/feedback';
import { Button, ButtonLink, Card, Input, Select } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { errorMessage } from '../services/api';
import { cleanupApi, forgetKey, getKey, REGIONS, requestFor, setKey, type NewRequest, type Provider, type Region, type Workspace } from '../services/cleanup';
import { downloadText, setHistory } from '../utils/storage';

const TABS = ['overview', 'removal', 'security', 'tracker', 'history', 'settings'] as const;
type Tab = (typeof TABS)[number];

export default function PrivacyCleanup() {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((x) => x === params.get('tab')) ?? 'overview';
  const show = (next: Tab) => setParams({ tab: next }, { replace: true });
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(() => Boolean(getKey()));
  const [adding, setAdding] = useState<NewRequest[] | null>(null);
  const [wipe, setWipe] = useState<'cleanup' | 'history' | null>(null);
  const [reveal, setReveal] = useState(false);
  const [otherKey, setOtherKey] = useState('');

  const load = useCallback(async () => {
    setProblem(null);
    try {
      setProviders(await cleanupApi.providers());
      setWorkspace(await cleanupApi.saved());
      setHasKey(Boolean(getKey()));
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load, i18n.language]);

  const run = async (task: () => Promise<Workspace>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      setWorkspace(await task());
      if (done) toast(done);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const byId = (id: string) => providers.find((p) => p.id === id);
  const region: Region = workspace?.preferences.region ?? 'NP';
  const categories = workspace?.session?.categories ?? [];
  const session = workspace?.session ?? null;
  const progress = workspace?.progress;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
  const due = workspace?.preferences.reminders_enabled ? workspace.requests.filter((r) => r.follow_up_on && r.follow_up_on <= today && !['confirmed', 'cancelled'].includes(r.status)) : [];
  const suggested = workspace?.suggested_providers ?? [];
  const available = providers.filter((p) => p.regions.includes('global') || p.regions.includes(region));
  const when = (value: string) => new Date(value).toLocaleString(i18n.language === 'ne' ? 'ne-NP' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const tracked = (id: string) => workspace?.requests.some((r) => r.provider_id === id && !['confirmed', 'rejected', 'failed', 'cancelled'].includes(r.status));

  const addAll = () =>
    setAdding(suggested.flatMap((id) => {
      const provider = byId(id);
      return provider && !['site_account_deletion', 'data_deletion_request'].includes(id) && !tracked(id) ? [requestFor(provider, categories, region)] : [];
    }));

  const add = (items: NewRequest[]) =>
    run(async () => {
      setAdding(null);
      await cleanupApi.ensureKey();
      setHasKey(true);
      return (await cleanupApi.addRequests(items, session?.id ?? null)).workspace;
    }, t('cleanup.wizard.added'));

  const metrics: [string, string | number][] = progress
    ? [
        ['total', progress.total], ['completed', progress.completed], ['pending', progress.pending], ['confirmed', progress.confirmed],
        ['failed', progress.failed], ['securityLeft', progress.security_total - progress.security_done],
      ]
    : [];

  if (loading) return <SkeletonLoader lines={8} />;
  if (problem && !workspace) return <ErrorState message={problem} onRetry={() => void load()} />;

  const nothingYet = (
    <Card>
      <EmptyState icon={ShieldQuestion} title={t('cleanup.empty')} text={t('cleanup.emptyText')}>
        <ButtonLink to="/breach-check">{t('cleanup.runCheck')}</ButtonLink>
        <ButtonLink to="/privacy-cleanup/start" variant="secondary">
          {t('cleanup.start')}
        </ButtonLink>
      </EmptyState>
    </Card>
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{t('cleanup.title')}</h1>
        <ButtonLink to="/privacy-cleanup/start">{t('cleanup.start')}</ButtonLink>
      </header>
      <p className="rounded-xl border border-moderate/50 bg-moderate/10 backdrop-blur-xl p-3 text-sm">{t('cleanup.notice')}</p>
      {workspace?.temporary_storage && <p className="rounded-xl border border-high/50 bg-high/10 backdrop-blur-xl p-3 text-sm">{t('cleanup.temporary')}</p>}
      <Tabs tabs={TABS} current={tab} onChange={show} label={(x) => t(`cleanup.tabs.${x}`)} />

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
        {tab === 'overview' &&
          (!workspace ? (
            nothingYet
          ) : (
            <>
              {due.length > 0 && (
                <Card className="border-moderate/50 text-sm">
                  <p className="font-semibold">{t('cleanup.due', { total: due.length })}</p>
                  <Button variant="secondary" className="mt-2" onClick={() => show('tracker')}>
                    {t('cleanup.tabs.tracker')}
                  </Button>
                </Card>
              )}
              <Card className="flex flex-wrap items-center gap-5">
                <ProgressRing percent={progress!.percent} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t('cleanup.progress')}</p>
                  <p className="text-sm text-muted">{t('cleanup.progressNote')}</p>
                  <p className="mt-2 text-sm">{t('cleanup.metrics.submitted', { total: progress!.submitted })}</p>
                  <p className="text-sm">{t('cleanup.metrics.security', { done: progress!.security_done, total: progress!.security_total })}</p>
                </div>
              </Card>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {metrics.map(([key, value]) => (
                  <li key={key} className="glass rounded-2xl p-4">
                    <p className="font-mono text-2xl font-bold">{value}</p>
                    <p className="text-sm text-muted">{t(`cleanup.cards.${key}`)}</p>
                  </li>
                ))}
              </ul>
              {session && (
                <Card className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge level={session.severity} />
                    <p className="font-semibold">{session.breach_count ? t('cleanup.detected', { total: session.breach_count }) : t('cleanup.preventive')}</p>
                  </div>
                  <p className="text-xs text-muted">
                    {session.masked_email} {when(session.created_at)}
                  </p>
                  <Chips categories={session.categories} />
                  <Reasons reasons={session.reasons} />
                  <BreachDetails breaches={session.breaches} />
                </Card>
              )}
              <Card>
                <h2 className="font-semibold">{t('cleanup.meaningTitle')}</h2>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                  {['removed_site', 'delisted', 'hidden_search', 'app', 'stolen'].map((key) => (
                    <li key={key}>{t(`cleanup.meaning.${key}`)}</li>
                  ))}
                </ul>
              </Card>
            </>
          ))}

        {tab === 'removal' && (
          <>
            {suggested.length > 0 && (
              <Button onClick={addAll} disabled={busy}>
                {t('cleanup.runAll')}
              </Button>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {[...available].sort((a, b) => Number(suggested.includes(b.id)) - Number(suggested.includes(a.id))).map((provider) => (
                <ProviderCard key={provider.id} provider={provider}>
                  {suggested.includes(provider.id) && <span className="text-xs font-semibold text-cyan">{t('cleanup.suggested')}</span>}
                  <Button variant="secondary" disabled={busy || tracked(provider.id)} onClick={() => setAdding([requestFor(provider, categories, region)])}>
                    {t(tracked(provider.id) ? 'cleanup.inTracker' : 'cleanup.addTracker')}
                  </Button>
                </ProviderCard>
              ))}
            </div>
            <LetterBuilder key={`${region}-${categories.join()}`} categories={categories} region={region} />
          </>
        )}

        {tab === 'security' &&
          (workspace?.actions.length ? (
            <>
              <p className="text-sm text-muted">{t('cleanup.neverAsk')}</p>
              <ul className="space-y-2">
                {workspace.actions.map((action) => (
                  <ActionItem key={action.id} action={action} region={region} disabled={busy} onChange={(status) => void run(() => cleanupApi.action(action.id, status))} />
                ))}
              </ul>
            </>
          ) : (
            nothingYet
          ))}

        {tab === 'tracker' &&
          (workspace?.requests.length ? (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {workspace.requests.map((request) => (
                <RequestCard key={request.id} request={request} provider={byId(request.provider_id)} busy={busy} onUpdate={(change) => void run(() => cleanupApi.updateRequest(request.id, change), t('cleanup.saved'))} />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState icon={ShieldQuestion} title={t('cleanup.noRequests')} text={t('cleanup.noRequestsText')}>
                <Button onClick={() => show('removal')}>{t('cleanup.tabs.removal')}</Button>
              </EmptyState>
            </Card>
          ))}

        {tab === 'history' &&
          (workspace?.history.length ? (
            <Card>
              <ol className="space-y-3 border-l border-line pl-4 text-sm">
                {workspace.history.map((entry, i) => (
                  <li key={i}>
                    <time className="text-xs text-muted" dateTime={entry.at}>
                      {when(entry.at)}
                    </time>
                    <p className="flex flex-wrap items-center gap-2">
                      {entry.type === 'check' && (
                        <>
                          {t('cleanup.historyCheck', { total: entry.breaches })} <SeverityBadge level={entry.severity!} />
                        </>
                      )}
                      {entry.type === 'action' && t('cleanup.historyAction', { name: t(`cleanup.actions.${entry.key}.title`) })}
                      {entry.type === 'request' && (
                        <>
                          {byId(entry.provider_id!)?.name ?? entry.provider_id} <StatusBadge status={entry.status!} />
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>
          ) : (
            nothingYet
          ))}

        {tab === 'settings' && (
          <>
            {workspace && (
              <Card className="space-y-4">
                <Select label={t('cleanup.region')} value={region} disabled={busy} onChange={(e) => void run(() => cleanupApi.preferences({ region: e.target.value as Region }), t('cleanup.saved'))} options={REGIONS.map((r) => ({ value: r, label: t(`cleanup.regions.${r}`) }))} />
                <Select label={t('cleanup.retention')} value={String(workspace.preferences.retention_days)} disabled={busy} onChange={(e) => void run(() => cleanupApi.preferences({ retention_days: Number(e.target.value) }), t('cleanup.saved'))} options={[30, 90, 180, 365].map((d) => ({ value: String(d), label: t('cleanup.days', { total: d }) }))} />
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-4" checked={workspace.preferences.reminders_enabled} disabled={busy} onChange={(e) => void run(() => cleanupApi.preferences({ reminders_enabled: e.target.checked }), t('cleanup.saved'))} />
                  {t('cleanup.reminders')}
                </label>
              </Card>
            )}
            <Card className="space-y-2 text-sm">
              <h2 className="font-semibold">{t('cleanup.storedTitle')}</h2>
              <p>{t('cleanup.stored')}</p>
              <p>{t('cleanup.retentionText')}</p>
            </Card>
            <Card className="space-y-3">
              <h2 className="font-semibold">{t('cleanup.keyTitle')}</h2>
              <p className="text-sm text-muted">{t('cleanup.keyText')}</p>
              {hasKey && (
                <>
                  {reveal && <p className="break-all rounded-lg bg-raised px-3 py-2 font-mono text-xs">{getKey()}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setReveal(!reveal)}>
                      {t(reveal ? 'cleanup.hideKey' : 'cleanup.showKey')}
                    </Button>
                    <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(getKey()).then(() => toast(t('cleanup.keyCopied')), () => toast(t('common.copyFailed')))}>
                      <Copy className="size-4" aria-hidden />
                      {t('cleanup.copyKey')}
                    </Button>
                  </div>
                </>
              )}
              <Input label={t('cleanup.otherKey')} value={otherKey} autoComplete="off" spellCheck={false} maxLength={100} onChange={(e) => setOtherKey(e.target.value.trim())} />
              <Button
                variant="secondary"
                disabled={otherKey.length < 20 || busy}
                onClick={() => {
                  const before = getKey();
                  setKey(otherKey);
                  cleanupApi.workspace().then(
                    (w) => { setWorkspace(w); setHasKey(true); setOtherKey(''); toast(t('cleanup.saved')); },
                    () => { if (before) setKey(before); else forgetKey(); toast(t('cleanup.badKey')); },
                  );
                }}
              >
                {t('cleanup.useKey')}
              </Button>
            </Card>
            <Card className="flex flex-wrap gap-2">
              {workspace && (
                <>
                  <Button variant="secondary" onClick={() => void cleanupApi.export().then((w) => downloadText('privacy-cleanup-data.json', JSON.stringify(w, null, 2)), (e) => toast(errorMessage(e)))}>
                    <Download className="size-4" aria-hidden />
                    {t('cleanup.export')}
                  </Button>
                  <Button variant="danger" onClick={() => setWipe('cleanup')}>
                    <Trash2 className="size-4" aria-hidden />
                    {t('cleanup.deleteAll')}
                  </Button>
                </>
              )}
              <Button variant="danger" onClick={() => setWipe('history')}>
                <Trash2 className="size-4" aria-hidden />
                {t('cleanup.deleteHistory')}
              </Button>
            </Card>
          </>
        )}
      </div>

      <Modal open={adding !== null} title={t('cleanup.runAll')} onClose={() => setAdding(null)}>
        {adding?.length ? (
          <ul className="list-disc pl-5 text-sm">
            {adding.map((item) => (
              <li key={item.provider_id}>{t('cleanup.wizard.addLine', { name: byId(item.provider_id)?.name })}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">{t('cleanup.allTracked')}</p>
        )}
        <p className="mt-3 text-sm text-muted">{t('cleanup.wizard.nothingSent')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAdding(null)}>
            {t('common.cancel')}
          </Button>
          {Boolean(adding?.length) && (
            <Button disabled={busy} onClick={() => void add(adding!)}>
              {t('common.confirm')}
            </Button>
          )}
        </div>
      </Modal>
      <ConfirmationDialog
        open={wipe !== null}
        title={t(wipe === 'history' ? 'cleanup.deleteHistory' : 'cleanup.deleteAll')}
        message={t(wipe === 'history' ? 'cleanup.deleteHistoryText' : 'cleanup.deleteAllText')}
        onCancel={() => setWipe(null)}
        onConfirm={() => {
          const what = wipe;
          setWipe(null);
          if (what === 'history') {
            setHistory([]);
            return toast(t('cleanup.deleted'));
          }
          cleanupApi.erase().then(
            () => { setWorkspace(null); setHasKey(false); setReveal(false); toast(t('cleanup.deleted')); },
            (e) => toast(errorMessage(e)),
          );
        }}
      />
    </div>
  );
}
