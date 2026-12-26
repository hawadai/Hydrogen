import axios from 'axios';
import i18n from '../locales';
import type {
  Category, DeepReport, DetectorHealth, EmergencyPlan, Health, IncidentType, Lang, Province, Question, QuizResult, Report, ReportInput,
  ScanResult, Stats,
} from '../types/api';

const client = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`, timeout: 30_000 });

// The image/video detector runs as its own service; in development Vite forwards /api/media to it.
const detector = axios.create({ baseURL: import.meta.env.VITE_DETECTOR_URL || '/api/media', timeout: 180_000 });

export const currentLang = (): Lang => (i18n.language === 'ne' ? 'ne' : 'en');

/** Turns any failure into a sentence a person can act on. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: { message?: string }; detail?: unknown } | undefined;
    if (data?.error?.message) return data.error.message;
    if (typeof data?.detail === 'string') return data.detail; // detector service
    if (error.code === 'ECONNABORTED') return i18n.t('errors.timeout');
    return i18n.t('errors.network');
  }
  return i18n.t('errors.generic');
}

const scan = (path: string, body: Record<string, unknown>) =>
  client.post<ScanResult>(`/scan/${path}`, { ...body, language: currentLang() }).then((r) => r.data);

export const api = {
  health: () => client.get<Health>('/health').then((r) => r.data),
  scanUrl: (url: string, allow_external_ai: boolean) => scan('url', { url, allow_external_ai }),
  scanMessage: (text: string, platform: string, allow_external_ai: boolean) =>
    scan('message', { text, platform, allow_external_ai }),
  scanEmail: (input: { sender: string; subject: string; body: string; attachments: string[] }, allow_external_ai: boolean) =>
    scan('email', { ...input, allow_external_ai }),
  scanPhone: (number: string, country_code: string, include_demo: boolean) =>
    scan('phone', { number, country_code, include_demo }),
  scanQr: (content: string, allow_external_ai: boolean) => scan('qr', { content, allow_external_ai }),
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
  submitReport: (input: ReportInput) => client.post('/reports', input).then((r) => r.data),
  questions: () =>
    client.get<{ questions: Question[] }>('/academy/questions', { params: { language: currentLang() } }).then((r) => r.data.questions),
  answer: (id: string, choice: number) =>
    client
      .post<{ results: QuizResult[] }>('/academy/submit', { answers: [{ id, choice }], language: currentLang() })
      .then((r) => r.data.results[0]),
  emergency: (type: IncidentType) =>
    client.get<EmergencyPlan>(`/emergency/${type}`, { params: { language: currentLang() } }).then((r) => r.data),
};
