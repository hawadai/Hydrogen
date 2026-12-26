import axios from 'axios';
import { planHeaders } from './plans';
import { load, save } from '../utils/storage';
import { currentLang } from './api';

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type Region = 'NP' | 'IN' | 'US' | 'US-CA' | 'EU' | 'UK' | 'OTHER';
export const REGIONS: Region[] = ['NP', 'IN', 'US', 'US-CA', 'EU', 'UK', 'OTHER'];

export interface Findings {
  breaches: { name: string; date: string; data: string[] }[];
  extra_types: string[];
  unnamed: number;
}

export interface Analysis {
  breach_count: number;
  categories: string[];
  severity: Severity;
  reasons: string[];
  actions: { key: string; priority: Severity; category: string }[];
}

export interface Provider {
  id: string;
  kind: 'search' | 'broker' | 'breach_search' | 'account';
  effect: 'delisted' | 'removed_site' | 'hidden_search';
  name: string;
  website: string;
  removal_url: string | null;
  method: string;
  categories: string[];
  regions: string[];
  processing_time: string | null;
  checked_on: string | null;
  verification: string;
  steps: string[];
}

export interface Request {
  id: string;
  provider_id: string;
  target: string;
  data_category: string;
  request_type: string;
  status: string;
  created_at: string;
  submitted_at: string | null;
  updated_at: string;
  follow_up_on: string | null;
  evidence: string;
  notes: string;
  allowed: string[];
  timeline: { from: string | null; to: string; at: string }[];
}

export interface Action {
  id: string;
  key: string;
  category: string;
  priority: Severity;
  status: 'todo' | 'done' | 'not_applicable';
}

export interface Progress {
  percent: number;
  total: number;
  completed: number;
  security_total: number;
  security_done: number;
  removals_total: number;
  submitted: number;
  pending: number;
  confirmed: number;
  failed: number;
  outstanding: number;
}

export interface Workspace {
  preferences: { region: Region; retention_days: number; reminders_enabled: boolean };
  session: {
    id: string;
    created_at: string;
    severity: Severity;
    breach_count: number;
    masked_email: string;
    categories: string[];
    reasons: string[];
    breaches: { name: string; date: string; data: string[]; categories: string[] }[];
  } | null;
  actions: Action[];
  requests: Request[];
  suggested_providers: string[];
  progress: Progress;
  history: { at: string; type: 'check' | 'action' | 'request'; key?: string; provider_id?: string; status?: string; breaches?: number; severity?: Severity }[];
  temporary_storage: boolean;
}

export interface NewRequest {
  provider_id: string;
  request_type: string;
  data_category: string;
  target: string;
}

export interface AddResult {
  provider_id: string;
  target: string;
  outcome: 'created' | 'exists' | 'unknown_provider';
}

/** The private key is the only way back to a visitor's records. It stays in this browser. */
const KEY = 'cs.cleanupKey';
export const getKey = () => load<string>(KEY, '');
export const setKey = (key: string) => save(KEY, key);
export const forgetKey = () => localStorage.removeItem(KEY);

const client = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api/cleanup`, timeout: 30_000 });
client.interceptors.request.use((config) => {
  const key = getKey();
  if (key) config.headers.Authorization = `Bearer ${key}`;
  for (const [name, value] of Object.entries(planHeaders())) config.headers.set(name, value);
  return config;
});

const data = <T>(promise: Promise<{ data: T }>) => promise.then((r) => r.data);

export const cleanupApi = {
  analyse: (findings: Findings) => data<Analysis>(client.post('/analyse', findings)),
  providers: () => data<{ providers: Provider[] }>(client.get('/providers', { params: { language: currentLang() } })).then((r) => r.providers),
  /** Creates a private workspace the first time something is saved. */
  async ensureKey() {
    if (!(await this.saved())) setKey((await data<{ key: string }>(client.post('/workspace', {}))).key); // a body, or Vercel sends no Content-Length
  },
  workspace: () => data<Workspace>(client.get('/workspace')),
  /** The visitor's records, or null when there are none or the server no longer knows this key. */
  async saved(): Promise<Workspace | null> {
    if (!getKey()) return null;
    try {
      return await this.workspace();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 401) return null;
      throw e;
    }
  },
  saveSession: (findings: Findings, masked_email: string) => data<Workspace>(client.post('/sessions', { ...findings, masked_email, consent: true })),
  preferences: (change: Partial<Workspace['preferences']>) => data<Workspace>(client.patch('/preferences', change)),
  action: (id: string, status: Action['status']) => data<Workspace>(client.patch(`/actions/${id}`, { status })),
  addRequests: (items: NewRequest[], session_id: string | null) =>
    data<{ results: AddResult[]; workspace: Workspace }>(client.post('/requests', { items, session_id, consent: true })),
  updateRequest: (id: string, change: { status?: string; follow_up_on?: string; clear_follow_up?: boolean; evidence?: string; notes?: string }) =>
    data<Workspace>(client.patch(`/requests/${id}`, change)),
  export: () => data<Workspace>(client.get('/export')),
  async erase() {
    await client.delete('/workspace');
    forgetKey();
  },
};

export const maskEmail = (email: string) => {
  const [local, domain] = email.trim().toLowerCase().split('@');
  return domain ? `${local.slice(0, 2)}***@${domain}` : '';
};

/** What to file with a provider, given what was exposed. */
export function requestFor(provider: Provider, categories: string[], region: Region, target = ''): NewRequest {
  const request_type =
    provider.kind === 'search' ? 'delisting'
    : provider.id === 'california_drop' ? 'ccpa_deletion'
    : provider.id === 'site_account_deletion' ? 'account_deletion'
    : provider.id === 'data_deletion_request' ? (region === 'EU' || region === 'UK' ? 'gdpr_erasure' : region === 'US-CA' ? 'ccpa_deletion' : 'data_deletion')
    : 'opt_out';
  return { provider_id: provider.id, request_type, data_category: categories.find((c) => provider.categories.includes(c)) ?? 'email', target };
}

/** Breach names that look like a website address can be offered for account deletion. */
export const sitesOf = (breaches: { name: string }[]) => [...new Set(breaches.map((b) => b.name).filter((n) => /^[a-z0-9-]+([.][a-z0-9-]+)+$/i.test(n)))].slice(0, 10);
