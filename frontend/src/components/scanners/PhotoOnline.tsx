/** The scanner's optional online part. Nothing is sent until a button here is pressed; leaving or clearing cancels it. */
import { ExternalLink, Globe, MapPinned } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, errorMessage, type PhotoSearch } from '../../services/api';
import { mapLink } from '../../services/photo/metadata';
import { ChecksLeft } from '../plans/PlanParts';
import { Button, ButtonLink } from '../ui/primitives';

const LONGEST = 1600;
type Ask<T> = { state: 'idle' } | { state: 'busy' } | { state: 'failed'; message: string } | { state: 'done'; result: T };

export function MapLink({ query, label, note }: { query: string; label: string; note: string }) {
  return (
    <div>
      <a href={mapLink(query)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link underline underline-offset-4">
        {label}
        <ExternalLink className="size-4 shrink-0" aria-hidden />
      </a>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}

function MapCredit() {
  const { t } = useTranslation();
  return (
    <p className="text-xs text-muted">
      {t('photo.online.credit')}{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">© OpenStreetMap contributors</a>
    </p>
  );
}

export function useAsk<T>() {
  const [ask, setAsk] = useState<Ask<T>>({ state: 'idle' });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const start = async (job: (signal: AbortSignal) => Promise<T>) => {
    active.current?.abort();
    const mine = (active.current = new AbortController());
    setAsk({ state: 'busy' });
    try {
      const result = await job(mine.signal);
      if (!mine.signal.aborted) setAsk({ state: 'done', result });
    } catch (error) {
      if (!mine.signal.aborted) setAsk({ state: 'failed', message: errorMessage(error) });
    }
  };
  return [ask, start] as const;
}

/** Redrawing the picture leaves every hidden detail behind. */
export function plainCopy(image: HTMLImageElement, longest = LONGEST, quality = 0.85): Promise<Blob> {
  const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('copy'))), 'image/jpeg', quality));
}

let known = false;
let asked: Promise<boolean> | null = null;
/** Asked once for all the buttons that need it. A failed question is forgotten, so it can be asked again. */
const askReady = () =>
  (asked ??= api.photoStatus().then(
    (on) => (known = on),
    (error) => {
      asked = null;
      throw error;
    },
  ));

/** True when the website has a key for Google's AI. The buttons stay hidden without one. */
export function useSearchReady() {
  const [ready, setReady] = useState(known);
  useEffect(() => {
    let here = true;
    let again = 0;
    const ask = (left: number) => {
      askReady().then(
        (on) => here && setReady(on),
        () => {
          if (here && left) again = window.setTimeout(() => ask(left - 1), 3000);
        },
      );
    };
    ask(3);
    return () => {
      here = false;
      window.clearTimeout(again);
    };
  }, []);
  return ready;
}

export function AskError({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="space-y-2">
      <p className="text-sm text-high">{message}</p>
      {message === t('plans.limitReached') && <ButtonLink to="/plans">{t('plans.see')}</ButtonLink>}
    </div>
  );
}

export function AddressLookup({ lat, lon }: { lat: number; lon: number }) {
  const { t } = useTranslation();
  const [ask, start] = useAsk<string | null>();
  if (ask.state === 'done') {
    return (
      <div aria-live="polite" className="space-y-1">
        <p className="text-sm text-muted">{t('photo.online.address')}</p>
        <p className="break-words font-semibold">{ask.result ?? t('photo.online.noAddress')}</p>
        <MapCredit />
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Button variant="secondary" disabled={ask.state === 'busy'} onClick={() => void start((signal) => api.photoAddress(lat, lon, signal))}>
        <MapPinned className="size-4" aria-hidden />
        {t(ask.state === 'busy' ? 'photo.online.addressBusy' : 'photo.online.addressButton')}
      </Button>
      <p className="text-xs text-muted">{t('photo.online.addressNote')}</p>
      {ask.state === 'failed' && <p role="alert" className="text-sm text-high">{ask.message}</p>}
    </div>
  );
}

export function OnlineSearch({ image }: { image: HTMLImageElement }) {
  const { t } = useTranslation();
  const ready = useSearchReady();
  const [ask, start] = useAsk<PhotoSearch>();
  if (!ready) return null;
  const found = ask.state === 'done' ? ask.result : null;
  const name = found && [found.place, found.city, found.country].filter(Boolean).join(', ');
  return (
    <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <h2 className="font-semibold">{t('photo.online.title')}</h2>
      <p id="photo-online-about" className="text-sm text-muted">{t('photo.online.about')}</p>
      <Button
        className="w-full"
        disabled={ask.state === 'busy'}
        aria-describedby="photo-online-about"
        onClick={() => void start(async (signal) => api.photoSearch(await plainCopy(image), signal))}
      >
        <Globe className="size-4" aria-hidden />
        {t(ask.state === 'busy' ? 'photo.online.busy' : ask.state === 'failed' ? 'common.retry' : found ? 'photo.online.again' : 'photo.online.button')}
      </Button>
      <ChecksLeft />
      {ask.state === 'failed' && <AskError message={ask.message} />}
      {found && (
        <div aria-live="polite" className="space-y-3">
          {name ? (
            <>
              <div>
                <p className="text-sm text-muted">{t('photo.online.found')}</p>
                <p className="break-words text-xl font-semibold">{name}</p>
                <p className="text-sm">{t(`photo.online.sure.${found.confidence}`)}</p>
              </div>
              <MapLink query={name} label={t('photo.ai.map')} note={t('photo.ai.mapNote')} />
            </>
          ) : (
            <p className="font-semibold">{t('photo.online.none')}</p>
          )}
          {found.clues.length > 0 && (
            <div className="text-sm">
              <p className="font-semibold">{t('photo.online.clues')}</p>
              <ul className="list-disc space-y-1 pl-5">{found.clues.map((clue, i) => <li key={i} className="break-words">{clue}</li>)}</ul>
            </div>
          )}
          {name && (found.map ? (
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{t(found.map.exact ? 'photo.online.exact' : 'photo.online.area')}</p>
              <p className="break-words">{found.map.name}</p>
              <p className="tabular-nums">{found.map.lat.toFixed(5)}, {found.map.lon.toFixed(5)}</p>
              <MapCredit />
            </div>
          ) : (
            <p className="text-sm text-muted">{t('photo.online.noMap')}</p>
          ))}
          <p className="text-sm text-muted">{t('photo.online.caution')}</p>
        </div>
      )}
    </section>
  );
}
