/** Client for the scam dashboard and its admin panel. */
import axios from 'axios';
import { currentLang } from './api';

export const scamClient = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`, timeout: 30_000 });
const get = <T>(path: string, params?: object) => scamClient.get<T>(path, { params }).then((r) => r.data);
const post = <T>(path: string, body: object | FormData = {}) => scamClient.post<T>(path, body).then((r) => r.data);

export interface Ranked { key: string; count: number; percent: number; change: number | null; previous: number }
export interface ProvinceStat { key: string; suppressed: boolean; count: number | null; loss: number | null; verified: number | null; top: string | null }
export interface SeriesPoint { date: string; count: number; verified: number; unconfirmed: number; loss: number }

export interface DashboardData {
  range: { key: string; start: string; end: string; bucket: string };
  suppressed: boolean;
  restricted: boolean;
  min_group: number;
  high_risk_warnings: number;
  coverage: { from: string | null; to: string | null };
  cards: null | {
    total: number; verified: number | null; unconfirmed: number | null; awaiting: number | null; loss: number | null;
    loss_verified: number | null; loss_reports: number | null; today: number | null; week: number | null; month: number | null;
    top_category: string | null; change: number | null; previous_total: number | null; loss_change: number | null;
  };
  series: SeriesPoint[];
  categories: Ranked[];
  brands: Ranked[];
  platforms: Ranked[];
  provinces: ProvinceStat[] | null;
  spikes: { category: string; this_week: number; usual_week: number }[];
  emerging: { category: string; count: number; previous: number }[];
  revision: number;
  generated_at: string;
  last_sync: string | null;
  last_report: string | null;
  failing_sources: number;
}

export interface CategoryInfo { slug: string; name: string; icon: string; how: string; signs: string[]; tips: string[]; example: string }
export interface BrandInfo { slug: string; name: string; official_url: string | null; methods: string[]; precautions: string[] }
export interface Meta { categories: CategoryInfo[]; brands: BrandInfo[]; email_alerts: boolean; push_key: string }

export interface Warning {
  id: number; title: string; description: string; category: string; risk: 'critical' | 'high' | 'medium' | 'low';
  status: 'verified' | 'official_advisory'; lifecycle: 'active' | 'resolved' | 'archived'; pinned: boolean; platform: string;
  brand: string | null; province: string | null; example: string; signs: string[]; actions: string[];
  source_name: string; source_url: string | null; published_at: string;
}

export interface FeedItem {
  id: string; type: 'report' | 'warning'; category: string; province: string | null; platform: string; at: string;
  status: string; risk: string | null; summary: string;
}

export interface Pattern {
  id: number; text: string; category: string; platform: string; language: 'en' | 'ne' | 'rn'; count: number; first_at: string;
  last_at: string; status: string; highlights: [number, number][]; reasons: string[];
}

export interface Article {
  id: number; title: string; excerpt: string; url: string; kind: string; category: string; brand: string | null; source: string;
  published_at: string | null; imported_at: string;
}

export interface SourceInfo {
  id: string; name: string; website: string; kind: string; method: string; status: string; enabled: boolean;
  last_success_at: string | null; next_due_at: string | null; imported: number; failed: number; note: string; stale: boolean;
}

export interface Challenge { token: string; difficulty: number; turnstile_site_key: string | null }

/** A real news story about a scam, not a report from a visitor. */
export interface Story {
  id: number; kind: string; title: string; excerpt: string; url: string; source: string; official: boolean; date: string | null;
  language: 'en' | 'ne'; brand: string | null; platforms: string[]; also: { source: string; url: string }[];
}
export interface StoryGroup { kind: string; count: number; latest: string | null; stories: Story[] }
export interface NewsData {
  kinds: StoryGroup[]; stories: Story[]; total: number; sources: string[]; advisories: Story[]; updated: string | null;
  located: number; provinces: { key: string; count: number; stories: Story[] }[];
  trends: {
    timeline: { start: string; count: number; unit: 'week' | 'month' }[];
    types: { kind: string; now: number; before: number }[];
    brands: { brand: string; count: number }[];
  };
}
export interface NewsFilters { q: string; language: string; source: string; kind: string; days: number }

export const scam = {
  latest: (filters: NewsFilters) => get<NewsData>('/dashboard/latest', filters),
  meta: () => get<Meta>('/dashboard/meta', { language: currentLang() }),
  data: (params: object) => get<DashboardData>('/dashboard/data', params),
  warnings: (params: object = {}) => get<{ items: Warning[] }>('/dashboard/warnings', { language: currentLang(), ...params }),
  warning: (id: number) => get<{ item: Warning }>(`/dashboard/warnings/${id}`, { language: currentLang() }),
  feed: (params: object) => get<{ items: FeedItem[]; more: boolean }>('/dashboard/feed', { language: currentLang(), ...params }),
  messages: (params: object) => get<{ items: Pattern[]; total: number }>('/dashboard/messages', { language: currentLang(), ...params }),
  articles: (params: object) => get<{ items: Article[]; total: number }>('/dashboard/articles', params),
  sources: () => get<{ items: SourceInfo[] }>('/dashboard/sources'),
  challenge: () => get<Challenge>('/dashboard/challenge'),
  report: (form: FormData) => post<{ reference: string }>('/dashboard/report', form),
  reportStatus: (reference: string) => get<{ status: string; received_at: string }>(`/dashboard/report/${encodeURIComponent(reference)}`),
  correction: (target: string, message: string) => post('/dashboard/corrections', { target, message }),
  subscribe: (body: object) => post<{ confirmation_needed: boolean }>('/dashboard/subscribe', body),
  unsubscribe: (body: object) => post('/dashboard/unsubscribe', body),
  confirm: (token: string) => post(`/dashboard/confirm/${encodeURIComponent(token)}`),
};
