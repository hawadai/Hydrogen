/**
 * The picture models, away from the page so it stays responsive. This worker is only ever given pixels: no file, name, tags or coordinates. It fetches model files from this site and sends nothing out.
 */
import type { InferenceSession } from 'onnxruntime-web';
import wasmUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import wasmLoaderUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import type { Answer, Ask, Label, Step } from './ai';
import clip from './clip-model.json';
import mobilenetUrl from './data/mobilenet.bin?url';
import placesUrl from './data/places.bin?url';
import findUrl from './data/text-find.bin?url';
import readUrl from './data/text-read.bin?url';
import { guessPlace, type PlaceGuess } from './rank';
import { placesIn, readLines, type Pixels, type Words } from './words';

const SIDE = 224;
const post = (message: Answer) => (postMessage as (m: Answer) => void)(message);
class DownloadError extends Error {}

/** Reads one file into place, piece by piece, and refuses anything that is not exactly the expected size. */
async function fetchInto(url: string, target: Uint8Array, signal: AbortSignal, onBytes: (count: number) => void) {
  for (let left = 3; ; left--) {
    let at = 0;
    try {
      const answer = await fetch(url, { signal });
      if (!answer.ok || !answer.body) throw new DownloadError(String(answer.status));
      const reader = answer.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > target.length) throw new DownloadError('size');
        target.set(value, at);
        at += value.length;
        onBytes(value.length);
      }
      if (at !== target.length) throw new DownloadError('size');
      return;
    } catch (error) {
      // A dropped connection costs this one file again, not the whole download
      if (!left || signal.aborted || error instanceof DownloadError) throw error;
      onBytes(-at);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}

async function download(onStep: (step: Step) => void) {
  const model = new Uint8Array(clip.bytes);
  const { default: names } = await import('./data/places.json');
  const vectors = new Float32Array(names.length * 512);
  const total = model.byteLength + vectors.byteLength;
  let done = 0;
  let shown = -1;
  const onBytes = (count: number) => {
    done += count;
    const percent = Math.floor((done / total) * 100);
    if (percent !== shown) onStep({ name: 'download', percent: (shown = percent) });
  };
  const stop = new AbortController();
  const parts = Array.from({ length: Math.ceil(clip.bytes / clip.partBytes) }, (_, i) =>
    fetchInto(`${import.meta.env.BASE_URL}${clip.folder}/${i}.bin`, model.subarray(i * clip.partBytes, (i + 1) * clip.partBytes), stop.signal, onBytes),
  );
  try {
    await Promise.all([...parts, fetchInto(placesUrl, new Uint8Array(vectors.buffer), stop.signal, onBytes)]);
  } catch (error) {
    stop.abort();
    throw new DownloadError(String(error));
  }
  if (crypto.subtle) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', model)), (b) => b.toString(16).padStart(2, '0')).join('');
    if (hash !== clip.sha256) throw new DownloadError('checksum');
  }
  return { model, vectors, names: names as [string, string][] };
}

async function engine() {
  const ort = await import('onnxruntime-web/wasm');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: new URL(wasmLoaderUrl, location.origin).href, wasm: new URL(wasmUrl, location.origin).href };
  return ort;
}

async function openReader(onStep: (step: Step) => void) {
  const files = [findUrl, readUrl].map((url, i) => ({ url, into: new Uint8Array([4745517, 10857958][i]) }));
  const total = files.reduce((sum, { into }) => sum + into.length, 0);
  let done = 0;
  const stop = new AbortController();
  const onBytes = (count: number) => {
    const before = Math.floor((done / total) * 100);
    const percent = Math.floor(((done += count) / total) * 100);
    if (percent !== before) onStep({ name: 'download', percent });
  };
  try {
    await Promise.all(files.map(({ url, into }) => fetchInto(url, into, stop.signal, onBytes)));
  } catch (error) {
    stop.abort();
    throw new DownloadError(String(error));
  }
  onStep({ name: 'start' });
  const [ort, { default: letters }, { default: places }, { default: nepal }] = await Promise.all([engine(), import('./data/text-letters.json'), import('./data/places.json'), import('./data/nepal-places.json')]);
  const finder = await ort.InferenceSession.create(files[0].into, { executionProviders: ['wasm'] });
  const reader = await ort.InferenceSession.create(files[1].into, { executionProviders: ['wasm'] });
  return async ([small, large]: Pixels[]): Promise<Words> => {
    const lines = await readLines(small, large, finder, reader, letters, ort.Tensor);
    return { lines, places: placesIn(lines, places as [string, string][], nepal) };
  };
}

let reader: ReturnType<typeof openReader> | null = null;
async function findWords(views: Pixels[], onStep: (step: Step) => void): Promise<Words> {
  reader ??= openReader(onStep);
  let read;
  try {
    read = await reader;
  } catch (error) {
    reader = null;
    throw error;
  }
  onStep({ name: 'words' });
  return read(views);
}

async function openClip(onStep: (step: Step) => void) {
  const [{ model, vectors, names }, ort] = await Promise.all([download(onStep), engine()]);
  onStep({ name: 'start' });
  const session: InferenceSession = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });

  /** How alike the picture is to every description in the list. */
  const compare = async (rgba: Uint8ClampedArray) => {
    const mean = [0.48145466, 0.4578275, 0.40821073];
    const spread = [0.26862954, 0.26130258, 0.27577711];
    const size = SIDE * SIDE;
    const input = new Float32Array(3 * size);
    for (let c = 0; c < 3; c++) for (let i = 0; i < size; i++) input[c * size + i] = (rgba[4 * i + c] / 255 - mean[c]) / spread[c];
    const output = await session.run({ pixel_values: new ort.Tensor('float32', input, [1, 3, SIDE, SIDE]) });
    const vector = output.image_embeds.data as Float32Array;
    const length = Math.hypot(...vector);
    if (!Number.isFinite(length) || !length) throw new Error('empty result');
    return names.map((_, i) => {
      let dot = 0;
      for (let j = 0; j < 512; j++) dot += vector[j] * vectors[i * 512 + j];
      return dot / length;
    });
  };
  return { names, compare };
}

let clipModel: ReturnType<typeof openClip> | null = null;
async function findPlace([full, centre]: Pixels[], onStep: (step: Step) => void): Promise<PlaceGuess> {
  clipModel ??= openClip(onStep);
  let ready;
  try {
    ready = await clipModel;
  } catch (error) {
    clipModel = null; // so "Try again" really tries again
    throw error;
  }
  onStep({ name: 'full' });
  const a = await ready.compare(full.data);
  onStep({ name: 'centre' });
  return guessPlace(ready.names, a, await ready.compare(centre.data));
}

async function openMobileNet() {
  const [tf, layers, { default: topology }, { default: labels }] = await Promise.all([
    import('@tensorflow/tfjs-core'),
    import('@tensorflow/tfjs-layers'),
    import('./data/mobilenet.json'),
    import('./data/labels.json'),
    import('@tensorflow/tfjs-backend-cpu'),
  ]);
  const answer = await fetch(mobilenetUrl).catch((error) => { throw new DownloadError(String(error)); });
  if (!answer.ok) throw new DownloadError(String(answer.status));
  await tf.setBackend('cpu');
  const model = await layers.loadLayersModel(
    tf.io.fromMemory({ modelTopology: topology.modelTopology, weightSpecs: topology.weightsManifest.flatMap((group) => group.weights) as never, weightData: await answer.arrayBuffer() }),
  );
  return { tf, model, labels };
}

let mobileNet: ReturnType<typeof openMobileNet> | null = null;
async function findObjects([{ data: rgba }]: Pixels[], onStep: (step: Step) => void): Promise<Label[]> {
  onStep({ name: 'start' });
  mobileNet ??= openMobileNet();
  let ready;
  try {
    ready = await mobileNet;
  } catch (error) {
    mobileNet = null;
    throw error;
  }
  const { tf, model, labels } = ready;
  const input = new Float32Array(SIDE * SIDE * 3);
  for (let i = 0; i < SIDE * SIDE; i++) for (let c = 0; c < 3; c++) input[i * 3 + c] = rgba[i * 4 + c] / 127.5 - 1;
  const scores = tf.tidy(() => Array.from((model.predict(tf.tensor4d(input, [1, SIDE, SIDE, 3])) as { dataSync(): ArrayLike<number> }).dataSync()));
  return scores.map((score, i) => ({ name: labels[i], score })).sort((a, b) => b.score - a.score).slice(0, 3);
}

onmessage = async ({ data }: MessageEvent<Ask>) => {
  const onStep = (step: Step) => post({ id: data.id, step });
  try {
    post({ id: data.id, result: await { words: findWords, place: findPlace, objects: findObjects }[data.job](data.views, onStep) });
  } catch (error) {
    post({ id: data.id, failed: error instanceof DownloadError ? 'download' : 'run' });
  }
};
