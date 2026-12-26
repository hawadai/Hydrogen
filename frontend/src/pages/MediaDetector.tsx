import { MapPin, ScanEye } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { useApp } from '../context/AppContext';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { EXAMPLES } from '../utils/examples';

interface Details {
  format: string;
  width: number;
  height: number;
  camera: string | null;
  software: string | null;
  captured_at: string | null;
  has_gps_location: boolean;
  content_credentials: 'present_unverified' | 'not_found';
}

export default function MediaDetector() {
  const { t } = useTranslation();
  const { toast, health } = useApp();
  const maxMb = health?.max_upload_mb ?? 8;
  const scan = useScan();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (next: File | null) => {
    scan.reset();
    setProgress(0);
    setProblem(null);
    if (next && !['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) return setProblem(t('media.badType'));
    if (next && next.size > maxMb * 1024 * 1024) return setProblem(t('media.tooBig', { mb: maxMb }));
    setFile(next);
  };

  const example = async () => {
    try {
      const blob = await (await fetch(EXAMPLES.media)).blob();
      choose(new File([blob], 'simulated-ai-sample.png', { type: 'image/png' }));
      toast(t('common.fictional'));
    } catch {
      setProblem(t('errors.network'));
    }
  };

  const details = scan.result?.details as unknown as Details | undefined;
  const rows: [string, string | null | undefined][] = details
    ? [
        [t('media.format'), details.format],
        [t('media.size'), `${details.width} × ${details.height}`],
        [t('media.camera'), details.camera ?? t('media.no')],
        [t('media.software'), details.software ?? t('media.no')],
        [t('media.captured'), details.captured_at ?? t('media.no')],
        [t('media.gps'), details.has_gps_location ? t('media.yes') : t('media.no')],
        [t('media.credentials'), details.content_credentials === 'not_found' ? t('media.no') : t('media.unverified')],
      ]
    : [];

  return (
    <ScannerShell
      icon={ScanEye}
      tint="bg-violet-500/15 text-violet-500"
      title={t('media.title')}
      description={t('media.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={() => file && void scan.run(() => api.scanMedia(file, setProgress))}
      canSubmit={Boolean(file)}
      submitLabel={t('media.analyse')}
      onExample={example}
      form={
        <>
          <FileUploader accept="image/jpeg,image/png,image/webp" label={t('media.drop')} hint={t('media.types', { mb: maxMb })} onFile={choose} />
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
          {preview && (
            <figure>
              <img src={preview} alt={t('media.preview')} className="max-h-72 w-full rounded-xl border border-line object-contain" />
              <figcaption className="mt-1 break-all text-xs text-muted">{file?.name}</figcaption>
            </figure>
          )}
          {scan.loading && (
            <div>
              <p className="text-sm text-muted">
                {t('media.uploading')} {progress}%
              </p>
              <progress className="h-2 w-full accent-[#22d3ee]" max={100} value={progress} />
            </div>
          )}
          <p className="text-xs text-muted">{t('media.privacy')}</p>
        </>
      }
      result={
        scan.result &&
        details && (
          <RiskAssessment result={scan.result} onAgain={() => choose(null)}>
            {details.has_gps_location && (
              <p className="flex items-start gap-2 rounded-xl bg-moderate/10 p-3 text-sm text-moderate">
                <MapPin className="size-4.5 shrink-0" aria-hidden />
                {t('media.gpsWarn')}
              </p>
            )}
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <h3 className="mb-2 font-semibold">{t('media.details')}</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted">{label}</dt>
                    <dd className="min-w-0 break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </RiskAssessment>
        )
      }
    />
  );
}
