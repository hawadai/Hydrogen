import { ClipboardPaste, Link as LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { AiConsent, ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Input } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { usePrefill } from '../hooks/usePrefill';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { EXAMPLES } from '../utils/examples';

export default function LinkScanner() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const [url, setUrl] = useState('');
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const submit = (value = url) => {
    const clean = value.trim();
    const ok = clean.length >= 3 && clean.length <= 2048 && !/\s/.test(clean) && /[.:]/.test(clean);
    setInvalid(!ok);
    if (ok) void scan.run(() => api.scanUrl(clean, consent));
  };

  usePrefill((value) => {
    setUrl(value);
    submit(value);
  });

  const change = (value: string) => {
    setUrl(value);
    setInvalid(false);
    scan.reset();
  };

  const paste = async () => {
    try {
      change((await navigator.clipboard.readText()).trim());
    } catch {
      toast(t('common.pasteFailed'));
    }
  };

  const domain = scan.result?.details.domain as string | undefined;
  const listed = scan.result?.details.phishing_list as 'listed' | 'not_listed' | 'unavailable' | undefined;
  const listDate = scan.result?.details.phishing_list_date as string | undefined;

  return (
    <ScannerShell
      icon={LinkIcon}
      tint="bg-electric/15 text-link"
      title={t('link.title')}
      description={t('link.desc')}
      loading={scan.loading}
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
            {domain && (
              <p className="rounded-xl border border-line bg-surface p-3 text-sm">
                {t('link.domain')}: <span className="break-all font-mono font-semibold">{domain}</span>
              </p>
            )}
            {listed && <p className="text-sm text-muted">{t(`link.list.${listed}`, { date: listDate })}</p>}
          </RiskAssessment>
        )
      }
    />
  );
}
