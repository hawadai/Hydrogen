import { useTranslation } from 'react-i18next';
import type { DeepFrame, DeepReport } from '../../types/api';

/**
 * Shows the detector's five signals side by side. Deliberately no combined percentage and no
 * real/fake verdict: the scores are uncalibrated, and a missing score is never shown as zero.
 */
export function DeepResults({ report }: { report: DeepReport }) {
  const { t } = useTranslation();
  const { summary, model_ready: ready, frames } = report;

  const missing = (model: boolean) => t(model ? 'media.notScored' : 'media.notInstalled');
  const mark = summary.watermark_frames.length
    ? t('media.exact')
    : t(frames.every((f) => f.watermark.status === 'too_small') ? 'media.tooSmall' : 'media.noExact');
  const pixel = summary.pixel.median?.toFixed(3) ?? missing(ready.pixel);
  const face =
    summary.deepfake.peak?.toFixed(3) ??
    (ready.face && frames.every((f) => f.deepfake.status === 'no_face') ? t('media.noFace') : missing(ready.face));

  const { visible } = summary;
  const times = frames.filter((f) => f.visible.matches.length && f.seconds !== null).map((f) => `${f.seconds!.toFixed(1)} s`);
  const text = visible.labels.join(', ') || t(visible.frames_read ? 'media.noExact' : 'media.notScored');
  const textNote = [t('media.textNote', { read: visible.frames_read, count: report.frames_checked }), times.length ? t('media.textAt', { times: times.join(', ') }) : '']
    .filter(Boolean)
    .join(' · ');

  const meta = report.metadata;
  const tags =
    [...meta.source_markers, ...meta.keywords].join(', ') ||
    t(meta.c2pa_hint ? 'media.credentialHint' : meta.status === 'partial' ? 'media.partial' : 'media.noExact');
  const tagNote = [
    meta.matched_locations.join(', '),
    meta.c2pa_hint ? t('media.c2paUnchecked') : '',
    meta.status === 'partial' ? t('media.partial') : '',
    meta.raw_scan_truncated ? t('media.truncated') : '',
  ]
    .filter(Boolean)
    .join(' · ') || t('media.tagNote');

  const signals = [
    { label: t('media.mark'), value: mark, note: t('media.markNote') },
    { label: t('media.synthetic'), value: pixel, note: t('media.syntheticNote', { count: summary.pixel.scored }) },
    { label: t('media.face'), value: face, note: t('media.faceNote', { count: summary.deepfake.scored }) },
    { label: t('media.visibleText'), value: text, note: textNote },
    { label: t('media.tags'), value: tags, note: tagNote },
  ];

  const faceCell = (f: DeepFrame) => {
    if (f.deepfake.status === 'no_face') return t('media.noFace');
    if (!f.deepfake.faces.length) return missing(ready.face);
    return f.deepfake.faces.map((x) => x.score?.toFixed(3) ?? t('media.notScored')).join(', ');
  };

  return (
    <section aria-label={t('media.deepTitle')} className="space-y-3">
      <h3 className="font-semibold">{t('media.deepTitle')}</h3>
      <dl className="space-y-2">
        {signals.map((s) => (
          <div key={s.label} className="rounded-xl border border-line bg-surface p-3.5">
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="text-lg font-semibold">{s.value}</dd>
            <dd className="text-xs text-muted">{s.note}</dd>
          </div>
        ))}
      </dl>
      <p className="rounded-xl bg-moderate/10 p-3 text-sm text-moderate">{t('media.scoreNotice')}</p>
      <details className="rounded-xl border border-line bg-surface p-3.5 text-sm">
        <summary className="cursor-pointer font-medium">{t('media.frames', { count: report.frames_checked })}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-muted">
              <tr>
                <th className="py-1 pr-3 font-medium">{t('media.time')}</th>
                <th className="py-1 pr-3 font-medium">{t('media.mark')}</th>
                <th className="py-1 pr-3 font-medium">{t('media.synthetic')}</th>
                <th className="py-1 font-medium">{t('media.faces')}</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {frames.map((f) => (
                <tr key={f.frame}>
                  <td className="py-1 pr-3">{f.seconds === null ? t('media.still') : `${f.seconds.toFixed(1)} s`}</td>
                  <td className="py-1 pr-3">{t(f.watermark.status === 'exact_match' ? 'media.exact' : f.watermark.status === 'too_small' ? 'media.tooSmall' : 'media.noExact')}</td>
                  <td className="py-1 pr-3">{f.pixel.score?.toFixed(3) ?? missing(ready.pixel)}</td>
                  <td className="py-1">{faceCell(f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
