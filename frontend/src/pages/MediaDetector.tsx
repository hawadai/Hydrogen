import { MapPin, ScanEye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeepResults } from '../components/scanners/DeepResults';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { useApp } from '../context/AppContext';
import { useScan } from '../hooks/useScan';
import { api, errorMessage } from '../services/api';
import type { DeepReport, DetectorHealth } from '../types/api';
import { EXAMPLES } from '../utils/examples';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_NAME = /\.(mp4|mov|webm|m4v)$/i;
const MAX_VIDEO_MB = 100; // the local detector's limit; a hosted one reports its own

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
  const [detector, setDetector] = useState<DetectorHealth | null | undefined>(undefined);
  const [deep, setDeep] = useState<{ loading: boolean; report?: DeepReport; error?: string }>({ loading: false });
  const run = useRef(0);
  const maxVideoMb = detector?.max_upload_mb ?? MAX_VIDEO_MB;
  const isVideo = Boolean(file && VIDEO_NAME.test(file.name));

  useEffect(() => {
    api.detectorHealth().then(setDetector).catch(() => setDetector(null));
  }, []);

  const deepScan = async (target: File) => {
    const mine = ++run.current;
    setDeep({ loading: true });
    try {
      const report = await api.deepScan(target);
      if (mine === run.current) setDeep({ loading: false, report });
    } catch (e) {
      if (mine === run.current) setDeep({ loading: false, error: errorMessage(e) });
    }
  };

  const analyse = () => {
    if (!file) return;
    // Metadata is read for images only; the detector handles both.
    if (!isVideo) void scan.run(() => api.scanMedia(file, setProgress));
    if (detector) void deepScan(file);
  };

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (next: File | null) => {
    scan.reset();
    run.current++;
    setDeep({ loading: false });
    setProgress(0);
    setProblem(null);
    const video = Boolean(next && detector && VIDEO_NAME.test(next.name));
    const limit = video ? maxVideoMb : maxMb;
    let issue: string | null = null;
    if (next && !video && !IMAGE_TYPES.includes(next.type)) issue = t(detector ? 'media.badTypeVideo' : 'media.badType');
    else if (next && next.size > limit * 1024 * 1024) issue = t(video ? 'media.videoTooBig' : 'media.tooBig', { mb: limit });
    setFile(issue ? null : next);
    setProblem(issue);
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
      description={t(detector ? 'media.descDeep' : 'media.desc')}
      loading={isVideo ? deep.loading : scan.loading}
      error={isVideo ? (deep.error ?? null) : scan.error}
      onRetry={isVideo ? analyse : scan.retry}
      onSubmit={analyse}
      canSubmit={Boolean(file) && !deep.loading}
      submitLabel={t(detector ? 'media.analyseFile' : 'media.analyse')}
      onExample={example}
      form={
        <>
          <FileUploader
            accept={detector ? `${IMAGE_TYPES.join()},.mp4,.mov,.webm,.m4v` : IMAGE_TYPES.join()}
            label={t(detector ? 'media.dropVideo' : 'media.drop')}
            hint={detector ? t('media.typesVideo', { mb: maxMb, video: maxVideoMb }) : t('media.types', { mb: maxMb })}
            onFile={choose}
          />
          {detector === undefined && <p role="status" className="text-sm text-muted">{t('media.deepStarting')}</p>}
          {detector === null && <p className="rounded-xl border border-line p-3 text-sm text-muted">{t('media.deepOff')}</p>}
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
          {preview && (
            <figure>
              {isVideo ? (
                <video src={preview} controls aria-label={t('media.preview')} className="max-h-72 w-full rounded-xl border border-line" />
              ) : (
                <img src={preview} alt={t('media.preview')} className="max-h-72 w-full rounded-xl border border-line object-contain" />
              )}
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
          <p className="text-xs text-muted">{t(detector ? 'media.privacyDeep' : 'media.privacy')}</p>
        </>
      }
      result={
        isVideo ? (
          deep.report && <DeepResults report={deep.report} />
        ) : (
          scan.result &&
          details && (
            <RiskAssessment result={scan.result} onAgain={() => choose(null)}>
              {deep.loading && <p role="status" className="text-sm text-muted">{t('media.deepRunning')}</p>}
              {deep.error && <p role="alert" className="text-sm text-high">{deep.error}</p>}
              {deep.report && <DeepResults report={deep.report} />}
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
        )
      }
    />
  );
}
