/**
 * Public breach data. These calls go straight from the visitor's browser to the source, so CyberSaathi
 * never receives the email address, and each visitor uses their own share of the source's rate limit.
 */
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
