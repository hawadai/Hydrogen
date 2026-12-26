import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { Camera, CameraOff, QrCode, TriangleAlert, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { OnlineChecks, type OnlineResult } from '../components/scanners/OnlineChecks';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { AiConsent, FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { categoryFor } from '../utils/category';
import { EXAMPLES } from '../utils/examples';
import { askOnline } from '../utils/storage';

const FACTS = ['app', 'merchant', 'receiver', 'city', 'amount', 'domain', 'network', 'security', 'name', 'number', 'address', 'website', 'message', 'place'] as const;
type Details = Partial<Record<(typeof FACTS)[number] | 'kind' | 'content' | 'currency', string>> & { online?: OnlineResult };
const KINDS = ['payment', 'url', 'wifi', 'tel', 'sms', 'smsto', 'mailto', 'geo', 'contact', 'otpauth', 'login', 'app', 'text'] as const;

export default function QrScanner() {
  const { t } = useTranslation();
  const { toast, health } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const [content, setContent] = useState('');
  const [consent, setConsent] = useState(false);
  const agreed = useRef(consent); // the camera reads this later, after the box may have changed
  agreed.current = consent;
  const [online, setOnline] = useState(askOnline);
  const checking = useRef(online);
  checking.current = online;
  const [problem, setProblem] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [onServer, setOnServer] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);

  const stop = () => {
    controls.current?.stop();
    controls.current = null;
    setCamera(false);
  };

  const submit = (value = content) => {
    if (value.trim()) void scan.run(() => api.scanQr(value.trim(), agreed.current, checking.current));
  };

  const found = (value: string) => {
    setOnServer(false);
    setContent(value.slice(0, 4096));
    setProblem(null);
    scan.reset();
    submit(value.slice(0, 4096));
  };

  /** Read in the browser first, so the picture normally never leaves the device. */
  const decodeImage = async (source: string, file?: File) => {
    try {
      const result = await new BrowserQRCodeReader().decodeFromImageUrl(source);
      found(result.getText());
    } catch {
      setContent('');
      scan.reset();
      if (!file || file.size > (health?.max_upload_mb ?? 8) * 1024 * 1024) return setProblem(t('qr.notFound'));
      setProblem(null);
      setOnServer(true);
      void scan.run(() => api.scanQrImage(file, checking.current));
    }
  };

  const onFile = async (file: File) => {
    stop();
    setOnServer(false);
    const url = URL.createObjectURL(file);
    await decodeImage(url, file);
    URL.revokeObjectURL(url);
  };

  // The camera runs only while `camera` is true and is released on stop, success or leaving the page.
  useEffect(() => {
    if (!camera) return;
    let cancelled = false;
    let active: IScannerControls | null = null;
    new BrowserQRCodeReader()
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, (result, _error, c) => {
        if (!result || cancelled) return;
        cancelled = true;
        c.stop();
        setCamera(false);
        found(result.getText());
      })
      .then((c) => {
        active = c;
        if (cancelled) c.stop();
        else controls.current = c;
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        setCamera(false);
        setProblem(t(e?.name === 'NotAllowedError' ? 'qr.denied' : e?.name === 'NotFoundError' ? 'qr.noCamera' : 'qr.cameraFail'));
      });
    return () => {
      cancelled = true;
      active?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  const details = scan.result?.details as Details | undefined;
  const facts = FACTS.flatMap((key) => {
    const value = key === 'security' ? details?.security && t(details.security === 'open' ? 'qr.openWifi' : 'qr.protected', { kind: details.security }) : key === 'amount' ? details?.amount && `${details.currency ?? ''} ${details.amount}`.trim() : details?.[key];
    return value ? [[key, value] as const] : [];
  });
  const secret = details && ['wifi', 'otpauth', 'login'].includes(details.kind ?? ''); // holds a password or sign-in key
  const decoded = secret ? '' : content || details?.content || '';

  return (
    <ScannerShell
      icon={QrCode}
      tint="bg-pink-500/15 text-pink-500"
      title={t('qr.title')}
      description={t('qr.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={() => submit()}
      canSubmit={Boolean(content)}
      onExample={() => {
        stop();
        toast(t('common.fictional'));
        void decodeImage(EXAMPLES.qr);
      }}
      form={
        <>
          <FileUploader accept="image/*" label={t('qr.upload')} onFile={onFile} />
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setProblem(null);
              if (camera) stop();
              else if (!navigator.mediaDevices?.getUserMedia) setProblem(t('qr.noCamera'));
              else {
                scan.reset();
                setCamera(true);
              }
            }}
          >
            {camera ? <CameraOff className="size-4" aria-hidden /> : <Camera className="size-4" aria-hidden />}
            {t(camera ? 'qr.stop' : 'qr.camera')}
          </Button>
          {camera && (
            <figure>
              <video ref={video} muted playsInline className="aspect-square w-full rounded-xl bg-black object-cover" />
              <figcaption className="mt-1 text-center text-sm text-muted">{t('qr.point')}</figcaption>
            </figure>
          )}
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
          {onServer && <p role="status" className="text-sm text-muted">{t('qr.serverRead')}</p>}
          {decoded && <Textarea label={t('qr.decoded')} value={decoded} readOnly className="min-h-24 break-all font-mono text-sm" />}
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} className="mt-1 size-4 shrink-0" />
            <span>
              {t('link.online')}
              <span className="block text-xs text-muted">{t('qr.onlineNote')}</span>
            </span>
          </label>
          <AiConsent checked={consent} onChange={setConsent} />
        </>
      }
      result={
        scan.result && (
          <RiskAssessment
            result={scan.result}
            onAgain={() => {
              setContent('');
              scan.reset();
            }}
            onReport={() => navigate('/report-scam', { state: { type: details?.kind === 'url' ? 'url' : 'payment', category: categoryFor(scan.result!.indicators), identifier: details?.kind === 'url' ? decoded : '' } })}
          >
            {details?.kind && (
              <section className="space-y-3 rounded-xl border border-line bg-surface p-4 text-sm">
                <h3 className="font-semibold">{t(`qr.kinds.${KINDS.find((k) => k === details.kind) ?? 'text'}`)}</h3>
                {details.kind === 'payment' && (
                  <p className="flex items-start gap-2 font-medium text-moderate"><Wallet className="mt-0.5 size-5 shrink-0" aria-hidden />{t('qr.payWarn')}</p>
                )}
                {details.kind === 'login' && (
                  <p className="flex items-start gap-2 font-medium text-high"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t('qr.loginWarn')}</p>
                )}
                {facts.length > 0 && (
                  <dl className="space-y-1">
                    {facts.map(([key, value]) => (
                      <div key={key} className="flex gap-2">
                        <dt className="shrink-0 text-muted">{t(`qr.${key}`)}:</dt>
                        <dd className="min-w-0 break-words font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {details.online && <OnlineChecks result={details.online} />}
              </section>
            )}
          </RiskAssessment>
        )
      }
    />
  );
}
