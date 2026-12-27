import { ScanText, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { OnlineChecks, type OnlineResult } from '../components/scanners/OnlineChecks';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { SecondOpinion } from '../components/scanners/SecondOpinion';
import { FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useOcr } from '../hooks/useOcr';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { compareWithScamDb, type ScamDbAnswer } from '../services/scamdb';
import type { Indicator } from '../types/api';
import { categoryFor } from '../utils/category';
import { EXAMPLES } from '../utils/examples';
import { sampleShot } from '../utils/sampleShot';
import { askOnline } from '../utils/storage';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024;

const RECEIPT = 'DemoPay\nPayment successful\nAmount: Rs 5,000\nTransaction ID: DEMO8823KT\nSent to: Sample Shop';
const SAMPLES = [
  { label: 'EN', title: 'Messages', text: EXAMPLES.messages[0] },
  { label: 'ने', title: 'Messages', text: EXAMPLES.messages[2] },
  { label: 'Job', title: 'Messages', text: EXAMPLES.messages[3] },
  { label: '₨', title: 'DemoPay receipt', text: RECEIPT },
];

interface Details {
  links: { url: string; host: string; warnings: string[]; online?: OnlineResult }[];
  image: { findings: Indicator[]; width: number; height: number; format: string } | null;
  payment: boolean;
  shareable: string;
}

export default function ScreenshotChecker() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const ocr = useOcr();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [scanned, setScanned] = useState('');
  const [online, setOnline] = useState(askOnline);
  const [compare, setCompare] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [catalogue, setCatalogue] = useState<ScamDbAnswer | 'loading' | null>(null);
  const [example, setExample] = useState(0);
  const comparing = useRef(0); // an answer for an earlier picture is ignored

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const reset = () => {
    comparing.current++;
    setProblem(null);
    setCatalogue(null);
    scan.reset();
  };

  const addImage = async (next: File) => {
    if (ocr.progress !== null) return;
    reset();
    if (!TYPES.includes(next.type) || next.size > MAX_BYTES) return setProblem(t('shot.type'));
    setFile(next);
    setText('');
    try {
      const words = await ocr.read(next);
      setText(words);
      if (!words) setProblem(t('shot.noText'));
    } catch {
      setProblem(t('shot.noText'));
    }
  };

  const trySample = async (index: number) => {
    const sample = SAMPLES[index];
    setExample((index + 1) % SAMPLES.length);
    toast(t('common.fictional'));
    await addImage(await sampleShot(sample.title, sample.text));
  };

  const submit = () => {
    const words = text.trim().normalize('NFC');
    if (!file && words.length < 3) return setProblem(t('shot.empty'));
    setProblem(null);
    setScanned(words);
    setCatalogue(null);
    const mine = ++comparing.current;
    void scan.run(async () => {
      const result = await api.scanScreenshot(file, words, online);
      const shareable = (result.details as unknown as Details).shareable;
      if (compare && shareable && mine === comparing.current) {
        setCatalogue('loading');
        void compareWithScamDb(shareable).then((answer) => mine === comparing.current && setCatalogue(answer));
      }
      return result;
    });
  };

  const details = scan.result?.details as unknown as Details | undefined;

  const check = (label: string, note: string, checked: boolean, onChange: (on: boolean) => void) => (
    <label className="flex min-h-11 items-start gap-3 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0" />
      <span>
        {label}
        <span className="block text-xs text-muted">{note}</span>
      </span>
    </label>
  );

  return (
    <ScannerShell
      icon={ScanText}
      tint="bg-electric/15 text-link"
      title={t('shot.title')}
      description={t('shot.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={submit}
      canSubmit={ocr.progress === null && Boolean(file || text.trim())}
      onExample={() => void trySample(example)}
      form={
        <>
          {ocr.progress === null ? (
            <FileUploader accept={TYPES.join(',')} label={t('shot.upload')} hint={t('shot.uploadNote')} onFile={(next) => void addImage(next)} />
          ) : (
            <div role="status" className="rounded-xl border border-line p-4">
              <p className="mb-2 text-sm">
                {t('shot.reading')} {ocr.progress}%
              </p>
              <progress className="h-2 w-full accent-[var(--accent)]" max={100} value={ocr.progress} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{t('common.example')}:</span>
            {SAMPLES.map((sample, i) => (
              <Button key={sample.label} variant="secondary" className="size-11 p-0!" aria-label={`${t('common.example')} ${i + 1}`} disabled={ocr.progress !== null} onClick={() => void trySample(i)}>
                {sample.label}
              </Button>
            ))}
          </div>
          {preview && <img src={preview} alt={t('shot.preview')} className="max-h-56 w-full rounded-xl border border-line bg-surface object-contain" />}
          <Textarea label={t('shot.text')} value={text} maxLength={5000} placeholder={t('shot.placeholder')} className="min-h-32" onChange={(e) => { setText(e.target.value); reset(); }} />
          {check(t('link.online'), t('shot.onlineNote'), online, setOnline)}
          {check(t('shot.compare'), t('shot.compareNote'), compare, setCompare)}
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
        </>
      }
      result={
        scan.result &&
        details && (
          <RiskAssessment
            result={scan.result}
            text={scanned}
            onAgain={() => {
              setFile(null);
              setText('');
              reset();
            }}
            onReport={() => navigate('/report-scam', { state: { type: details.links.length ? 'url' : 'other', category: categoryFor(scan.result!.indicators), identifier: details.links[0]?.url ?? '', message: details.shareable } })}
          >
            {details.payment && (
              <div className="flex gap-3 rounded-xl border border-moderate/50 bg-moderate/10 p-4 text-sm">
                <TriangleAlert className="size-5 shrink-0 text-moderate" aria-hidden />
                <p>{t('shot.payment')}</p>
              </div>
            )}

            {details.image && (
              <div className="rounded-xl border border-line bg-surface p-4 text-sm">
                <h3 className="font-semibold">{t('shot.picture')}</h3>
                {details.image.findings.length ? (
                  <ul className="mt-2 space-y-2">
                    {details.image.findings.map((item) => (
                      <li key={item.code}>
                        <span className="font-semibold">{item.title}.</span> {item.description}
                        {item.evidence && <span className="block break-all font-mono text-xs text-muted">{item.evidence}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1">{t('shot.noTraces')}</p>
                )}
                <p className="mt-2 text-muted">{t('shot.cannotProve')}</p>
              </div>
            )}

            {details.links.map((link) => (
              <div key={link.url} className="space-y-2 rounded-xl border border-line p-4">
                <p className="text-sm">
                  {t('shot.linkFound')}: <span className="break-all font-mono font-semibold">{link.host}</span>
                </p>
                {link.warnings.length > 0 && <p className="text-sm text-high">{link.warnings.join(', ')}</p>}
                {link.online && <OnlineChecks result={link.online} />}
              </div>
            ))}

            <SecondOpinion key={scanned} text={scanned} file={file} level={scan.result.risk_level} />

            {catalogue && (
              <div className="rounded-xl border border-electric/40 p-4 text-sm" aria-live="polite">
                <h3 className="font-semibold">{t('shot.catalogue')}</h3>
                {catalogue === 'loading' ? (
                  <p className="mt-1 text-muted">{t('common.scanning')}</p>
                ) : (
                  <>
                    <p className={catalogue.state === 'scam' ? 'mt-1 font-semibold text-high' : catalogue.state === 'suspicious' ? 'mt-1 font-semibold text-moderate' : 'mt-1'}>
                      {t(`shot.states.${catalogue.state}`)}
                    </p>
                    {catalogue.signs.length > 0 && <p className="text-muted">{catalogue.signs.join(', ')}</p>}
                    {catalogue.matches.length > 0 && <p className="mt-2">{t('shot.similar')}</p>}
                    {catalogue.matches.length > 0 && (
                      <ul className="list-disc pl-5">
                        {catalogue.matches.map((match) => (
                          <li key={match.page}>
                            <a href={match.page} target="_blank" rel="noopener noreferrer" className="text-link underline">
                              {match.name}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                <p className="mt-2 text-xs text-muted">{t('shot.credit')}</p>
              </div>
            )}
          </RiskAssessment>
        )
      }
    />
  );
}
