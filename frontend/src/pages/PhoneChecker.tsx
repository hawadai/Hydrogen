import { Flag, Phone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RiskAssessment } from '../components/scanners/RiskAssessment';
import { ScannerShell } from '../components/scanners/ScannerShell';
import { Button, Input, Select } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { usePrefill } from '../hooks/usePrefill';
import { useScan } from '../hooks/useScan';
import { api } from '../services/api';
import type { Category } from '../types/api';
import { EXAMPLES } from '../utils/examples';

const CODES = [
  ['+977', 'नेपाल'], ['+91', 'India'], ['+971', 'UAE'], ['+974', 'Qatar'], ['+966', 'Saudi'], ['+60', 'Malaysia'],
  ['+81', 'Japan'], ['+82', 'Korea'], ['+61', 'Australia'], ['+44', 'UK'], ['+1', 'US / Canada'],
];

interface Details {
  e164: string;
  total_reports: number;
  latest_report: string | null;
  categories: { key: Category; count: number }[];
  number_type: string;
  region: string | null;
  original_carrier: string | null;
  ftc: { state: 'ready' | 'stale' | 'unavailable'; match: boolean | null; file_dates: string[] | null } | null;
}

const NUMBER_TYPES = ['MOBILE', 'FIXED_LINE', 'FIXED_LINE_OR_MOBILE', 'PREMIUM_RATE', 'TOLL_FREE', 'VOIP'] as const;

export default function PhoneChecker() {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const navigate = useNavigate();
  const scan = useScan();
  const [code, setCode] = useState('+977');
  const [number, setNumber] = useState('');
  const [example, setExample] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const change = (value: string, isExample = false) => {
    setNumber(value);
    setExample(isExample);
    setInvalid(false);
    scan.reset();
  };

  const submit = (value = number) => {
    const digits = value.replace(/[\s()-]/g, '');
    const ok = /^\+?[\d०-९]{6,15}$/.test(digits);
    setInvalid(!ok);
    // Demo fixtures are only consulted when the example button filled the field.
    if (ok) void scan.run(() => api.scanPhone(value.trim(), code, example));
  };

  usePrefill((value) => {
    setNumber(value);
    submit(value);
  });

  const details = scan.result?.details as unknown as Details | undefined;
  const numberType = NUMBER_TYPES.find((name) => name === details?.number_type) ?? 'OTHER';
  const country = details?.region && /^[A-Z]{2}$/.test(details.region) ? new Intl.DisplayNames([i18n.language], { type: 'region' }).of(details.region) : null;
  const ftc = details?.ftc;
  const report = () => navigate('/report-scam', { state: { type: 'phone', category: details?.categories[0]?.key ?? 'other', identifier: details?.e164 ?? number } });

  return (
    <ScannerShell
      icon={Phone}
      tint="bg-low/15 text-low"
      title={t('phone.title')}
      description={t('phone.desc')}
      loading={scan.loading}
      error={scan.error}
      onRetry={scan.retry}
      onSubmit={() => submit()}
      onExample={() => {
        setCode('+977');
        change(EXAMPLES.phone, true);
        toast(t('common.fictional'));
      }}
      form={
        <>
          <div className="grid grid-cols-[9.5rem_1fr] gap-3">
            <Select label={t('phone.code')} value={code} onChange={(e) => setCode(e.target.value)} options={CODES.map(([value, name]) => ({ value, label: `${value} ${name}` }))} />
            <Input label={t('phone.label')} value={number} onChange={(e) => change(e.target.value)} type="tel" inputMode="tel" maxLength={20} autoComplete="off" className="font-mono" aria-invalid={invalid} />
          </div>
          {invalid && (
            <p role="alert" className="text-sm text-high">
              {t('phone.invalid')}
            </p>
          )}
        </>
      }
      result={
        scan.result &&
        details && (
          <RiskAssessment result={scan.result} onAgain={() => change('')} onReport={report}>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface p-3.5 text-sm">
              <div className="col-span-2">
                <dt className="text-muted">{t('phone.formatted')}</dt>
                <dd className="font-mono font-semibold">{details.e164}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('phone.type')}</dt>
                <dd className="font-semibold">{t(`phone.types.${numberType}`)}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('phone.country')}</dt>
                <dd className="font-semibold">{country ?? t('phone.unknown')}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted">{t('phone.carrier')}</dt>
                <dd className="font-semibold">{details.original_carrier ?? t('phone.unknown')}</dd>
              </div>
              {ftc && (
                <div className="col-span-2">
                  <dt className="text-muted">{t('phone.ftc')}</dt>
                  <dd className={ftc.match ? 'font-semibold text-moderate' : 'font-semibold'}>
                    {t(ftc.state === 'unavailable' ? 'phone.ftcUnavailable' : ftc.match ? 'phone.ftcMatch' : 'phone.ftcNone')}
                    {ftc.file_dates?.length ? ` (${[...ftc.file_dates].sort()[0]} – ${[...ftc.file_dates].sort().at(-1)})` : ''}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-muted">{t('phone.total')}</dt>
                <dd className="text-xl font-bold">{details.total_reports}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('phone.latest')}</dt>
                <dd className="font-semibold">{details.latest_report ?? t('phone.none')}</dd>
              </div>
              {details.categories.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-muted">{t('phone.categories')}</dt>
                  <dd>{details.categories.map((c) => `${t(`categories.${c.key}`)} (${c.count})`).join(', ')}</dd>
                </div>
              )}
            </dl>
            <Button variant="danger" onClick={report}>
              <Flag className="size-4" aria-hidden />
              {t('phone.reportNumber')}
            </Button>
          </RiskAssessment>
        )
      }
    />
  );
}
