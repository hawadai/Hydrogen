import { BadgeCheck, CircleHelp, FlaskConical, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Report } from '../../types/api';
import { Card } from '../ui/primitives';

export function ReportCard({ report }: { report: Report }) {
  const { t, i18n } = useTranslation();
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-raised px-2.5 py-1 font-semibold">{t(`categories.${report.scam_category}`)}</span>
        {report.verification_status === 'verified' ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-low/40 px-2.5 py-1 text-low">
            <BadgeCheck className="size-3.5" aria-hidden />
            {t('reports.verified')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-moderate/40 px-2.5 py-1 text-moderate">
            <CircleHelp className="size-3.5" aria-hidden />
            {t('reports.unverified')}
          </span>
        )}
        {report.is_demo && (
          <span className="inline-flex items-center gap-1 rounded-full border border-cyan/40 px-2.5 py-1 text-cyan">
            <FlaskConical className="size-3.5" aria-hidden />
            {t('common.demoData')}
          </span>
        )}
      </div>
      <p className="mt-3 break-words text-sm">{report.description}</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {report.masked_identifier && <span className="break-all font-mono">{report.masked_identifier}</span>}
        {report.province && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden />
            {t(`provinces.${report.province}`)}
          </span>
        )}
        <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleDateString(i18n.language === 'ne' ? 'ne-NP' : 'en-GB', { dateStyle: 'medium' })}</time>
      </div>
    </Card>
  );
}
