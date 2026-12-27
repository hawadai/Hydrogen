/** Small parts that show the visitor's plan next to the tools. */
import { Download, Gem, Lock, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { errorMessage } from '../../services/api';
import { cleanupApi, getKey } from '../../services/cleanup';
import { downloadText } from '../../utils/storage';
import { ConfirmationDialog, ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button, ButtonLink, Card, cx } from '../ui/primitives';

/** How many checks are left today. Its line is kept free until the answer comes, so the buttons do not move. */
export function ChecksLeft() {
  const { t } = useTranslation();
  const { plan, planFailed } = useApp();
  if (planFailed) return null;
  if (!plan || plan.left === null) return <p className="py-1 text-xs text-muted">{plan ? t('plans.unlimited') : '\u00a0'}</p>;
  return (
    <p className={cx('text-xs', plan.left ? 'text-muted' : 'text-high')} aria-live="polite">
      {t('plans.left', { count: plan.left })}{' '}
      <Link to="/plans" className="inline-block py-1 text-link underline underline-offset-4">{t('plans.see')}</Link>
    </p>
  );
}

export function LockedCard({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-raised/60 p-5">
      <p className="flex items-start gap-2 font-semibold">
        <Lock className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
        {title}
      </p>
      <p className="text-sm text-muted">{text}</p>
      {children}
      <ButtonLink to="/plans">
        <Gem className="size-4" aria-hidden />
        {t('plans.see')}
      </ButtonLink>
    </div>
  );
}

/** Privacy Cleanup for visitors without a paid plan. What was saved earlier can always be downloaded or deleted. */
export function PaidCleanup({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { plan, planFailed, refreshPlan, toast } = useApp();
  const [saved, setSaved] = useState(() => Boolean(getKey()));
  const [sure, setSure] = useState(false);
  if (!plan) return planFailed ? <ErrorState message={t('errors.network')} onRetry={refreshPlan} /> : <SkeletonLoader lines={8} />;
  if (plan.plan !== 'free') return children;

  const attempt = async (job: () => Promise<void>) => {
    try {
      await job();
    } catch (error) {
      toast(errorMessage(error));
    }
  };
  return (
    <div className="space-y-5">
      <h1 className="page-title">{t('cleanup.title')}</h1>
      <LockedCard title={t('plans.cleanup.title')} text={t('plans.cleanup.text')}>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {(t('plans.cleanup.list', { returnObjects: true }) as string[]).map((line) => <li key={line}>{line}</li>)}
        </ul>
      </LockedCard>
      {saved && (
        <Card className="space-y-3">
          <h2 className="font-semibold">{t('plans.cleanup.saved')}</h2>
          <p className="text-sm text-muted">{t('plans.cleanup.savedText')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void attempt(async () => downloadText('cybersaathi-privacy-cleanup.json', JSON.stringify(await cleanupApi.export(), null, 2)))}>
              <Download className="size-4" aria-hidden />
              {t('plans.cleanup.download')}
            </Button>
            <Button variant="danger" onClick={() => setSure(true)}>
              <Trash2 className="size-4" aria-hidden />
              {t('common.delete')}
            </Button>
          </div>
        </Card>
      )}
      <ConfirmationDialog
        open={sure}
        title={t('plans.cleanup.deleteTitle')}
        message={t('plans.cleanup.deleteText')}
        onCancel={() => setSure(false)}
        onConfirm={() => {
          setSure(false);
          void attempt(async () => {
            await cleanupApi.erase();
            setSaved(false);
            toast(t('plans.cleanup.deleted'));
          });
        }}
      />
    </div>
  );
}
