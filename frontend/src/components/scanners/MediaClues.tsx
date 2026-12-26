import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { DeepReport } from '../../types/api';
import { cx } from '../ui/primitives';

/** What the scan actually found, as short sentences. */
export function cluesOf(t: TFunction, report: DeepReport, hasLocation: boolean): string[] {
  const { summary, metadata } = report;
  const tags = [...metadata.source_markers, ...metadata.keywords];
  return [
    summary.visible.labels.length > 0 && t('media.clueText', { value: summary.visible.labels.join(', ') }),
    tags.length > 0 && t('media.clueTags', { value: tags.join(', ') }),
    metadata.c2pa_hint && t('media.clueCredential'),
    summary.watermark_frames.length > 0 && t('media.clueMark'),
    hasLocation && t('media.gpsWarn'),
  ].filter((clue): clue is string => Boolean(clue));
}

/** The clues listed first. A list, never a real-or-fake verdict. */
export function MediaClues({ report, hasLocation }: { report: DeepReport; hasLocation: boolean }) {
  const { t } = useTranslation();
  const clues = cluesOf(t, report, hasLocation);

  return (
    <div role="status" className={cx('rounded-xl border p-3.5', clues.length ? 'border-moderate/50 bg-moderate/10' : 'border-line bg-surface')}>
      <h3 className="text-base font-bold">{clues.length ? t('media.cluesFound', { count: clues.length }) : t('media.cluesNone')}</h3>
      {clues.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
          {clues.map((clue) => (
            <li key={clue} className="break-words">
              {clue}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm text-muted">{t(clues.length ? 'media.cluesCaution' : 'media.cluesNoneCaution')}</p>
    </div>
  );
}
