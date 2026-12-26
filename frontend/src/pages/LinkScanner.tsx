import { ClipboardPaste, Link as LinkIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LinkSteps } from '../components/scanners/LinkSteps';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { AiConsent, ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Input } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { usePrefill } from '../hooks/usePrefill';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import type { LinkStep } from '../types/api';
import { EXAMPLES } from '../utils/examples';
import { askOnline } from '../utils/storage';

export default function LinkScanner() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const [url, setUrl] = useState('');
  const [consent, setConsent] = useState(false);
  const [online, setOnline] = useState(askOnline);
  const [invalid, setInvalid] = useState(false);
  const [steps, setSteps] = useState<LinkStep[]>([]);
  const [asked, setAsked] = useState(true); // whether the scan on screen used the online services
  const run = useRef(0);

  const submit = (value = url) => {
    const clean = value.trim();
    const ok = clean.length >= 3 && clean.length <= 2048 && !/\s/.test(clean) && /[.:]/.test(clean);
    setInvalid(!ok);
    if (!ok || scan.loading) return;
    void scan.run(() => {
      const mine = ++run.current;
      setSteps([]);
      setAsked(online);
      return api.scanUrl(clean, consent, online, (now) => mine === run.current && setSteps(now));
    });
  };

  usePrefill((value) => {
    setUrl(value);
    submit(value);
  });

  const change = (value: string) => {
    setUrl(value);
    setInvalid(false);
    run.current++;
    scan.reset();
  };

  const paste = async () => {
    try {
      change((await navigator.clipboard.readText()).trim());
    } catch {
      toast(t('common.pasteFailed'));
    }
  };

  const progress = <LinkSteps steps={steps} result={scan.result} asked={asked} />;

  return (
    <ScannerShell
      icon={LinkIcon}
      tint="bg-electric/15 text-link"
      title={t('link.title')}
      description={t('link.desc')}
      loading={scan.loading}
      progress={progress}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={() => submit()}
      onExample={() => {
        change(EXAMPLES.url);
        toast(t('common.fictional'));
      }}
      form={
        <>
          <Input label={t('link.label')} value={url} onChange={(e) => change(e.target.value)} placeholder={t('link.placeholder')} inputMode="url" autoComplete="off" spellCheck={false} className="font-mono" aria-invalid={invalid} />
          {invalid && (
            <p role="alert" className="text-sm text-high">
              {t('link.invalid')}
            </p>
          )}
          <Button variant="secondary" onClick={paste}>
            <ClipboardPaste className="size-4" aria-hidden />
            {t('common.paste')}
          </Button>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} className="mt-1 size-4 shrink-0" />
            <span>
              {t('link.online')}
              <span className="block text-xs text-muted">{t('link.onlineNote')}</span>
            </span>
          </label>
          <AiConsent checked={consent} onChange={setConsent} />
        </>
      }
      result={
        scan.result && (
          <RiskAssessment
            result={scan.result}
            onAgain={() => change('')}
            onReport={() => navigate('/report-scam', { state: { type: 'url', category: 'other', identifier: url.trim() } })}
          >
            {progress}
          </RiskAssessment>
        )
      }
    />
  );
}
