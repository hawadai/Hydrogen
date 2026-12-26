import axios from 'axios';
import i18n from '../locales';
import { checkUsed, planHeaders } from './plans';
import type {
  Category, DeepReport, DetectorHealth, EmergencyPlan, Health, IncidentType, Lang, Province, Question, QuizResult, Report,
  LinkStep, ScanResult, Stats,
} from '../types/api';

const client = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`, timeout: 30_000 });

/** These count towards the plan's daily limit. backend/tests/test_plans.py checks that none is missing. */
const COUNTED = /^\/(scan\/|photo\/(locate|profile|risks|opinion))/;
client.interceptors.request.use((config) => {
  if (COUNTED.test(config.url ?? '')) for (const [name, value] of Object.entries(planHeaders())) config.headers.set(name, value);
  return config;
});
client.interceptors.response.use(
  (response) => {
    if (COUNTED.test(response.config.url ?? '')) checkUsed();
    return response;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 402) checkUsed();
    throw error;
  },
);

// The image/video detector runs as its own service; in development Vite forwards /api/media to it.
const detector = axios.create({ baseURL: import.meta.env.VITE_DETECTOR_URL || '/api/media', timeout: 180_000 });

export interface PhotoSearch {
  place: string;
  city: string;
  country: string;
  confidence: 'low' | 'medium' | 'high';
  clues: string[];
  map: { name: string; lat: number; lon: number; exact: boolean } | null;
}

/** What an advertising company could learn, as Google's AI sees it. */
export interface PhotoProfile {
  learn: { topic: string; fact: string; clue: string }[];
  ads: { ad: string; why: string }[];
}

export const currentLang = (): Lang => (i18n.language === 'ne' ? 'ne' : 'en');

/** Turns any failure into a sentence a person can act on. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: { message?: string; code?: string }; detail?: unknown } | undefined;
    if (data?.error?.code === 'DAILY_LIMIT') return i18n.t('plans.limitReached');
    if (data?.error?.code === 'PLAN_NEEDED') return i18n.t('plans.needed');
    if (data?.error?.message) return data.error.message;
    if (typeof data?.detail === 'string') return data.detail; // detector service
    if (error.code === 'ECONNABORTED') return i18n.t('errors.timeout');
    return i18n.t('errors.network');
  }
  return i18n.t('errors.generic');
}

const scan = (path: string, body: Record<string, unknown>) =>
  client.post<ScanResult>(`/scan/${path}`, { ...body, language: currentLang() }).then((r) => r.data);

/** Complete lines of a reply that is still arriving; a half-received last line is left for the next time. */
const readLines = (text: unknown): LinkStep[] =>
  typeof text === 'string' ? text.slice(0, text.lastIndexOf('\n') + 1).split('\n').filter(Boolean).map((line) => JSON.parse(line) as LinkStep) : [];

const upload = (path: string, file: File, extra: Record<string, string> = {}) => {
  const form = new FormData();
  Object.entries(extra).forEach(([key, value]) => form.append(key, value));
  form.append('file', file);
  form.append('language', currentLang());
  return client.post<ScanResult>(`/scan/${path}`, form).then((r) => r.data);
};

export interface PhotoRisk {
  kind: 'face' | 'child' | 'id_document' | 'bank_card' | 'number_plate' | 'home' | 'address' | 'contact' | 'screen' | 'ticket' | 'code' | 'key' | 'workplace_or_school' | 'other';
  where: string;
  why: string;
  fix: string;
}
export interface Opinion {
  verdict: 'scam' | 'suspicious' | 'no_clear_sign';
  kind: string;
  signs: { quote: string; why: string }[];
  steps: string[];
}

export const api = {
  health: () => client.get<Health>('/health').then((r) => r.data),
  /** Checks a link and calls `onSteps` with every step finished so far. */
  scanUrl: async (url: string, allow_external_ai: boolean, online_check: boolean, onSteps: (steps: LinkStep[]) => void) => {
    const { data } = await client.post<string>('/scan/url/steps', { url, allow_external_ai, online_check, language: currentLang() }, {
      onDownloadProgress: ({ event }) => {
        const request = event?.target as XMLHttpRequest | undefined;
        if (request?.status === 200) onSteps(readLines(request.responseText));
      },
    });
    const steps = readLines(data);
    const result = steps.find((s) => s.step === 'result')?.result;
    if (!result) throw new Error('the reply ended early');
    onSteps(steps);
    return result;
  },
  scanMessage: (text: string, platform: string, allow_external_ai: boolean) =>
    scan('message', { text, platform, allow_external_ai }),
  scanEmail: (input: { sender: string; subject: string; body: string; attachments: string[] }, allow_external_ai: boolean) =>
    scan('email', { ...input, allow_external_ai }),
  scanPhone: (number: string, country_code: string, include_demo: boolean) =>
    scan('phone', { number, country_code, include_demo }),
  scanScreenshot: (file: File | null, text: string, online_check: boolean) => {
    const form = new FormData();
    if (file) form.append('file', file);
    form.append('text', text);
    form.append('online_check', String(online_check));
    form.append('language', currentLang());
    return client.post<ScanResult>('/scan/screenshot', form).then((r) => r.data);
  },
  scanQr: (content: string, allow_external_ai: boolean, online_check: boolean) => scan('qr', { content, allow_external_ai, online_check }),
  scanQrImage: (file: File, online_check: boolean) => upload('qr/image', file, { online_check: String(online_check) }),
  scanEmailFile: (file: File) => upload('email/file', file),
  scanMedia: (file: File, onProgress: (percent: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    form.append('language', currentLang());
    return client
      .post<ScanResult>('/scan/media', form, {
        onUploadProgress: (e) => e.total && onProgress(Math.round((e.loaded / e.total) * 100)),
      })
      .then((r) => r.data);
  },
  photoStatus: () => client.get<{ search: boolean }>('/photo/status').then((r) => r.data.search === true),
  photoAddress: (lat: number, lon: number, signal: AbortSignal) =>
    client.post<{ address: string | null }>('/photo/address', { lat, lon, language: currentLang() }, { signal }).then((r) => r.data.address),
  photoSearch: (picture: Blob, signal: AbortSignal) => {
    const form = new FormData();
    form.append('file', picture, 'photo.jpg');
    form.append('agreed', 'true');
    form.append('language', currentLang());
    return client.post<PhotoSearch>('/photo/locate', form, { signal, timeout: 70_000 }).then((r) => r.data);
  },
  photoProfile: (picture: Blob, signal: AbortSignal) => {
    const form = new FormData();
    form.append('file', picture, 'photo.jpg');
    form.append('agreed', 'true');
    form.append('language', currentLang());
    return client.post<PhotoProfile>('/photo/profile', form, { signal, timeout: 70_000 }).then((r) => r.data);
  },
  photoRisks: (picture: Blob, signal: AbortSignal) => {
    const form = new FormData();
    form.append('file', picture, 'photo.jpg');
    form.append('agreed', 'true');
    form.append('language', currentLang());
    return client.post<{ risks: PhotoRisk[] }>('/photo/risks', form, { signal, timeout: 70_000 }).then((r) => r.data.risks);
  },
  opinion: (text: string, picture: Blob | null, signal: AbortSignal) => {
    const form = new FormData();
    if (picture) form.append('file', picture, 'screenshot.jpg');
    form.append('text', text);
    form.append('agreed', 'true');
    form.append('language', currentLang());
    return client.post<Opinion>('/photo/opinion', form, { signal, timeout: 70_000 }).then((r) => r.data);
  },
  detectorHealth: () =>
    detector.get<DetectorHealth>('/health').then((r) => {
      if (!r.data?.models) throw new Error('not the detector'); // e.g. an HTML page from a static host
      return r.data;
    }),
  deepScan: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return detector.post<DeepReport>('/analyze?samples=8', form).then((r) => r.data);
  },
  reports: (params: { q?: string; category?: Category; province?: Province; sort?: string; demo: boolean; limit?: number; offset?: number }) =>
    client.get<{ items: Report[]; total: number }>('/reports', { params }).then((r) => r.data),
  stats: (demo: boolean) => client.get<Stats>('/reports/stats', { params: { demo } }).then((r) => r.data),
  questions: () =>
    client.get<{ questions: Question[] }>('/academy/questions', { params: { language: currentLang() } }).then((r) => r.data.questions),
  answer: (id: string, choice: number) =>
    client
      .post<{ results: QuizResult[] }>('/academy/submit', { answers: [{ id, choice }], language: currentLang() })
      .then((r) => r.data.results[0]),
  emergency: (type: IncidentType) =>
    client.get<EmergencyPlan>(`/emergency/${type}`, { params: { language: currentLang() } }).then((r) => r.data),
};
