import { ClipboardPaste, Link as LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { OnlineChecks, type OnlineResult } from '../components/scanners/OnlineChecks';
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
  const [online, setOnline] = useState(true);
  const [invalid, setInvalid] = useState(false);

  const submit = (value = url) => {
    const clean = value.trim();
    const ok = clean.length >= 3 && clean.length <= 2048 && !/\s/.test(clean) && /[.:]/.test(clean);
    setInvalid(!ok);
    if (ok) void scan.run(() => api.scanUrl(clean, consent, online));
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
  const lists = (scan.result?.details.phishing_lists ?? []) as { source: string; state: 'listed' | 'not_listed' | 'unavailable'; date: string; stale: boolean }[];

  const asked = scan.result?.details.online as OnlineResult | undefined;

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
            {domain && (
              <p className="rounded-xl border border-line bg-surface p-3 text-sm">
                {t('link.domain')}: <span className="break-all font-mono font-semibold">{domain}</span>
              </p>
            )}
            {asked && <OnlineChecks result={asked} />}
            {lists.length > 0 && (
              <ul className="space-y-1 text-sm text-muted">
                {lists.map((entry) => (
                  <li key={entry.source}>
                    {t(`link.list.${entry.state}`, { source: entry.source, date: entry.date })}
                    {entry.stale && ` ${t('link.list.stale')}`}
                  </li>
                ))}
                {lists.some((entry) => entry.state === 'not_listed') && <li>{t('link.list.note')}</li>}
              </ul>
            )}
          </RiskAssessment>
        )
      }
    />
  );
}
