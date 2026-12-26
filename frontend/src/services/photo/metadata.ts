/** Reads what a photo file says about itself. Everything here runs on the device; nothing is sent anywhere. */
import { parse } from 'exifr/dist/full.esm.mjs';

export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_PIXELS = 64_000_000;
const MAX_TAG_TEXT = 20_000;

type Values = Record<string, unknown>;
export interface Tags {
  gps: 'found' | 'none' | 'unreadable';
  coordinates: { lat: number; lon: number; placeholder: boolean } | null;
  /** GPS tags are there, but a direction or number is missing or impossible. */
  incomplete: boolean;
  /** Place names typed into the file, such as a city. */
  places: string[];
  taken?: string;
  offset?: string;
  camera?: string;
  lens?: string;
  software?: string;
  /** Every tag that was read, as text. */
  raw: string;
}

/** The kind and size come from the bytes, never from the file name, and are known before the picture is decoded. */
export function identify(bytes: Uint8Array): { type: 'jpeg' | 'png'; width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    return { type: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
  let at = 2;
  while (at + 9 < bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // the frame header (SOF) holds the size; C4, C8 and CC are other things
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { type: 'jpeg', width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    }
    if (marker === 0xda) break;
    at += 2 + view.getUint16(at + 2);
  }
  return { type: 'jpeg', width: 0, height: 0 };
}

/** One GPS number. The direction must be stated: without it the place could be on the wrong side of the world. */
function axis(value: unknown, ref: unknown, limit: number, refs: [string, string]): number | null {
  let parts = value;
  let side = ref;
  if (typeof value === 'string') {
    // XMP writes "27,42.3N" or "27,42,18N"
    const text = /^(\d{1,3}),(\d{1,2}(?:\.\d+)?)(?:,(\d{1,2}(?:\.\d+)?))?([NSEW])$/.exec(value.trim());
    if (!text) return null;
    parts = [Number(text[1]), Number(text[2]), Number(text[3] ?? 0)];
    side = text[4];
  }
  if (!parts || typeof parts !== 'object') return null;
  const numbers = Array.from(parts as ArrayLike<unknown>);
  if (numbers.length !== 3 || !numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  const [degrees, minutes, seconds] = numbers;
  if (typeof side !== 'string' || !refs.includes(side) || minutes >= 60 || seconds >= 60) return null;
  const total = degrees + minutes / 60 + seconds / 3600;
  return total <= limit ? total * (side === refs[1] ? -1 : 1) : null;
}

const words = (value: unknown) => (typeof value === 'string' && value.replace(/\0/g, '').trim() ? value.replace(/\0/g, '').trim().slice(0, 200) : undefined);

export async function readTags(bytes: ArrayBuffer): Promise<Tags> {
  let found: Record<string, Values> = {};
  let broken = false;
  try {
    const { errors, ...groups } = ((await parse(bytes, { tiff: true, xmp: true, iptc: true, ihdr: false, mergeOutput: false, reviveValues: false, translateValues: false })) ?? {}) as Record<string, Values>;
    found = groups;
    broken = Boolean(errors) && !Object.keys(groups).length;
  } catch {
    broken = true;
  }
  // The parser adds its own latitude and longitude even when the direction is missing, so they are not used or shown.
  const { latitude: _lat, longitude: _lon, ...gps } = found.gps ?? {};
  if (found.gps) found = { ...found, gps };
  const { ifd0 = {}, exif = {}, photoshop = {}, iptc = {} } = found;

  const pick = (from: Values) => {
    const lat = axis(from.GPSLatitude, from.GPSLatitudeRef, 90, ['N', 'S']);
    const lon = axis(from.GPSLongitude, from.GPSLongitudeRef, 180, ['E', 'W']);
    return lat === null || lon === null ? null : { lat, lon, placeholder: lat === 0 && lon === 0 };
  };
  const coordinates = pick(gps) ?? pick(exif);
  const named = [photoshop.City, photoshop.State, photoshop.Country, iptc.City, iptc.Sublocation, iptc.State, iptc.Country].map(words);
  return {
    gps: coordinates ? 'found' : broken ? 'unreadable' : 'none',
    coordinates,
    incomplete: !coordinates && [gps, exif].some((from) => 'GPSLatitude' in from || 'GPSLongitude' in from),
    places: [...new Set(named.filter((name): name is string => Boolean(name)))],
    taken: words(exif.DateTimeOriginal)?.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3'),
    offset: words(exif.OffsetTimeOriginal),
    camera: [words(ifd0.Make), words(ifd0.Model)].filter(Boolean).join(' ') || undefined,
    lens: words(exif.LensModel),
    software: words(ifd0.Software),
    raw: Object.keys(found).length ? JSON.stringify(found, (_, value) => (ArrayBuffer.isView(value) ? '[binary data]' : value), 2).slice(0, MAX_TAG_TEXT) : '',
  };
}

export const mapLink = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
