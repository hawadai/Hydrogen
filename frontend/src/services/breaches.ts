/**
 * Breach data. XposedOrNot and Have I Been Pwned are called straight from the visitor's browser. The
 * other email sources refuse browser calls, so those go through our server, which stores nothing.
 */
import axios from 'axios';
import { checkUsed, planHeaders } from './plans';

export interface EmailBreach {
  name: string;
  domain: string;
  year: string;
  records: number;
  data: string[];
}

export interface SiteBreach {
  name: string;
  title: string;
  domain: string;
  date: string;
  added: string;
  accounts: number;
  data: string[];
}

export class RateLimited extends Error {}
/** Today's checks are used up. */
export class NoChecksLeft extends Error {}

export const SERVER_SOURCES = ['leakcheck', 'orelys', 'projectdiscovery', 'infosearch'] as const;
export const EMAIL_SOURCES = ['xposedornot', ...SERVER_SOURCES] as const;
export type EmailSource = (typeof EMAIL_SOURCES)[number];

export interface LeakRow {
  name: string;
  domain?: string;
  date: string;
  data?: string[];
  unverified?: boolean;
  details?: string;
}

export interface SourceResult {
  rows: LeakRow[];
  /** Exposure reported without naming a site. */
  flagged?: boolean;
  /** Sensitive breaches counted but not named. */
  hidden?: number;
  /** Data types across all matches, not tied to one site. */
  fields?: string[];
  pastes?: number;
  skipped?: boolean;
  /** On the free plan: how many places were found, without naming them, and which kinds of data. */
  locked?: number;
  kinds?: string[];
}

export interface Ticket {
  ticket: string;
  /** The plan shows which sites leaked the data. */
  full: boolean;
  /** Seconds before a free check starts. */
  wait: number;
}

const base = `${import.meta.env.VITE_API_URL ?? ''}/api/breach`;

/** Counts one check, however many sources are then asked. */
export async function startCheck(email: string): Promise<Ticket> {
  try {
    return (await axios.post<Ticket>(`${base}/start`, { email }, { headers: planHeaders(), timeout: 30_000 })).data;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : 0;
    if (status === 402) throw new NoChecksLeft();
    if (status === 429) throw new RateLimited();
    throw error;
  } finally {
    checkUsed();
  }
}

export async function lookupSource(source: EmailSource, email: string, { ticket, full }: Ticket): Promise<SourceResult> {
  if (source === 'xposedornot') {
    const { breaches, pastes } = await emailBreaches(email);
    if (!full) return { pastes, rows: [], locked: breaches.length, kinds: [...new Set(breaches.flatMap((b) => b.data))] };
    return { pastes, rows: breaches.map((b) => ({ name: b.name, domain: b.domain, date: b.year, data: b.data })) };
  }
  const response = await fetch(`${base}/${source}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, ticket }),
    signal: AbortSignal.timeout(65_000),
    referrerPolicy: 'no-referrer',
  });
  if (response.status === 429) throw new RateLimited();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export interface LeakGroup {
  key: string;
  latest: string;
  rows: (LeakRow & { source: EmailSource })[];
}

/** The same breach is often reported by several sources: put them together by site. */
export function groupBySite(results: { source: EmailSource; rows: LeakRow[] }[]): LeakGroup[] {
  const groups = new Map<string, LeakGroup>();
  for (const { source, rows } of results) {
    for (const row of rows) {
      const domain = (row.domain ?? '').trim();
      const key = (domain.includes('.') ? domain : row.name).toLowerCase().trim().replace(/^www[.]/, '');
      const group = groups.get(key) ?? { key, latest: '', rows: [] };
      groups.set(key, group);
      group.rows.push({ ...row, source });
      if (row.date > group.latest) group.latest = row.date;
    }
  }
  // A source that names a company without its address ("Adobe") belongs with "adobe.com".
  for (const [key, group] of groups) {
    const site = !key.includes('.') && groups.get(`${key}.com`);
    if (!site) continue;
    site.rows.push(...group.rows);
    if (group.latest > site.latest) site.latest = group.latest;
    groups.delete(key);
  }
  return [...groups.values()].sort((a, b) => b.latest.localeCompare(a.latest) || a.key.localeCompare(b.key));
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000), referrerPolicy: 'no-referrer' });
  if (response.status === 429) throw new RateLimited();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

interface XonResponse {
  ExposedBreaches: {
    breaches_details?: { breach?: string; domain?: string; xposed_date?: string; xposed_records?: number; xposed_data?: string }[];
  } | null;
  PastesSummary?: { cnt?: number } | null;
}

export async function emailBreaches(email: string): Promise<{ breaches: EmailBreach[]; pastes: number }> {
  const data = (await getJson(`https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`)) as XonResponse;
  // An unexpected reply must never be shown as "not found".
  if (!data || typeof data !== 'object' || !('ExposedBreaches' in data)) throw new Error('unexpected reply');
  const breaches = (data.ExposedBreaches?.breaches_details ?? [])
    .map((b) => ({
      name: String(b.breach ?? ''),
      domain: String(b.domain ?? ''),
      year: String(b.xposed_date ?? ''),
      records: Number(b.xposed_records) || 0,
      data: String(b.xposed_data ?? '').split(';').filter(Boolean),
    }))
    .sort((a, b) => b.year.localeCompare(a.year) || b.records - a.records);
  return { breaches, pastes: Number(data.PastesSummary?.cnt) || 0 };
}

interface HibpBreach {
  Name: string;
  Title: string;
  Domain: string;
  BreachDate: string;
  AddedDate: string;
  PwnCount: number;
  DataClasses: string[];
  IsFabricated: boolean;
  IsSpamList: boolean;
  IsRetired: boolean;
}

let catalogue: Promise<SiteBreach[]> | null = null;

/** Every breach Have I Been Pwned lists, newest addition first. Loaded once per visit. */
export function siteBreaches(): Promise<SiteBreach[]> {
  catalogue ??= getJson('https://haveibeenpwned.com/api/v3/breaches')
    .then((data) =>
      (data as HibpBreach[])
        .filter((b) => !b.IsFabricated && !b.IsSpamList && !b.IsRetired)
        .map((b) => ({ name: b.Name, title: b.Title, domain: b.Domain, date: b.BreachDate, added: b.AddedDate, accounts: b.PwnCount, data: b.DataClasses ?? [] }))
        .sort((a, b) => b.added.localeCompare(a.added)),
    )
    .catch((error: unknown) => {
      catalogue = null; // allow another try
      throw error;
    });
  return catalogue;
}
