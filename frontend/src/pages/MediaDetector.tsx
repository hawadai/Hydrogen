import { Flag, MapPin, ScanEye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { DeepResults } from '../components/scanners/DeepResults';
import { cluesOf, MediaClues } from '../components/scanners/MediaClues';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { SampleGallery } from '../components/scanners/SampleGallery';
import { FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { Button } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useScan } from '../hooks/useScan';
import { api, errorMessage } from '../services/api';
import type { DeepReport, DetectorHealth } from '../types/api';
import { isVideoName, samplePath, type Sample } from '../utils/samples';
import { addHistoryEntry } from '../utils/storage';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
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
  const { toast, health, historyEnabled } = useApp();
  const navigate = useNavigate();
  const maxMb = health?.max_upload_mb ?? 8;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [detector, setDetector] = useState<DetectorHealth | null | undefined>(undefined);
  const [deep, setDeep] = useState<{ loading: boolean; report?: DeepReport; error?: string }>({ loading: false });
  const run = useRef(0);
  const recorded = useRef(0);
  // With the detector running, history gets one entry holding its clues (written below).
  const scan = useScan({ record: !detector });
  const maxVideoMb = detector?.max_upload_mb ?? MAX_VIDEO_MB;
  const isVideo = Boolean(file && isVideoName(file.name));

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

  // One history entry per file, once both checks have answered. The file itself is never stored.
  useEffect(() => {
    if (!historyEnabled || !detector || recorded.current === run.current) return;
    if (!deep.report && !deep.error) return;
    if (!isVideo && !scan.result && !scan.error) return;
    const location = Boolean((scan.result?.details as unknown as Details | undefined)?.has_gps_location);
    const clues = deep.report ? cluesOf(t, deep.report, location) : [];
    if (!deep.report && !scan.result) return;
    recorded.current = run.current;
    addHistoryEntry({
      type: 'media',
      level: scan.result?.risk_level ?? 'unknown',
      score: null,
      summary: !deep.report ? scan.result!.summary : clues.length ? t('media.cluesFound', { count: clues.length }) : t('media.cluesNone'),
      signals: deep.report ? clues : scan.result!.indicators.map((i) => i.title),
    });
  }, [deep, scan.result, scan.error, historyEnabled, detector, isVideo, t]);

  const reportMedia = () => navigate('/report-scam', { state: { type: 'other', category: 'misinformation' } });

  const analyse = (target: File | null = file) => {
    if (!target) return;
    // Metadata is read for images only; the detector handles both.
    if (!isVideoName(target.name)) void scan.run(() => api.scanMedia(target, setProgress));
    if (detector) void deepScan(target);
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
    const video = Boolean(next && detector && isVideoName(next.name));
    const limit = video ? maxVideoMb : maxMb;
    let issue: string | null = null;
    if (next && !video && !IMAGE_TYPES.includes(next.type)) issue = t(detector ? 'media.badTypeVideo' : 'media.badType');
    else if (next && next.size > limit * 1024 * 1024) issue = t(video ? 'media.videoTooBig' : 'media.tooBig', { mb: limit });
    setFile(issue ? null : next);
    setProblem(issue);
    return issue ? null : next;
  };

  /** Loads a sample and analyses it in one click. */
  const pick = async (sample: Sample) => {
    try {
      const response = await fetch(samplePath(sample.file));
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const type = isVideoName(sample.file) ? 'video/mp4' : sample.file.endsWith('.png') ? 'image/png' : 'image/jpeg';
      analyse(choose(new File([blob], sample.file, { type })));
      toast(t('media.sampleLoaded'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
    <>
    <ScannerShell
      icon={ScanEye}
      tint="bg-violet-500/15 text-violet-500"
      title={t('media.title')}
      description={t(detector ? 'media.descDeep' : 'media.desc')}
      loading={isVideo ? deep.loading : scan.loading}
      error={isVideo ? (deep.error ?? null) : scan.error}
      onRetry={isVideo ? () => analyse() : scan.retry}
      onSubmit={() => analyse()}
      canSubmit={Boolean(file) && !deep.loading}
      submitLabel={t(detector ? 'media.analyseFile' : 'media.analyse')}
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
              <progress className="h-2 w-full accent-[var(--accent)]" max={100} value={progress} />
            </div>
          )}
          <p className="text-xs text-muted">{t(detector ? 'media.privacyDeep' : 'media.privacy')}</p>
        </>
      }
      result={
        isVideo ? (
          deep.report && (
            <div className="space-y-4">
              <MediaClues report={deep.report} hasLocation={false} />
              <DeepResults report={deep.report} />
              <Button variant="danger" onClick={reportMedia}>
                <Flag className="size-4" aria-hidden />
                {t('common.reportScam')}
              </Button>
            </div>
          )
        ) : (
          scan.result &&
          details && (
            <div className="space-y-4">
            {deep.loading && <p role="status" className="text-sm text-muted">{t('media.deepRunning')}</p>}
            {deep.error && <p role="alert" className="text-sm text-high">{deep.error}</p>}
            {deep.report && (
              <>
                <MediaClues report={deep.report} hasLocation={details.has_gps_location} />
                <DeepResults report={deep.report} />
                <h3 className="border-t border-line pt-4 font-semibold">{t('media.fileCheck')}</h3>
              </>
            )}
            <RiskAssessment result={scan.result} onAgain={() => choose(null)} onReport={reportMedia}>
            {details.has_gps_location && !deep.report && (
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
            </div>
          )
        )
      }
    />
    <SampleGallery videos={Boolean(detector)} disabled={scan.loading || deep.loading || detector === undefined} onPick={pick} />
    </>
  );
}
