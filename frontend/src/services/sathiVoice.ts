/** Microphone and speaker for Cyber Sathi AI. The microphone opens only from a button press and closes when the turn ends. */
import type { Lang } from '../types/api';
import { assistantApi } from './assistant';

let audio: AudioContext | null = null;
const context = () => {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  return audio;
};

// ---------------------------------------------------------------- listening
/** Why listening stopped without words: no permission, no microphone, nothing heard, or not possible here. */
export type MicProblem = 'denied' | 'missing' | 'silent' | 'unsupported';
export class MicError extends Error {
  why: MicProblem;
  constructor(why: MicProblem) {
    super(why);
    this.why = why;
  }
}

interface SpeechEngine {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

/** Live words come from the browser's own recogniser, on computers with Chrome or Edge, which know Nepali (ne-NP). Phones cannot
 * share the microphone between it and the page, so there, and everywhere else, a recording is written down by our server. */
function engine(): SpeechEngine | null {
  const Maker = (window as unknown as { webkitSpeechRecognition?: new () => SpeechEngine }).webkitSpeechRecognition;
  return Maker && /Chrome\//.test(navigator.userAgent) && !/Android|Mobile/.test(navigator.userAgent) ? new Maker() : null;
}
/** Turned off for the rest of the visit when the browser's recogniser turns out not to work. */
let liveWords = true;

export interface Listening {
  /** Ends the turn and keeps what was said. */
  finish: () => void;
  /** Ends the turn and throws everything away. */
  cancel: () => void;
  /** Loudness from 0 to 1, for the moving waves. */
  level: () => number;
  result: Promise<string>;
}

const LONGEST = 60_000;
const QUIET = 1_600; // a pause this long ends the turn when it should end by itself

export async function listen({ lang, onWords, onWriting, byItself }: { lang: Lang; onWords: (text: string) => void; onWriting: () => void; byItself: boolean }): Promise<Listening> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError('unsupported');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    throw new MicError((error as DOMException).name === 'NotFoundError' ? 'missing' : 'denied');
  }
  const ears = context();
  const source = ears.createMediaStreamSource(stream);
  const meter = ears.createAnalyser();
  meter.fftSize = 512;
  source.connect(meter);
  const wave = new Uint8Array(meter.fftSize);
  const level = () => {
    meter.getByteTimeDomainData(wave);
    let sum = 0;
    for (const value of wave) sum += ((value - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / wave.length) * 5);
  };

  const recorder = new MediaRecorder(stream);
  const pieces: Blob[] = [];
  recorder.ondataavailable = (event) => pieces.push(event.data);
  const stopper = new AbortController();
  let cancelled = false;
  let words = '';
  let heard = false;
  let floor = 0.03;
  let lastSound = performance.now();
  const started = lastSound;
  let live = liveWords ? engine() : null;

  const close = () => {
    window.clearInterval(watch);
    stream.getTracks().forEach((track) => track.stop());
    source.disconnect();
  };
  const finish = () => {
    if (recorder.state !== 'inactive') recorder.stop();
    live?.stop();
  };
  const watch = window.setInterval(() => {
    const now = performance.now();
    const loud = level();
    floor = Math.min(loud, floor * 1.015 + 0.0004); // follows the room: a fan or traffic is not speech
    if (loud > Math.max(0.05, floor * 2.2)) {
      heard = true;
      lastSound = now;
    }
    if (now - started > LONGEST || (byItself && now - lastSound > (heard ? QUIET : 8_000))) finish();
  }, 80);

  if (live) {
    live.lang = lang === 'ne' ? 'ne-NP' : 'en-US';
    live.continuous = true;
    live.interimResults = true;
    live.onresult = ({ results }) => {
      words = Array.from(results, (result) => result[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      heard = true;
      lastSound = performance.now();
      onWords(words);
    };
    live.onerror = ({ error }) => {
      if (error !== 'no-speech' && error !== 'aborted') {
        liveWords = false; // the recording takes over
        live = null;
      }
    };
    try {
      live.start();
    } catch {
      live = null;
    }
  }
  recorder.start();

  const result = new Promise<string>((resolve, reject) => {
    recorder.onstop = () => {
      close();
      if (cancelled) return resolve('');
      void (async () => {
        if (live) await new Promise((next) => window.setTimeout(next, 350)); // its last words arrive a moment after it stops
        if (words) return words;
        if (!heard) throw new MicError('silent');
        onWriting();
        const text = await assistantApi.listen(await toWav(new Blob(pieces, { type: recorder.mimeType })), lang, stopper.signal);
        if (!text) throw new MicError('silent');
        return text;
      })().then(resolve, (error: unknown) => (cancelled ? resolve('') : reject(error)));
    };
  });
  return {
    finish,
    cancel: () => {
      cancelled = true;
      stopper.abort();
      live?.abort();
      if (recorder.state !== 'inactive') recorder.stop();
    },
    level,
    result,
  };
}

/** 16 kHz mono WAV: small, and readable by every service. */
async function toWav(recording: Blob): Promise<Blob> {
  const rate = 16_000;
  const sound = await context().decodeAudioData(await recording.arrayBuffer());
  const seconds = Math.min(sound.duration, 64);
  const room = new OfflineAudioContext(1, Math.max(1, Math.ceil(seconds * rate)), rate);
  const player = room.createBufferSource();
  player.buffer = sound;
  player.connect(room.destination);
  player.start();
  const samples = (await room.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at: number, text: string) => [...text].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  return new Blob([view], { type: 'audio/wav' });
}

// ---------------------------------------------------------------- speaking
export type SpeakerState = 'idle' | 'loading' | 'playing' | 'paused';

/** Chrome, Edge and Samsung Internet play a recording while it is still arriving. Others get it whole; Safari is among them because it was never tried there. */
const PLAYS_EARLY = 'MediaSource' in window && !('ManagedMediaSource' in window) && MediaSource.isTypeSupported('audio/mpeg');
const LONGEST_PIECE = 1600; // the server takes 1800

/** Plain sentences, in as few pieces as possible: Google makes only a few recordings a minute. Where the sound has to arrive
 * whole, the first piece is short so that it can start soon. */
export function piecesOf(text: string, early = PLAYS_EARLY): string[] {
  const plain = text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`>[\]]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, (mark) => (mark === '\u200d' ? mark : ''))
    .replace(/^\s*[-•]\s*/gm, '')
    .trim();
  const sentences = plain.match(/[^।.!?\n]+(?:[।.!?]+(?=\s|$)|[.](?=\S)|\n|$)+/g) ?? [];
  const out: string[] = [];
  for (const sentence of sentences.map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s))) {
    const room = early || out.length > 1 ? LONGEST_PIECE : 90;
    const last = out[out.length - 1];
    if (last !== undefined && last.length + sentence.length < room) out[out.length - 1] = `${last} ${sentence}`;
    else for (let rest = sentence; rest; ) {
      const cut = rest.length <= LONGEST_PIECE ? rest.length : Math.max(rest.lastIndexOf(' ', LONGEST_PIECE), LONGEST_PIECE / 2);
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
  }
  return out;
}

/** A voice on this device that really speaks the language. A Hindi voice is never used for Nepali. */
function deviceVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!('speechSynthesis' in window)) return undefined;
  return speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().replace('_', '-').startsWith(lang === 'ne' ? 'ne' : 'en'));
}
if ('speechSynthesis' in window) speechSynthesis.getVoices(); // the list loads in the background

const once = (target: EventTarget, event: string) => new Promise((resolve) => target.addEventListener(event, resolve, { once: true }));

/** Hands the sound to the player as it comes, and gives back all of it for a replay. */
async function pour(sound: ReadableStream<Uint8Array<ArrayBuffer>>, source: MediaSource): Promise<Blob> {
  const reader = sound.getReader();
  const all: Uint8Array<ArrayBuffer>[] = [];
  await once(source, 'sourceopen');
  try {
    const buffer = source.addSourceBuffer('audio/mpeg');
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      all.push(value);
      const taken = once(buffer, 'updateend');
      buffer.appendBuffer(value);
      await taken;
    }
    source.endOfStream();
  } catch (error) {
    if (source.readyState === 'open') source.endOfStream('network'); // the player reports it
    throw error;
  }
  return new Blob(all, { type: 'audio/mpeg' });
}

/** Reads one text at a time. */
export class Speaker {
  private readonly sound = new Audio();
  private readonly ready = new Map<string, Promise<string>>(); // recordings made or on their way, for replay in this visit
  private turn = 0;
  private stopper = new AbortController();
  private meter: AnalyserNode | null = null;
  private wave = new Uint8Array(256);
  private byDevice = false;
  private whole = ''; // the text being played, when it is one recording
  private unlocked = false;
  private endPiece: (() => void) | null = null;
  state: SpeakerState = 'idle';
  /** Which message is being read. */
  current = '';
  speed = 1;
  muted = false;
  onChange: () => void = () => undefined;

  /** Phones play sound only if it starts with a press. Called on presses that may lead to speech a moment later. */
  unlock() {
    void context();
    if (this.unlocked) return;
    this.unlocked = true;
    const silence = new Uint8Array([82, 73, 70, 70, 38, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 128, 62, 0, 0, 2, 0, 16, 0, 100, 97, 116, 97, 2, 0, 0, 0, 0, 0]);
    this.sound.src = URL.createObjectURL(new Blob([silence], { type: 'audio/wav' }));
    this.sound.play().catch(() => (this.unlocked = false));
  }

  private set(state: SpeakerState) {
    this.state = state;
    if (state === 'idle') this.current = '';
    this.onChange();
  }

  private async recording(text: string, lang: Lang, voice: string): Promise<string> {
    const name = `${voice}|${lang}|${text}`;
    const known = this.ready.get(name);
    if (known) return known;
    // A recording that is wanted whole is finished even after a stop: Google has counted it, and a replay needs it.
    const stopper = PLAYS_EARLY ? this.stopper : new AbortController();
    const late = window.setTimeout(() => stopper.abort(), 40_000);
    const sound = assistantApi.speak(text, lang, voice, stopper.signal).finally(() => window.clearTimeout(late));
    if (!PLAYS_EARLY) return this.keep(name, sound.then((r) => r.blob()));
    const { body } = await sound;
    const source = new MediaSource();
    pour(body!, source).then((whole) => this.keep(name, Promise.resolve(whole)), () => undefined);
    return URL.createObjectURL(source);
  }

  private keep(name: string, sound: Promise<Blob>): Promise<string> {
    const url = sound.then((blob) => URL.createObjectURL(blob));
    this.ready.set(name, url);
    url.catch(() => this.ready.delete(name));
    if (this.ready.size > 40) this.drop(this.ready.keys().next().value!);
    return url;
  }

  private drop(name: string) {
    this.ready.get(name)?.then((url) => URL.revokeObjectURL(url), () => undefined);
    this.ready.delete(name);
  }

  /** Resolves true when all of it was read, false when it was stopped. Throws when neither our voice nor the device can read it. */
  async say(id: string, text: string, lang: Lang, voice: string): Promise<boolean> {
    const name = `${voice}|${lang}|${text}`;
    if (this.whole === name && this.current === id && (this.state === 'playing' || this.state === 'paused')) {
      this.sound.currentTime = 0; // from the start again, without asking for a new recording
      void this.sound.play();
      this.set('playing');
      return true;
    }
    this.stop();
    const turn = ++this.turn;
    this.stopper = new AbortController();
    this.current = id;
    this.byDevice = false;
    this.set('loading');
    const pieces = piecesOf(text);
    let next: Promise<string> | null = null;
    try {
      for (let i = 0; i < pieces.length; i++) {
        let url = '';
        if (!this.byDevice) {
          try {
            url = await (next ?? this.recording(pieces[i], lang, voice));
          } catch (error) {
            if (turn !== this.turn) return false;
            if (!deviceVoice(lang)) throw error;
            this.byDevice = true;
          }
        }
        if (turn !== this.turn) return false;
        this.whole = !this.byDevice && pieces.length === 1 ? name : '';
        next = null;
        if (!this.byDevice && i + 1 < pieces.length) {
          next = this.recording(pieces[i + 1], lang, voice);
          next.catch(() => undefined); // looked at when its turn comes
        }
        await (this.byDevice ? this.device(pieces[i], lang) : this.play(url));
        if (turn !== this.turn) return false;
      }
    } catch (error) {
      if (turn === this.turn) this.set('idle');
      throw error;
    }
    this.set('idle');
    return true;
  }

  private play(url: string): Promise<void> {
    if (!this.meter) {
      const ears = context();
      this.meter = ears.createAnalyser();
      this.meter.fftSize = 256;
      ears.createMediaElementSource(this.sound).connect(this.meter);
      this.meter.connect(ears.destination);
    }
    void context();
    return new Promise((resolve, reject) => {
      this.endPiece = resolve;
      this.sound.src = url;
      this.sound.playbackRate = this.speed;
      this.sound.muted = this.muted;
      this.sound.onended = () => resolve();
      this.sound.onerror = () => reject(new Error('sound'));
      this.sound.play().then(() => this.state !== 'idle' && this.set('playing'), reject);
    });
  }

  private device(text: string, lang: Lang): Promise<void> {
    return new Promise((resolve, reject) => {
      this.endPiece = resolve;
      const speech = new SpeechSynthesisUtterance(text);
      speech.voice = deviceVoice(lang)!;
      speech.lang = speech.voice.lang;
      speech.rate = this.speed;
      speech.volume = this.muted ? 0 : 1;
      speech.onend = () => resolve();
      speech.onerror = ({ error }) => (error === 'interrupted' || error === 'canceled' ? resolve() : reject(new Error('sound')));
      speechSynthesis.speak(speech);
      this.set('playing');
    });
  }

  pause() {
    if (this.state !== 'playing') return;
    if (this.byDevice) speechSynthesis.pause();
    else this.sound.pause();
    this.set('paused');
  }
  resume() {
    if (this.state !== 'paused') return;
    if (this.byDevice) speechSynthesis.resume();
    else void this.sound.play();
    this.set('playing');
  }
  stop() {
    this.turn++;
    this.stopper.abort();
    this.sound.pause();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.endPiece?.();
    this.endPiece = null;
    if (this.state !== 'idle') this.set('idle');
  }
  setSpeed(speed: number) {
    this.speed = speed;
    this.sound.playbackRate = speed;
  }
  setMuted(muted: boolean) {
    this.muted = muted;
    this.sound.muted = muted;
    this.onChange();
  }
  level(): number {
    if (this.state !== 'playing') return 0;
    if (this.byDevice || !this.meter) return 0.25 + 0.2 * Math.abs(Math.sin(performance.now() / 180)); // the device does not tell how loud it is
    this.meter.getByteTimeDomainData(this.wave);
    let sum = 0;
    for (const value of this.wave) sum += ((value - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / this.wave.length) * 4);
  }
  /** Forgets every recording made in this visit. */
  clear() {
    this.stop();
    [...this.ready.keys()].forEach((name) => this.drop(name));
  }
}
