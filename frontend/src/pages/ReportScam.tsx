import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ReportForm, type ReportPrefill } from '../components/reports/ReportForm';
import { Card } from '../components/ui/primitives';

export default function ReportScam() {
  const { t } = useTranslation();
  const { state, key } = useLocation();
  return (
    <div className="mx-auto max-w-2xl">
      <div className="text-center">
        <h1 className="page-title">{t('report.title')}</h1>
        <p className="mb-6 mt-2 text-muted">{t('report.desc')}</p>
      </div>
      <Card className="rounded-3xl sm:p-8">
        <ReportForm key={key} prefill={(state as ReportPrefill | null) ?? undefined} />
      </Card>
    </div>
  );
}
