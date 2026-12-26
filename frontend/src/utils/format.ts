/** Dates are shown in Nepal time whatever the visitor's own time zone is. */
import { currentLang } from '../services/api';

const locale = () => (currentLang() === 'ne' ? 'ne-NP' : 'en-GB');
const zone = 'Asia/Kathmandu';

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export const dateOnly = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** For chart buckets, which are already Nepal calendar dates ("2026-12-01", "2026-12" or "2026"). */
export function bucketLabel(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  if (!month) return key;
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', month: 'short', ...(day ? { day: 'numeric' } : { year: '2-digit' }) })
    .format(Date.UTC(year, month - 1, day || 1));
}

export const number = (value: number) => new Intl.NumberFormat(locale()).format(value);
export const rupees = (value: number) => `${currentLang() === 'ne' ? 'रु' : 'Rs'} ${new Intl.NumberFormat(currentLang() === 'ne' ? 'ne-NP' : 'en-IN').format(value)}`;
export const percent = (value: number) => `${value > 0 ? '+' : ''}${number(value)}%`;
