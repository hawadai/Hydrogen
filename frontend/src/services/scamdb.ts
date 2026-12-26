/**
 * scamdb.dev: a free public catalogue of known scams (data CC BY 4.0). Called straight from the
 * visitor's browser, because its free limit is counted per address. Send it redacted text only.
 */
export interface ScamDbAnswer {
  state: 'scam' | 'suspicious' | 'not_recognised' | 'limit' | 'unavailable';
  signs: string[];
  matches: { name: string; page: string }[];
}

export async function compareWithScamDb(text: string): Promise<ScamDbAnswer> {
  const failed = (state: 'limit' | 'unavailable'): ScamDbAnswer => ({ state, signs: [], matches: [] });
  try {
    const response = await fetch('https://scamdb.dev/v1/isitascam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 5000), lang: 'en' }),
      credentials: 'omit',
      signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 429) return failed('limit');
    if (!response.ok) return failed('unavailable');
    const data = (await response.json()) as { verdict?: unknown; signals?: { label?: unknown }[]; matches?: { name?: unknown; page?: unknown }[] };
    const state = data.verdict === 'scam' || data.verdict === 'suspicious' ? data.verdict : 'not_recognised';
    return {
      state,
      signs: (data.signals ?? []).map((s) => String(s.label ?? '')).filter(Boolean).slice(0, 6),
      // Only links back to the catalogue itself are shown.
      matches: (data.matches ?? [])
        .map((m) => ({ name: String(m.name ?? ''), page: String(m.page ?? '') }))
        .filter((m) => m.name && m.page.startsWith('https://scamdb.dev/'))
        .slice(0, 3),
    };
  } catch {
    return failed('unavailable');
  }
}
