import type { RiskLevel, ScanResult, ScanType } from '../types/api';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the app keeps working without it */
  }
}

/** Whether the box "check with online security services" starts ticked. */
export const ONLINE_KEY = 'cs.online';
export const askOnline = () => load<boolean>(ONLINE_KEY, true);

export const HISTORY_KEY = 'cs.history';

/** Only the outcome is kept: never the URL, message, number or file that was scanned. */
export interface HistoryItem {
  id: string;
  at: string;
  type: ScanType;
  level: RiskLevel;
  score: number | null;
  summary: string;
  signals: string[];
}

export const getHistory = () => load<HistoryItem[]>(HISTORY_KEY, []);
export const setHistory = (items: HistoryItem[]) => save(HISTORY_KEY, items.slice(0, 100));

export function addHistoryEntry(entry: Omit<HistoryItem, 'id' | 'at'>) {
  setHistory([{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), ...entry }, ...getHistory()]);
}

export function addHistory(result: ScanResult) {
  addHistoryEntry({
    type: result.scan_type,
    level: result.risk_level,
    score: result.risk_score,
    summary: result.summary,
    signals: result.indicators.map((i) => i.title),
  });
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
