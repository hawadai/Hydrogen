import { CircleCheckBig, Send } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { api, errorMessage } from '../../services/api';
import { CATEGORIES, PROVINCES, REPORT_TYPES, type Category, type Province, type ReportType } from '../../types/api';
import { Button, ButtonLink, Input, Select, Textarea } from '../ui/primitives';

export interface ReportPrefill {
  type?: ReportType;
  category?: Category;
  identifier?: string;
}

export function ReportForm({ prefill, onSubmitted }: { prefill?: ReportPrefill; onSubmitted?: () => void }) {
  const { t } = useTranslation();
  const { health } = useApp();
  const [type, setType] = useState<ReportType>(prefill?.type ?? 'phone');
  const [category, setCategory] = useState<Category>(prefill?.category ?? 'other');
  const [identifier, setIdentifier] = useState(prefill?.identifier ?? '');
  const [description, setDescription] = useState('');
  const [province, setProvince] = useState<Province | ''>('');
  const [website, setWebsite] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    if (description.trim().length < 20) return setError(t('report.short'));
    busy.current = true;
    setState('sending');
    setError(null);
    try {
      await api.submitReport({ scam_type: type, scam_category: category, identifier: identifier.trim() || null, description, province: province || null, website });
      setState('done');
      onSubmitted?.();
    } catch (err) {
      setError(errorMessage(err));
      setState('idle');
    } finally {
      busy.current = false;
    }
  };

  if (state === 'done') {
    return (
      <div role="status" className="flex flex-col items-center py-6 text-center">
        <CircleCheckBig className="mb-3 size-12 text-low" aria-hidden />
        <p className="text-lg font-semibold">{t('report.done')}</p>
        <p className="mt-1 text-sm text-muted">{t('report.doneText')}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setDescription('');
              setIdentifier('');
              setState('idle');
            }}
          >
            {t('report.another')}
          </Button>
          {!onSubmitted && <ButtonLink to="/reports">{t('report.viewReports')}</ButtonLink>}
        </div>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {health?.temporary_storage && <p className="rounded-xl border border-line p-3 text-sm text-muted">{t('report.temporary')}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t('report.type')} value={type} onChange={(e) => setType(e.target.value as ReportType)} options={REPORT_TYPES.map((v) => ({ value: v, label: t(`report.types.${v}`) }))} />
        <Select label={t('report.category')} value={category} onChange={(e) => setCategory(e.target.value as Category)} options={CATEGORIES.map((v) => ({ value: v, label: t(`categories.${v}`) }))} />
      </div>
      <Input label={t('report.identifier')} value={identifier} maxLength={320} autoComplete="off" onChange={(e) => setIdentifier(e.target.value)} />
      <Textarea label={t('report.description')} hint={t('report.descHint')} value={description} maxLength={1500} onChange={(e) => setDescription(e.target.value)} />
      <Select label={t('report.province')} value={province} onChange={(e) => setProvince(e.target.value as Province | '')} options={[{ value: '', label: t('report.select') }, ...PROVINCES.map((v) => ({ value: v, label: t(`provinces.${v}`) }))]} />
      {/* Honeypot for bots */}
      <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] size-px" />
      {error && (
        <p role="alert" className="text-sm text-high">
          {error}
        </p>
      )}
      <Button type="submit" disabled={state === 'sending'} className="w-full sm:w-auto">
        <Send className="size-4" aria-hidden />
        {t('report.submit')}
      </Button>
    </form>
  );
}
