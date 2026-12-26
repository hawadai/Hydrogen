import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isVideoName, samplePath, SAMPLES, type Sample } from '../../utils/samples';
import { Card } from '../ui/primitives';

export function SampleGallery({ videos, disabled, onPick }: { videos: boolean; disabled: boolean; onPick: (sample: Sample) => void }) {
  const { t } = useTranslation();
  const groups = [
    { title: t('media.sampleImages'), items: SAMPLES.filter((s) => !isVideoName(s.file)) },
    ...(videos ? [{ title: t('media.sampleVideos'), items: SAMPLES.filter((s) => isVideoName(s.file)) }] : []),
  ];
  return (
    <Card className="mt-5">
      <h2 className="text-lg font-bold">{t('media.samplesTitle')}</h2>
      <p className="mt-1 text-sm text-muted">{t('media.samplesNote')}</p>
      {groups.map((group) => (
        <section key={group.title} className="mt-4">
          <h3 className="mb-2 font-semibold">{group.title}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {group.items.map((sample) => (
              <li key={sample.file}>
                <button type="button" disabled={disabled} onClick={() => onPick(sample)} className="h-full w-full cursor-pointer overflow-hidden rounded-xl border border-line bg-surface text-left hover:border-electric disabled:cursor-not-allowed disabled:opacity-55">
                  <span className={`relative block bg-raised ${isVideoName(sample.file) ? 'aspect-video' : 'aspect-3/2'}`}>
                    {isVideoName(sample.file) ? (
                      <>
                        {/* The #t fragment makes the browser show a frame where the label is visible. */}
                        <video src={`${samplePath(sample.file)}#t=2`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden className="size-full object-cover" />
                        <Play className="absolute inset-0 m-auto size-8 rounded-full bg-black/60 p-1.5 text-white" aria-hidden />
                      </>
                    ) : (
                      <img src={samplePath(sample.file)} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="block p-2 text-sm">{t(`media.samples.${sample.key}`)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}
