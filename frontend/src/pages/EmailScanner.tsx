import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { AiConsent, FileUploader, ScannerShell } from '../components/scanners/ScannerShell';
import { Input, Textarea } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import { categoryFor } from '../utils/category';
import { EXAMPLES } from '../utils/examples';

const EMPTY = { sender: '', subject: '', body: '', attachments: '' };
const EML_BYTES = 2 * 1024 * 1024;

interface FileDetails {
  sender_domain: string | null;
  attachments?: number;
  reported_authentication?: Record<string, string>;
}

export default function EmailScanner() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [scanned, setScanned] = useState('');

  const change = (next: typeof EMPTY) => {
    setForm(next);
    setInvalid(false);
    scan.reset();
  };
  const field = (key: keyof typeof EMPTY) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => change({ ...form, [key]: e.target.value }),
  });

  const [problem, setProblem] = useState<string | null>(null);

  const onFile = (file: File) => {
    change(EMPTY);
    setScanned('');
    const issue = !file.name.toLowerCase().endsWith('.eml') ? t('email.fileType') : file.size > EML_BYTES ? t('email.fileTooBig') : null;
    setProblem(issue);
    if (!issue) void scan.run(() => api.scanEmailFile(file));
  };

  const details = scan.result?.details as unknown as FileDetails | undefined;
  const claims = Object.entries(details?.reported_authentication ?? {});

  const submit = () => {
    const ok = form.sender.trim().length >= 3 && form.body.trim().length >= 1;
    setInvalid(!ok);
    if (!ok) return;
    setScanned(`${form.subject.trim()}\n${form.body.trim()}`);
    const attachments = form.attachments.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 20);
    void scan.run(() => api.scanEmail({ sender: form.sender.trim(), subject: form.subject.trim(), body: form.body.trim(), attachments }, consent));
  };

  return (
    <ScannerShell
      icon={Mail}
      tint="bg-moderate/15 text-moderate"
      title={t('email.title')}
      description={t('email.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={submit}
      onExample={() => {
        change(EXAMPLES.email);
        toast(t('common.fictional'));
      }}
      form={
        <>
          <FileUploader accept=".eml,message/rfc822" label={t('email.file')} hint={t('email.fileHint')} onFile={onFile} />
          {problem && (
            <p role="alert" className="text-sm text-high">
              {problem}
            </p>
          )}
          <Input label={t('email.sender')} hint={t('email.senderHint')} maxLength={320} autoComplete="off" {...field('sender')} />
          <Input label={t('email.subject')} maxLength={300} {...field('subject')} />
          <Textarea label={t('email.body')} maxLength={20000} className="min-h-48" {...field('body')} />
          <Input label={t('email.attachments')} hint={t('email.attachmentsHint')} autoComplete="off" {...field('attachments')} />
          {invalid && (
            <p role="alert" className="text-sm text-high">
              {t('email.required')}
            </p>
          )}
          <AiConsent checked={consent} onChange={setConsent} />
        </>
      }
      result={
        scan.result && (
          <RiskAssessment
            result={scan.result}
            text={scanned}
            onAgain={() => change(EMPTY)}
            onReport={() => navigate('/report-scam', { state: { type: 'email', category: categoryFor(scan.result!.indicators), identifier: form.sender.replace(/^.*<|>.*$/g, '').trim() } })}
          >
            {(claims.length > 0 || Boolean(details?.attachments)) && (
              <div className="rounded-xl border border-line bg-surface p-3.5 text-sm">
                {Boolean(details?.attachments) && <p>{t('email.attachmentCount', { total: details!.attachments })}</p>}
                {claims.length > 0 && (
                  <p className="text-muted">
                    {t('email.claims')}: <span className="font-mono">{claims.map(([name, value]) => `${name}=${value}`).join(', ')}</span>
                  </p>
                )}
              </div>
            )}
          </RiskAssessment>
        )
      }
    />
  );
}
