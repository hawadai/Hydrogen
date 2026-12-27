/** Talks to Cyber Sathi AI on our own server. The plan and the free messages are decided there, never here. */
import axios from 'axios';
import type { Lang } from '../types/api';
import { planHeaders, type PlanName } from './plans';

export type Feature =
  | 'voice' | 'screenshot' | 'advanced_check' | 'complaint' | 'tracker' | 'score' | 'history'
  | 'live' | 'premium_voices' | 'report' | 'score_history' | 'week';
const PREMIUM_ONLY: Feature[] = ['live', 'premium_voices', 'report', 'score_history', 'week'];
export const planFor = (feature: Feature): 'standard' | 'premium' => (PREMIUM_ONLY.includes(feature) ? 'premium' : 'standard');

export type Reply = 'auto' | Lang;
export type Action = 'rescue' | 'scam' | 'breach' | 'report' | 'recover' | 'remove' | 'score' | 'learn';
export type Level = 'low' | 'suspicious' | 'high' | 'critical' | 'insufficient';

interface Count {
  /** Free messages a day; null means no daily limit. */
  limit: number | null;
  left: number | null;
  resets_at: string;
}
export interface Me extends Count {
  plan: PlanName;
  expires_at: string | null;
  now: string;
  available: boolean;
  features: Feature[];
  voices: { id: string; kind: 'female' | 'male' }[];
  history: boolean;
  saved: boolean;
}
export interface RiskCard extends Count {
  level: Level;
  kind: string;
  explanation: string;
  signs: { title: string; quote: string; why: string; by: 'rules' | 'ai' }[];
  now: string[];
  consequences: string[];
  prevent: string[];
  locked: boolean;
  /** Websites that outside security services were asked about. */
  online: string[];
  ai: boolean;
  note: string;
  report: boolean;
  language: Lang;
}
export type Answers = Record<string, 0 | 1 | 2>;
export interface Score {
  score: number;
  band: 'critical' | 'improve' | 'good' | 'strong';
  areas: { id: string; name: string; points: number; of: number }[];
  advice: { id: string; area: string; text: string; why: string }[];
  week: string[] | null;
}
export interface ScoreQuestion {
  id: string;
  name: string;
  ask: string;
  answers: string[];
  weight: number;
}
export type RemovalStatus = 'prepared' | 'submitted' | 'waiting' | 'follow_up' | 'confirmed';
export interface Removal {
  id: string;
  what: string;
  where: string;
  status: RemovalStatus;
  updated: string;
}
/** Settings and progress. Never a password, code or account number. */
export interface RecordData {
  reply: Reply;
  voice: string;
  auto: boolean;
  speed: number;
  ticks: Record<string, boolean>;
  removals: Removal[];
  updated: string;
}
export type ComplaintKind = 'money' | 'account' | 'fake_profile' | 'blackmail' | 'leak' | 'other';
export interface ComplaintInput {
  kind: ComplaintKind;
  story: string;
  when: string;
  where: string;
  amount: string;
  transaction: string;
  suspect: string;
}
export interface SavedTurn {
  role: 'user' | 'assistant';
  text: string;
  at?: string;
}

/** Why a request did not work. `message` is in the visitor's language when the server wrote it. */
export class Refused extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const base = `${import.meta.env.VITE_API_URL ?? ''}/api/assistant`;
/** A few plain facts, so that clearing the browser does not start the free messages again. The server keeps only a daily scramble of them. */
const device = () =>
  [`${screen.width}x${screen.height}`, devicePixelRatio, navigator.hardwareConcurrency, navigator.maxTouchPoints, Intl.DateTimeFormat().resolvedOptions().timeZone].join(';').slice(0, 200);
const headers = () => ({ ...planHeaders(), 'X-Device': device() });

const client = axios.create({ baseURL: base, timeout: 60_000 });
client.interceptors.request.use((config) => {
  for (const [name, value] of Object.entries(headers())) config.headers.set(name, value);
  return config;
});
client.interceptors.response.use(undefined, async (error: unknown) => {
  if (axios.isCancel(error)) throw error;
  if (!axios.isAxiosError(error) || !error.response) throw new Refused(navigator.onLine ? 'NETWORK' : 'OFFLINE', '');
  let data = error.response.data as unknown;
  if (data instanceof Blob) data = await data.text().then((text) => JSON.parse(text) as unknown, () => null).catch(() => null);
  throw refusal(error.response.status, data);
});

function refusal(status: number, data: unknown): Refused {
  const problem = (data as { error?: { code?: string; message?: string } } | null)?.error;
  return new Refused(problem?.code ?? (status === 429 ? 'RATE_LIMITED' : 'SERVER_ERROR'), problem?.message ?? '');
}

export const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)));

export interface Done extends Count {
  actions: Action[];
}

/** For answers that are used while they are still arriving. */
async function post(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(base + path, { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal, referrerPolicy: 'no-referrer' });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Refused(navigator.onLine ? 'NETWORK' : 'OFFLINE', '');
  }
  if (!response.ok || !response.body) throw refusal(response.status, await response.json().catch(() => null));
  return response;
}

/** Sends a message and reports each piece of the answer as it arrives. */
export async function talk(
  body: { id: string; messages: SavedTurn[]; language: Lang; reply: Reply; spoken: boolean },
  on: { start: (info: { language: Lang; hidden: boolean }) => void; text: (text: string) => void },
  signal: AbortSignal,
): Promise<Done> {
  const reader = (await post('/chat', body, signal)).body!.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = '';
  let done: Done | null = null;
  const read = (line: string) => {
    const item = JSON.parse(line) as { type: string; text: string; code: string; message: string; language: Lang; hidden: boolean } & Done;
    if (item.type === 'start') on.start(item);
    else if (item.type === 'text') on.text(item.text);
    else if (item.type === 'done') done = item;
    else if (item.type === 'error') throw new Refused(item.code, item.message);
  };
  try {
    for (;;) {
      const { value, done: ended } = await reader.read();
      waiting += value ?? '';
      const lines = waiting.split('\n');
      waiting = lines.pop() ?? '';
      lines.filter(Boolean).forEach(read);
      if (ended) break;
    }
  } catch (error) {
    if (signal.aborted || error instanceof Refused) throw error;
    throw new Refused('AI_CUT', '');
  }
  if (!done) throw new Refused('AI_CUT', '');
  return done;
}

const form = (values: Record<string, string>, file?: [Blob, string]) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);
  if (file) data.append('file', file[0], file[1]);
  return data;
};

export const assistantApi = {
  me: () => client.get<Me>('/me').then((r) => r.data),
  check: (id: string, text: string, picture: Blob | null, language: Lang, signal: AbortSignal) =>
    client.post<RiskCard>('/check', form({ id, text, language }, picture ? [picture, 'screenshot.jpg'] : undefined), { signal, timeout: 90_000 }).then((r) => r.data),
  listen: (sound: Blob, language: Lang, signal: AbortSignal) =>
    client.post<{ text: string }>('/listen', form({ language }, [sound, 'speech.wav']), { signal, timeout: 90_000 }).then((r) => r.data.text),
  /** The sound starts to arrive while the rest is still being made. */
  speak: (text: string, language: Lang, voice: string, signal: AbortSignal) => post('/speak', { text, language, voice }, signal),
  feedback: (helpful: boolean) => client.post('/feedback', { helpful }),
  complaint: (input: ComplaintInput, language: Lang) => client.post<{ en: string; ne: string; ai: boolean; note: string }>('/complaint', { ...input, language }, { timeout: 90_000 }).then((r) => r.data),
  questions: (language: Lang) => client.get<{ questions: ScoreQuestion[]; past: { at: string; score: number; band: Score['band'] }[] }>('/score', { params: { language } }).then((r) => r.data),
  score: (answers: Answers, language: Lang, save: boolean) => client.post<Score>('/score', { answers, language, save }).then((r) => r.data),
  report: (answers: Answers, checklist: { text: string; done: boolean }[], language: Lang) =>
    client.post<Blob>('/report', { answers, checklist, language }, { responseType: 'blob' }).then((r) => r.data),
  record: () => client.get<{ data: RecordData | null; history: boolean }>('/record').then((r) => r.data),
  saveRecord: (data: RecordData) => client.put('/record', data),
  eraseRecord: () => client.delete('/record'),
  setHistory: (on: boolean) => client.put('/history', { on }),
  chats: () => client.get<{ chats: { id: string; at: string; title: string }[] }>('/chats').then((r) => r.data.chats),
  chat: (id: string) => client.get<{ messages: SavedTurn[] }>(`/chats/${id}`).then((r) => r.data.messages),
  saveChat: (id: string, messages: SavedTurn[]) => client.put(`/chats/${id}`, { messages }),
  deleteChat: (id: string) => client.delete(`/chats/${id}`),
};
