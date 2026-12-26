import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ReportForm, type ReportPrefill } from '../components/reports/ReportForm';
import { Card } from '../components/ui/primitives';

export default function ReportScam() {
  const { t } = useTranslation();
  const { state, key } = useLocation();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold sm:text-3xl">{t('report.title')}</h1>
      <p className="mb-5 mt-1 text-muted">{t('report.desc')}</p>
      <Card>
        <ReportForm key={key} prefill={(state as ReportPrefill | null) ?? undefined} />
      </Card>
    </div>
  );
}
