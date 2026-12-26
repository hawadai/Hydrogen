import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { AiConsent, FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Select, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useOcr } from '../hooks/useOcr';
import { usePrefill } from '../hooks/usePrefill';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { categoryFor } from '../utils/category';
import { EXAMPLES } from '../utils/examples';

const PLATFORMS = ['sms', 'whatsapp', 'messenger', 'viber', 'telegram', 'social', 'other'] as const;

export default function MessageScanner() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const ocr = useOcr();
  const [text, setText] = useState('');
  const [platform, setPlatform] = useState<string>('sms');
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fromImage, setFromImage] = useState(false);
  const [scanned, setScanned] = useState('');
  const [example, setExample] = useState(0);

  const change = (value: string) => {
    setText(value);
    setProblem(null);
    scan.reset();
  };

  const submit = (value = text) => {
    const clean = value.trim();
    if (clean.length < 3) return setProblem(t('message.short'));
    setScanned(clean.normalize('NFC'));
    void scan.run(() => api.scanMessage(clean.normalize('NFC'), platform, consent));
  };

  usePrefill((value) => {
    setText(value);
    submit(value);
  });

  const readImage = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) return setProblem(t('message.ocrType'));
    setProblem(null);
    try {
      const extracted = await ocr.read(file);
      if (!extracted) return setProblem(t('message.ocrFail'));
      change(extracted);
      setFromImage(true);
    } catch {
      setProblem(t('message.ocrFail'));
    }
  };

  return (
    <ScannerShell
      icon={MessageSquare}
      tint="bg-cyan/15 text-cyan"
      title={t('message.title')}
      description={t('message.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={() => submit()}
      canSubmit={ocr.progress === null}
      form={
        <>
          <Textarea label={t('message.label')} value={text} maxLength={5000} onChange={(e) => change(e.target.value)} placeholder={t('message.placeholder')} className="min-h-44" />
          {fromImage && <p className="rounded-lg bg-moderate/15 px-3 py-2 text-sm text-moderate">{t('message.ocrReview')}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{t('common.example')}:</span>
            {EXAMPLES.messages.map((sample, i) => (
              <Button
                key={i}
                variant="secondary"
                aria-pressed={text === sample}
                aria-label={`${t('message.example')} ${i + 1}`}
                className="size-11 p-0!"
                onClick={() => {
                  change(sample);
                  setExample(i);
                  setFromImage(false);
                  toast(t('common.fictional'));
                }}
              >
                {['EN', 'रो', 'ने', '₨'][i]}
              </Button>
            ))}
          </div>
          <Select label={t('message.platform')} value={platform} onChange={(e) => setPlatform(e.target.value)} options={PLATFORMS.map((p) => ({ value: p, label: t(`message.platforms.${p}`) }))} />
          {ocr.progress === null ? (
            <FileUploader accept="image/png,image/jpeg,image/webp" label={t('message.screenshot')} hint={t('message.ocrNote')} onFile={readImage} />
          ) : (
            <div role="status" className="rounded-xl border border-line p-4">
              <p className="mb-2 text-sm">
                {t('message.ocrBusy')} {ocr.progress}%
              </p>
              <progress className="h-2 w-full accent-[var(--accent)]" max={100} value={ocr.progress} />
            </div>
          )}
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
          <AiConsent checked={consent} onChange={setConsent} />
        </>
      }
      onExample={() => {
        const next = text ? (example + 1) % EXAMPLES.messages.length : 0;
        setExample(next);
        change(EXAMPLES.messages[next]);
        toast(t('common.fictional'));
      }}
      result={
        scan.result && (
          <RiskAssessment
            result={scan.result}
            text={scanned}
            onAgain={() => {
              change('');
              setFromImage(false);
            }}
            onReport={() => navigate('/report-scam', { state: { type: 'other', category: categoryFor(scan.result!.indicators) } })}
          />
        )
      }
    />
  );
}
