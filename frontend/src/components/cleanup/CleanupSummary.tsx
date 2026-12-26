import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanupApi, getKey, type Analysis, type Findings, type Workspace } from '../../services/cleanup';
import { ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button, ButtonLink } from '../ui/primitives';
import { Chips, Reasons, SeverityBadge } from './shared';

/** Shown under a finished breach check. Asking for the analysis stores nothing. */
export function CleanupSummary({ findings, maskedEmail }: { findings: Findings; maskedEmail: string }) {
  const { t } = useTranslation();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sent = JSON.stringify(findings);

  useEffect(() => {
    let current = true;
    setFailed(false);
    cleanupApi.analyse(JSON.parse(sent) as Findings).then((a) => current && setAnalysis(a), () => current && setFailed(true));
    if (getKey()) cleanupApi.workspace().then((w) => current && setWorkspace(w), () => {});
    return () => {
      current = false;
    };
  }, [sent, attempt]);

  return (
    <section aria-labelledby="cleanup-summary" className="space-y-3 rounded-2xl border border-cyan/40 bg-cyan/5 backdrop-blur-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="cleanup-summary" className="flex items-center gap-2 text-lg font-bold">
          <Sparkles className="size-5 text-cyan" aria-hidden />
          {t('cleanup.title')}
        </h3>
        {analysis && <SeverityBadge level={analysis.severity} />}
      </div>
      {failed ? (
        <ErrorState message={t('cleanup.failed')} onRetry={() => setAttempt(attempt + 1)} />
      ) : !analysis ? (
        <SkeletonLoader lines={4} />
      ) : (
        <>
          <p className="text-sm font-semibold">{analysis.breach_count ? t('cleanup.detected', { total: analysis.breach_count }) : t('cleanup.preventive')}</p>
          {analysis.categories.length > 0 && <Chips categories={analysis.categories} />}
          <Reasons reasons={analysis.reasons} />
          <div>
            <p className="text-sm font-semibold">{t('cleanup.recommended')}</p>
            <ul className="list-disc pl-5 text-sm">
              {analysis.actions.slice(0, 4).map((a) => (
                <li key={a.key}>{t(`cleanup.actions.${a.key}.title`)}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-sm">{t('cleanup.progressNow', { percent: workspace?.progress.percent ?? 0 })}</p>
            <progress className="h-2 w-full accent-[var(--accent)]" max={100} value={workspace?.progress.percent ?? 0} aria-label={t('cleanup.progress')} />
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink to="/privacy-cleanup/start" state={{ findings, maskedEmail }}>
              {t('cleanup.start')}
            </ButtonLink>
            <ButtonLink to="/privacy-cleanup" variant="secondary">
              {t('cleanup.viewDashboard')}
            </ButtonLink>
          </div>
        </>
      )}
      {!analysis && !failed && (
        <Button variant="secondary" disabled>
          {t('cleanup.start')}
        </Button>
      )}
    </section>
  );
}
