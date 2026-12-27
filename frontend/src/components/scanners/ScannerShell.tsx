import { m } from 'framer-motion';
import { FlaskConical, Loader2, Lock, ScanSearch, UploadCloud, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { ChecksLeft } from '../plans/PlanParts';
import { EmptyState, ErrorState } from '../ui/feedback';
import { Button, Card, cx } from '../ui/primitives';

export function ScanLoader() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex flex-col items-center py-10">
      <div className="relative size-28 overflow-hidden rounded-2xl border border-electric/50 bg-surface">
        <ScanSearch className="absolute inset-0 m-auto size-12 text-link" aria-hidden />
        <span className="scanline absolute inset-x-2 h-0.5 bg-cyan shadow-[0_0_12px_2px_var(--cyan)]" />
      </div>
      <p className="mt-4 text-sm text-muted">{t('common.scanning')}</p>
    </div>
  );
}

/** Consent for sending redacted content to third parties. Hidden choice when no key is configured. */
export function AiConsent({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const { health } = useApp();
  const { t } = useTranslation();
  if (health && !health.ai_available) return <p className="text-xs text-muted">{t('common.aiOff')}</p>;
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-muted">
      <input type="checkbox" disabled={!health} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[var(--accent)]" />
      {t('common.aiConsent')}
    </label>
  );
}

export function FileUploader({ accept, label, hint, onFile }: { accept: string; label: string; hint?: string; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
      className={cx('flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-4 text-center focus-within:border-cyan', over ? 'border-cyan bg-cyan/10' : 'border-line hover:border-electric')}
    >
      <UploadCloud className="size-6 text-link" aria-hidden />
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
    </label>
  );
}

interface Props {
  icon: LucideIcon;
  tint: string;
  title: string;
  description: string;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  onSubmit: () => void;
  onExample?: () => void;
  submitLabel?: string;
  canSubmit?: boolean;
  form: ReactNode;
  result: ReactNode | null;
  /** Shown while loading, in place of the plain animation. */
  progress?: ReactNode;
}

/** Same layout for every scanner: header, input card, result card. */
export function ScannerShell({ icon: Icon, tint, title, description, loading, error, onRetry, onSubmit, onExample, submitLabel, canSubmit = true, form, result, progress }: Props) {
  const { t } = useTranslation();
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // On narrow screens the result sits below the fold.
    if ((result || (progress && loading)) && window.innerWidth < 1280) resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [Boolean(result), Boolean(progress && loading)]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <header className="mb-6 flex items-start gap-4">
        <span className={cx('flex size-12 shrink-0 items-center justify-center rounded-2xl', tint)}>
          <Icon className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="mt-1 max-w-2xl text-muted">{description}</p>
        </div>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              onSubmit();
            }}
          >
            {form}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={loading || !canSubmit} className="min-w-32">
                {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ScanSearch className="size-4" aria-hidden />}
                {submitLabel ?? t('common.scan')}
              </Button>
              {onExample && (
                <Button variant="secondary" onClick={onExample} disabled={loading}>
                  <FlaskConical className="size-4" aria-hidden />
                  {t('common.example')}
                </Button>
              )}
            </div>
            <ChecksLeft />
            <p className="flex items-center gap-2 text-xs text-muted">
              <Lock className="size-3.5 shrink-0" aria-hidden />
              {t('common.privacy')}
            </p>
          </form>
        </Card>
        <div ref={resultRef} className="min-w-0 scroll-mt-20">
          <Card>
            {loading ? (
              (progress ?? <ScanLoader />)
            ) : error ? (
              <ErrorState message={error} onRetry={onRetry} />
            ) : result ? (
              <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {result}
              </m.div>
            ) : (
              <EmptyState icon={Icon} title={t('risk.empty')} text={t('risk.emptyText')} />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
