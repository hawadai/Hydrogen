import { Flag, History, Lightbulb, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ToolGrid } from '../components/dashboard/ToolCard';
import { CategoryChart } from '../components/reports/Charts';
import { ReportCard } from '../components/reports/ReportCard';
import { RiskBadge } from '../components/scanners/RiskAssessment';
import { EmptyState, ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { Button, ButtonLink, Card, Input } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { getHistory } from '../utils/storage';

/** Picks a scanner from what was typed. The value travels in router state, never in the URL. */
export function routeFor(value: string): string {
  if (/^\+?[\d\s-]{6,17}$/.test(value)) return '/phone-checker';
  if (!/\s/.test(value) && /^([a-z]+:\/\/)?[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(value)) return '/link-scanner';
  return '/message-scanner';
}

export default function Dashboard() {
  const { t } = useTranslation();
  const { historyEnabled } = useApp();
  const navigate = useNavigate();
  const [quick, setQuick] = useState('');
  const [demo, setDemo] = useState(false);
  const data = useAsync(() => Promise.all([api.reports({ demo, limit: 3 }), api.stats(demo)]), [demo]);
  const scans = historyEnabled ? getHistory().slice(0, 4) : [];
  const tips = t('tips', { returnObjects: true }) as string[];
  const tip = tips[new Date().getDate() % tips.length];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = quick.trim();
    if (value.length >= 3) navigate(routeFor(value), { state: { value } });
  };

  const reports = data.data?.[0].items ?? [];
  const stats = data.data?.[1];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold sm:text-3xl">{t('dashboard.welcome')}</h1>

      <Card>
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input label={t('dashboard.quick')} hint={t('dashboard.quickHint')} value={quick} maxLength={2000} onChange={(e) => setQuick(e.target.value)} autoComplete="off" />
          </div>
          <Button type="submit" disabled={quick.trim().length < 3} className="sm:mb-6">
            <Search className="size-4" aria-hidden />
            {t('dashboard.go')}
          </Button>
        </form>
      </Card>

      <ToolGrid />

      <p className="flex items-start gap-3 rounded-2xl border border-cyan/40 bg-cyan/10 p-4">
        <Lightbulb className="mt-0.5 size-5 shrink-0 text-cyan" aria-hidden />
        <span>
          <strong>{t('dashboard.tip')}: </strong>
          {tip}
        </span>
      </p>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {t('dashboard.recent')}
              {demo && <span className="ml-2 text-sm font-normal text-cyan">{t('common.demoData')}</span>}
            </h2>
            <ButtonLink to="/reports" variant="ghost">
              {t('common.viewAll')}
            </ButtonLink>
          </div>
          {data.loading ? (
            <SkeletonLoader lines={5} />
          ) : data.error ? (
            <ErrorState message={data.error} onRetry={data.retry} />
          ) : reports.length ? (
            <div className="space-y-3">
              {reports.map((r) => (
                <ReportCard key={r.id} report={r} />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState icon={Flag} title={t('reports.empty')} text={t('reports.emptyText')}>
                <Button variant="secondary" onClick={() => setDemo(true)}>
                  {t('reports.showDemo')}
                </Button>
              </EmptyState>
            </Card>
          )}
        </section>

        <Card className="min-w-0">
          {data.loading ? <SkeletonLoader lines={6} /> : stats && stats.total > 0 ? <CategoryChart stats={stats} /> : <EmptyState icon={Flag} title={t('dashboard.chart')} text={t('dashboard.noChart')} />}
        </Card>
      </div>

      {historyEnabled && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">{t('dashboard.scans')}</h2>
          {scans.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {scans.map((s) => (
                <li key={s.id}>
                  <Card className="p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{t(`history.types.${s.type}`)}</span>
                      <RiskBadge level={s.level} />
                    </div>
                    <p className="text-sm text-muted">{s.summary}</p>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <EmptyState icon={History} title={t('history.empty')} text={t('history.emptyText')} />
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
