/** Shows what a photo could give away. The photo and every result stay in this page's memory and are dropped on clear or leave. */
import { ChevronDown, Lock, MapPin, ScanSearch } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScanImage } from '../components/layout/tools';
import { PhotoCompanies } from '../components/scanners/PhotoCompanies';
import { AddressLookup, MapLink, OnlineSearch, useSearchReady } from '../components/scanners/PhotoOnline';
import { PhotoRisks, SaveClean } from '../components/scanners/PhotoRisks';
import { FileUploader } from '../components/scanners/ScannerShell';
import { EmptyState, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, cx } from '../components/ui/primitives';
import { aiBusy, askAi, stopAi, type Label, type Step } from '../services/photo/ai';
import { MAX_BYTES, MAX_PIXELS, identify, readTags, type Tags } from '../services/photo/metadata';
import { personalIn } from '../services/photo/personal';
import type { PlaceGuess } from '../services/photo/rank';
import type { Words } from '../services/photo/words';

// HEIC must be listed: otherwise iPhones turn the photo into a JPEG first and can drop its hidden details
const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
const CREDITS = [
  ['CLIP', 'https://github.com/openai/CLIP'],
  ['Natural Earth', 'https://github.com/nvkelso/natural-earth-vector'],
  ['PaddleOCR', 'https://github.com/PaddlePaddle/PaddleOCR'],
  ['ONNX Runtime', 'https://github.com/microsoft/onnxruntime'],
  ['exifr', 'https://github.com/MikeKovarik/exifr'],
  ['TensorFlow.js', 'https://github.com/tensorflow/tfjs'],
];
const LICENCES = ['CLIP-LICENSE', 'ORT-LICENSE', 'ORT-notices', 'exifr-LICENSE', 'Apache-2.0'];

interface Photo {
  name: string;
  bytes: number;
  width: number;
  height: number;
  heic: boolean;
  tags: Tags | null;
  url: string | null;
  picture: HTMLImageElement | null;
  view: 'loading' | 'shown' | 'failed';
}
type Run<T> = { state: 'idle' } | { state: 'busy'; step: Step } | { state: 'failed'; why: 'download' | 'run' } | { state: 'done'; result: T };
const IDLE = { state: 'idle' } as const;

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-surface">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-4 text-sm font-semibold">
        {title}
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform duration-200 ease-out group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-2 px-4 pb-4 text-sm">{children}</div>
    </details>
  );
}

export default function PhotoPrivacy() {
  const { t } = useTranslation();
  const online = useSearchReady(); // asked before a photo is chosen, so nothing moves when it is shown
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [problem, setProblem] = useState<'type' | 'size' | 'empty' | null>(null);
  const [words, setWords] = useState<Run<Words>>(IDLE);
  const [place, setPlace] = useState<Run<PlaceGuess>>(IDLE);
  const [objects, setObjects] = useState<Run<Label[]>>(IDLE);
  const [status, setStatus] = useState('');
  const current = useRef(0); // goes up with every photo; anything that finishes for an older one is dropped
  const url = useRef<string | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const forget = useCallback(() => {
    current.current += 1;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    image.current = null;
  }, []);

  useEffect(
    () => () => {
      forget();
      stopAi();
    },
    [forget],
  );

  const reset = () => {
    forget();
    setPhoto(null);
    setProblem(null);
    setWords(IDLE);
    setPlace(IDLE);
    setObjects(IDLE);
  };

  const clear = () => {
    if (aiBusy()) stopAi(); // ends a download nobody is waiting for; a loaded model is kept for the next photo
    reset();
    setStatus(t('photo.cleared'));
    requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>('input[type=file]')?.focus());
  };

  const open = async (file: File) => {
    reset();
    const id = current.current;
    const stale = () => id !== current.current;
    const refuse = (why: 'type' | 'size' | 'empty') => {
      setStatus('');
      setProblem(why);
    };
    if (!file.size) return refuse('empty');
    if (file.size > MAX_BYTES) return refuse('size');
    const buffer = await file.arrayBuffer().catch(() => null);
    if (stale()) return;
    const kind = buffer && identify(new Uint8Array(buffer));
    if (!kind) return refuse('type');

    const pixelCount = kind.width * kind.height;
    const viewable = pixelCount > 0 && pixelCount <= MAX_PIXELS;
    setPhoto({ name: file.name, bytes: file.size, width: kind.width, height: kind.height, heic: kind.type === 'heic', tags: null, url: null, picture: null, view: viewable ? 'loading' : 'failed' });
    setStatus(t('photo.reading'));
    const patch = (part: Partial<Photo>) => !stale() && setPhoto((now) => now && { ...now, ...part });

    void readTags(buffer).then((tags) => {
      if (stale()) return;
      patch({ tags });
      setStatus(`${t('photo.ready')} ${t(`photo.gps.${tags.gps}`)}`);
    });
    if (!viewable) return;
    // the type comes from the bytes, so a file dressed up as a picture is never handed to the browser as anything else
    const link = URL.createObjectURL(new Blob([buffer], { type: `image/${kind.type}` }));
    url.current = link;
    const img = new Image();
    img.src = link;
    try {
      await img.decode();
      if (stale()) return;
      image.current = img;
      patch({ url: link, picture: img, view: 'shown', width: img.naturalWidth, height: img.naturalHeight });
    } catch {
      patch({ view: 'failed' });
    }
  };

  const run = async (job: 'words' | 'place' | 'objects') => {
    const img = image.current;
    if (!img) return;
    const id = current.current;
    const set = { words: setWords, place: setPlace, objects: setObjects }[job] as (next: Run<unknown>) => void;
    const show = (step: Step) => {
      if (id !== current.current) return;
      set({ state: 'busy', step });
      if (step.name !== 'download') setStatus(job === 'objects' ? t('photo.objects.busy') : t(`photo.ai.steps.${step.name}`));
    };
    show(job === 'objects' ? { name: 'start' } : { name: 'download', percent: 0 });
    try {
      const result = await askAi(job, img, show);
      if (id !== current.current) return;
      set({ state: 'done', result });
      setStatus('');
    } catch (error) {
      if (id !== current.current) return;
      set({ state: 'failed', why: (error as Error).message === 'download' ? 'download' : 'run' });
      setStatus('');
    }
  };

  /** Signs first: that download is much smaller, and a written name is a stronger clue than a look-alike view. */
  const locate = async () => {
    const id = current.current;
    setPlace(IDLE);
    await run('words');
    if (id === current.current) await run('place');
  };
  const locating = words.state === 'busy' || place.state === 'busy';

  const onDrop = (e: DragEvent) => {
    if (e.defaultPrevented) return; // the chooser inside already took it
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) void open(file);
  };

  const tags = photo?.tags;
  const at = tags?.coordinates;
  const spot = at && `${at.lat.toFixed(6)}, ${at.lon.toFixed(6)}`;
  const canRun = photo?.view === 'shown';
  const guess = place.state === 'done' ? place.result : null;
  const labels = objects.state === 'done' ? objects.result : null;
  const facts = photo && tags
    ? ([
        ['taken', tags.taken],
        ['saved', tags.saved],
        ['offset', tags.offset ?? (tags.taken && t('photo.details.noOffset'))],
        ['camera', tags.camera],
        ['lens', tags.lens],
        ['settings', tags.settings],
        ['altitude', tags.altitude],
        ['owner', tags.owner],
        ['serial', tags.serial],
        ['software', tags.software],
        ['size', photo.width > 0 && t('photo.size', { width: photo.width, height: photo.height })],
      ] as const).filter(([, value]) => value)
    : [];
  const personal = words.state === 'done' ? personalIn(words.result.lines) : [];
  const progress = (step: Step, label: string) => (
    <>
      <p className="text-sm">{t(`photo.ai.steps.${step.name}`, { percent: step.name === 'download' ? step.percent : 0 })}</p>
      <progress className="h-2 w-full accent-[var(--accent)]" aria-label={label} max={100} value={step.name === 'download' ? step.percent : undefined} />
    </>
  );
  const failure = (why: 'download' | 'run') => (
    <p role="alert" className="text-sm text-high">
      {t(why === 'download' ? 'photo.ai.failDownload' : 'photo.ai.failRun')}
    </p>
  );

  return (
    <div ref={root} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <header className="mb-6 flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-electric/15 text-link">
          <ScanImage className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="page-title">{t('photo.title')}</h1>
          <p className="mt-1 max-w-2xl text-muted">{t('photo.desc')}</p>
        </div>
      </header>
      <p role="status" className="sr-only">{status}</p>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card className="min-w-0 space-y-4">
          {photo ? (
            <>
              {photo.url ? (
                <img src={photo.url} alt={t('photo.preview')} className="max-h-96 w-full rounded-xl border border-line bg-surface object-contain" />
              ) : photo.view === 'loading' ? (
                <div className="h-56 animate-pulse rounded-xl bg-raised" />
              ) : (
                <p className="rounded-xl border border-moderate/50 bg-moderate/10 p-4 text-sm">{t(photo.heic ? 'photo.noPreviewHeic' : 'photo.noPreview')}</p>
              )}
              <p className="break-all text-sm">
                <span className="line-clamp-2 font-medium" title={photo.name}>{photo.name}</span>
                <span className="text-xs text-muted">{photo.bytes < 1024 * 1024 ? `${Math.ceil(photo.bytes / 1024)} KB` : `${(photo.bytes / 1024 / 1024).toFixed(1)} MB`}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={input}
                  type="file"
                  accept={ACCEPT}
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void open(file);
                  }}
                />
                <Button variant="secondary" onClick={() => input.current?.click()}>{t('photo.replace')}</Button>
                <Button variant="ghost" onClick={clear}>{t('photo.clear')}</Button>
              </div>
              {canRun && photo.picture && <SaveClean key={photo.url} image={photo.picture} name={photo.name} />}
            </>
          ) : (
            <FileUploader accept={ACCEPT} label={t('photo.add')} hint={t('photo.limits')} onFile={(file) => void open(file)} />
          )}
          {problem && <p role="alert" className="text-sm text-high">{t(`photo.reject.${problem}`)}</p>}
          <p className="flex items-center gap-2 text-xs text-muted">
            <Lock className="size-3.5 shrink-0" aria-hidden />
            {t('photo.privacy')}
          </p>
        </Card>

        {!photo ? (
          <Card>
            <EmptyState icon={ScanImage} title={t('photo.empty')} text={t('photo.emptyText')} />
          </Card>
        ) : (
          <div className="min-w-0 space-y-5">
            <Card className="space-y-4">
              <section className="space-y-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <MapPin className={cx('size-5 shrink-0', at ? 'text-high' : 'text-muted')} aria-hidden />
                  {t(`photo.gps.${tags?.gps ?? 'title'}`)}
                </h2>
                {!tags ? (
                  <SkeletonLoader lines={2} />
                ) : (
                  <>
                    {at && <p className="break-words text-xl font-semibold tabular-nums">{spot}</p>}
                    <p className="text-sm text-muted">{t(`photo.gps.${tags.gps}Note`)}</p>
                    {at?.placeholder && <p className="text-sm text-moderate">{t('photo.gps.zero')}</p>}
                    {tags.incomplete && <p className="text-sm text-moderate">{t('photo.gps.incomplete')}</p>}
                    {tags.gps === 'none' && !tags.incomplete && (
                      <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
                        <p className="font-semibold">{t(tags.camera || tags.taken ? 'photo.why.noGps' : 'photo.why.stripped')}</p>
                        <ul className="list-disc space-y-1 pl-5 text-muted">
                          <li>{t('photo.why.apps')}</li>
                          <li>{t('photo.why.phone')}</li>
                          <li>{t('photo.why.original')}</li>
                        </ul>
                      </div>
                    )}
                    {tags.places.length > 0 && <p className="break-words text-sm text-moderate">{t('photo.gps.places', { names: tags.places.join(', ') })}</p>}
                    {at && <MapLink query={spot!} label={t('photo.gps.map')} note={t('photo.gps.mapNote')} />}
                    {at && !at.placeholder && <AddressLookup lat={at.lat} lon={at.lon} />}
                  </>
                )}
              </section>

              {photo.picture && <OnlineSearch image={photo.picture} />}

              <Button variant={online ? 'secondary' : 'primary'} className="w-full" disabled={!canRun || locating} aria-describedby="photo-ai-about" onClick={() => void locate()}>
                <ScanSearch className="size-4" aria-hidden />
                {t(place.state === 'failed' || (words.state === 'failed' && !locating) ? 'common.retry' : place.state === 'done' ? 'photo.ai.again' : 'photo.ai.button')}
              </Button>
              <div id="photo-ai-about" className="space-y-1 text-xs text-muted">
                <p>{t('photo.ai.about')}</p>
                {place.state !== 'done' && <p>{t('photo.ai.download')}</p>}
              </div>

              {words.state !== 'idle' && (
                <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
                  <h2 className="font-semibold">{t('photo.words.title')}</h2>
                  {words.state === 'busy' && progress(words.step, t('photo.words.title'))}
                  {words.state === 'failed' && failure(words.why)}
                  {words.state === 'done' && (
                    <div aria-live="polite" className="space-y-3">
                      {words.result.places.map((name) => (
                        <div key={name}>
                          <p className="text-sm text-muted">{t('photo.words.place')}</p>
                          <p className="break-words text-xl font-semibold">{name}</p>
                          <MapLink query={name} label={t('photo.ai.map')} note={t('photo.ai.mapNote')} />
                        </div>
                      ))}
                      {words.result.places.length > 0 && <p className="text-sm text-muted">{t('photo.words.caution')}</p>}
                      {words.result.lines.length > 0 ? (
                        <p className="break-words text-sm">{t('photo.words.read', { words: words.result.lines.join(' · ') })}</p>
                      ) : (
                        <p className="text-sm text-muted">{t('photo.words.none')}</p>
                      )}
                      {personal.length > 0 && (
                        <div className="rounded-xl border border-high/40 bg-high/10 p-3 text-sm">
                          <p className="font-semibold">{t('photo.words.personal')}</p>
                          <ul className="mt-1 list-disc pl-5">{personal.map((kind) => <li key={kind}>{t(`photo.words.kinds.${kind}`)}</li>)}</ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {place.state !== 'idle' && (
                <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
                  <h2 className="font-semibold">{t('photo.ai.title')}</h2>
                  {place.state === 'busy' && progress(place.step, t('photo.ai.title'))}
                  {place.state === 'failed' && failure(place.why)}
                  {guess && (
                    <div aria-live="polite" className="space-y-3">
                      {guess.best ? (
                        <>
                          <div>
                            <p className="text-sm text-muted">{t(`photo.ai.kinds.${guess.best.kind}`)}</p>
                            <p className="break-words text-xl font-semibold">{guess.best.name}</p>
                          </div>
                          <p className="text-sm">{t('photo.ai.scene', { scene: guess.scene })}</p>
                          <p className="text-sm text-muted">{t('photo.ai.caution')}</p>
                          {at && <p className="text-sm text-moderate">{t('photo.ai.both')}</p>}
                          <MapLink query={guess.best.name} label={t('photo.ai.map')} note={t('photo.ai.mapNote')} />
                          <Panel title={t('photo.ai.closest')}>
                            <ol className="list-decimal space-y-1 pl-5">
                              {guess.closest.map((match) => (
                                <li key={match.name}>
                                  {match.name} <span className="block text-xs text-muted">{t('photo.ai.score', { score: match.score.toFixed(3) })}</span>
                                </li>
                              ))}
                            </ol>
                            <p className="text-xs text-muted">{t('photo.ai.scoreNote')}</p>
                          </Panel>
                        </>
                      ) : (
                        <>
                          <p className="text-lg font-semibold">{t('photo.ai.none')}</p>
                          <p className="text-sm text-muted">{t('photo.ai.noneNote')}</p>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}
            </Card>

            {tags && (
              <>
                <Card className="space-y-4">
                  <h2 className="text-lg font-semibold">{t('photo.details.title')}</h2>
                  {!facts.some(([key]) => key !== 'size') && <p className="text-sm text-muted">{t('photo.details.none')}</p>}
                  <dl className="space-y-2 text-sm">
                    {facts.map(([key, value]) => (
                      <div key={key} className="flex gap-3">
                        <dt className="w-28 shrink-0 text-muted">{t(`photo.details.${key}`)}</dt>
                        <dd className="min-w-0 break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {tags.raw && (
                    <Panel title={t('photo.details.raw')}>
                      <pre tabIndex={0} className="max-h-72 overflow-auto whitespace-pre-wrap break-all font-mono text-xs">{tags.raw}</pre>
                    </Panel>
                  )}
                </Card>

                <Card className="space-y-4">
                  <h2 className="text-lg font-semibold">{t('photo.objects.title')}</h2>
                  {labels && (
                    <div aria-live="polite">
                      <ul className="space-y-1 text-sm">
                        {labels.map((label) => (
                          <li key={label.name} className="flex flex-wrap justify-between gap-x-3">
                            <span className="font-medium">{label.name}</span>
                            <span className="text-muted">{t('photo.objects.score', { score: label.score.toFixed(2) })}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-xs text-muted">{t('photo.objects.caution')}</p>
                    </div>
                  )}
                  {objects.state === 'failed' && failure(objects.why)}
                  {!labels && (
                    <>
                      <Button variant="secondary" disabled={!canRun || objects.state === 'busy'} onClick={() => void run('objects')}>
                        {t(objects.state === 'busy' ? 'photo.objects.busy' : objects.state === 'failed' ? 'common.retry' : 'photo.objects.button')}
                      </Button>
                      <p className="text-xs text-muted">{t('photo.objects.note')}</p>
                    </>
                  )}
                </Card>

                <PhotoCompanies key={photo.url ?? photo.name} tags={tags} words={words.state === 'done' ? words.result : null} guess={guess?.best?.name ?? null} objects={labels} image={photo.picture} />

                {photo.picture && <PhotoRisks key={`risks-${photo.url}`} image={photo.picture} />}

                <Card>
                  <h2 className="text-lg font-semibold">{t('photo.advice.title')}</h2>
                  <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                    {at && <li>{t('photo.advice.gps')} <span className="text-muted">{t('photo.advice.how')}</span></li>}
                    {!at && <li>{t('photo.advice.noGps')}</li>}
                    <li>{t('photo.advice.people')}</li>
                  </ul>
                </Card>
              </>
            )}
          </div>
        )}
      </div>

      <p className="mt-6 text-xs text-muted">
        {t('photo.credits')}{' '}
        {CREDITS.map(([name, href], i) => (
          <span key={name}>{i > 0 && ', '}<a href={href} target="_blank" rel="noopener noreferrer" className="underline">{name}</a></span>
        ))}
        . {t('photo.licences')}:{' '}
        {LICENCES.map((name, i) => (
          <span key={name}>{i > 0 && ', '}<a href={`/photo-ai/licenses/${name}.txt`} target="_blank" rel="noopener noreferrer" className="underline">{name}</a></span>
        ))}
        .
      </p>
    </div>
  );
}
