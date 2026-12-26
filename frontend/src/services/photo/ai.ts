/** The page's side of the picture models: takes pixels from the shown photo, asks the worker, and can stop it. */
import type { PlaceGuess } from './rank';

const SIDE = 224;
export interface Label {
  name: string;
  score: number;
}
export type Step = { name: 'download'; percent: number } | { name: 'start' } | { name: 'full' } | { name: 'centre' };
interface Results {
  place: PlaceGuess;
  objects: Label[];
}
export interface Ask {
  id: number;
  job: keyof Results;
  views: Uint8ClampedArray[];
}
export type Answer = { id: number; step?: Step; result?: Results[keyof Results]; failed?: 'download' | 'run' };

/** The whole photo squeezed into a square, or the square in its middle. Only these pixels go to the models. */
function pixels(img: HTMLImageElement, centre: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, SIDE, SIDE);
  const { naturalWidth: w, naturalHeight: h } = img;
  const n = Math.min(w, h);
  if (centre) ctx.drawImage(img, (w - n) / 2, (h - n) / 2, n, n, 0, 0, SIDE, SIDE);
  else ctx.drawImage(img, 0, 0, SIDE, SIDE);
  return ctx.getImageData(0, 0, SIDE, SIDE).data;
}

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, { onStep: (step: Step) => void; resolve: (result: never) => void; reject: (why: Error) => void }>();

/** Ends the worker and with it any download or model run. The next request starts a fresh one. */
export function stopAi() {
  worker?.terminate();
  worker = null;
  for (const { reject } of waiting.values()) reject(new Error('stopped'));
  waiting.clear();
}
export const aiBusy = () => waiting.size > 0;

function open() {
  const made = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
  made.onmessage = ({ data }: MessageEvent<Answer>) => {
    const job = waiting.get(data.id);
    if (!job) return;
    if (data.step) return job.onStep(data.step);
    waiting.delete(data.id);
    if (data.failed) job.reject(new Error(data.failed));
    else job.resolve(data.result as never);
  };
  made.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error('run'));
    waiting.clear();
    stopAi();
  };
  return made;
}

export function askAi<J extends keyof Results>(job: J, img: HTMLImageElement, onStep: (step: Step) => void): Promise<Results[J]> {
  return new Promise((resolve, reject) => {
    const views = job === 'place' ? [pixels(img, false), pixels(img, true)] : [pixels(img, false)];
    worker ??= open();
    const id = ++last;
    waiting.set(id, { onStep, resolve: resolve as (result: never) => void, reject });
    worker.postMessage({ id, job, views } satisfies Ask, views.map((view) => view.buffer));
  });
}
