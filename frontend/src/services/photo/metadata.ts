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
  /** A date in the file that is not stated to be the capture time. */
  saved?: string;
  offset?: string;
  camera?: string;
  lens?: string;
  software?: string;
  settings?: string;
  altitude?: string;
  owner?: string;
  serial?: string;
  /** Every tag that was read, as text. */
  raw: string;
}

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** Where `needle` starts at or after `from`, or -1. */
function find(bytes: Uint8Array, needle: string, from = 0, to = bytes.length): number {
  const first = needle.charCodeAt(0);
  for (let at = bytes.indexOf(first, from); at !== -1 && at + needle.length <= to; at = bytes.indexOf(first, at + 1)) {
    let i = 1;
    while (i < needle.length && bytes[at + i] === needle.charCodeAt(i)) i += 1;
    if (i === needle.length) return at;
  }
  return -1;
}

/** The kind and size come from the bytes, never from the file name, and are known before the picture is decoded. */
export function identify(bytes: Uint8Array): { type: 'jpeg' | 'png' | 'webp' | 'heic'; width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 30 && text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP') {
    const kind = text(bytes, 12, 16);
    const u24 = (at: number) => view.getUint16(at, true) + bytes[at + 2] * 65536;
    if (kind === 'VP8X') return { type: 'webp', width: u24(24) + 1, height: u24(27) + 1 };
    if (kind === 'VP8 ') return { type: 'webp', width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (kind !== 'VP8L') return null;
    const bits = view.getUint32(21, true);
    return { type: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (bytes.length > 24 && text(bytes, 4, 8) === 'ftyp') {
    const brands = text(bytes, 8, Math.min(bytes.length, view.getUint32(0), 200));
    if (!/hei[cxms]|hev[cxms]/.test(brands)) return null;
    // the picture may be made of tiles, each with its own size: the whole picture is the largest one
    let width = 0;
    let height = 0;
    const end = Math.min(bytes.length - 16, 1_000_000);
    for (let at = find(bytes, 'ispe', 0, end); at !== -1; at = find(bytes, 'ispe', at + 4, end)) {
      const [w, h] = [view.getUint32(at + 8), view.getUint32(at + 12)];
      if (w * h > width * height) [width, height] = [w, h];
    }
    return { type: 'heic', width, height };
  }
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

/**
 * WebP and HEIC keep the same EXIF and XMP blocks as JPEG in a different wrapper. They are moved into an empty JPEG, so one
 * well-tested path reads them all. (The parser's own HEIC reader can loop for ever on a damaged file.)
 */
function asJpeg(bytes: Uint8Array, type: 'webp' | 'heic'): { jpeg: ArrayBuffer; lost: boolean } {
  const ROOM = 65_000; // a JPEG block holds 64 KB; the tags come first and an embedded thumbnail last
  let exif: Uint8Array | undefined;
  let xmp: Uint8Array | undefined;
  let lost = false;
  const isTiff = (at: number) => ['II*\0', 'MM\0*'].includes(text(bytes, at, at + 4));
  if (type === 'webp') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let at = 12; at + 8 <= bytes.length; ) {
      const size = view.getUint32(at + 4, true);
      const name = text(bytes, at, at + 4);
      const from = at + 8;
      if (name === 'EXIF') {
        const start = isTiff(from) ? from : from + 6; // some programs keep JPEG's "Exif" heading
        if (isTiff(start)) exif = bytes.subarray(start, from + size);
        else lost = true;
      }
      if (name === 'XMP ') xmp = bytes.subarray(from, from + size);
      at = from + size + (size % 2);
    }
  } else {
    let named = false;
    for (let at = find(bytes, 'Exif'); at !== -1 && !exif; at = find(bytes, 'Exif', at + 4)) {
      named = true;
      if (isTiff(at + 6)) exif = bytes.subarray(at + 6);
    }
    lost = named && !exif;
    const from = find(bytes, '<x:xmpmeta');
    const to = from === -1 ? -1 : find(bytes, '</x:xmpmeta>', from);
    if (to !== -1) xmp = bytes.subarray(from, to + 12);
  }
  const block = (heading: string, body?: Uint8Array) => {
    if (!body) return [];
    const kept = body.subarray(0, ROOM);
    const size = 2 + heading.length + kept.length;
    return [0xff, 0xe1, size >> 8, size & 255, ...Array.from(heading, (c) => c.charCodeAt(0)), ...kept];
  };
  const jpeg = new Uint8Array([0xff, 0xd8, ...block('Exif\0\0', exif), ...block('http://ns.adobe.com/xap/1.0/\0', xmp), 0xff, 0xd9]);
  return { jpeg: jpeg.buffer, lost };
}

/** One GPS number. The direction must be stated: without it the place could be on the wrong side of the world. */
function axis(value: unknown, ref: unknown, limit: number, refs: [string, string]): number | null {
  let parts = value;
  let side = ref;
  if (typeof value === 'string') {
    // XMP writes "27,42.3N" or "27,42,18N"
    const match = /^(\d{1,3}),(\d{1,2}(?:\.\d+)?)(?:,(\d{1,2}(?:\.\d+)?))?([NSEW])$/.exec(value.trim());
    if (!match) return null;
    parts = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
    side = match[4];
  }
  if (!parts || typeof parts !== 'object') return null;
  const numbers = Array.from(parts as ArrayLike<unknown>);
  // some phones write 27° 42.27' and leave the seconds as 0/0
  if (numbers.length === 3 && Number.isNaN(numbers[2]) && typeof numbers[1] === 'number' && numbers[1] % 1) numbers[2] = 0;
  if (numbers.length !== 3 || !numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  const [degrees, minutes, seconds] = numbers;
  const direction = typeof side === 'string' ? /^([NSEW])(ORTH|OUTH|AST|EST)?$/.exec(side.replace(/\0/g, '').trim().toUpperCase())?.[1] : undefined;
  if (!direction || !refs.includes(direction) || minutes >= 60 || seconds > 60) return null; // 60 is what 59.999 is rounded to
  const total = degrees + minutes / 60 + seconds / 3600;
  return total <= limit ? total * (direction === refs[1] ? -1 : 1) : null;
}

const words = (value: unknown) => (typeof value === 'string' && value.replace(/\0/g, '').trim() ? value.replace(/\0/g, '').trim().slice(0, 200) : undefined);

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);
const tidy = (value: number) => String(Math.round(value * 10) / 10);

function settings(exif: Values): string | undefined {
  const [time, stop, iso, focal] = [exif.ExposureTime, exif.FNumber, exif.ISO, exif.FocalLength].map(number);
  const parts = [time && (time < 0.3 ? `1/${Math.round(1 / time)} s` : `${tidy(time)} s`), stop && `f/${tidy(stop)}`, iso && `ISO ${iso}`, focal && `${tidy(focal)} mm`];
  return parts.filter(Boolean).join(', ') || undefined;
}

export async function readTags(file: ArrayBuffer): Promise<Tags> {
  const kind = identify(new Uint8Array(file))?.type;
  const moved = kind === 'webp' || kind === 'heic' ? asJpeg(new Uint8Array(file), kind) : null;
  const bytes = moved?.jpeg ?? file;
  let found: Record<string, Values> = {};
  let broken = moved?.lost ?? false;
  try {
    const { errors, ...groups } = ((await parse(bytes, { tiff: true, xmp: true, iptc: true, ihdr: false, mergeOutput: false, reviveValues: false, translateValues: false })) ?? {}) as Record<string, Values>;
    found = groups;
    broken ||= Boolean(errors) && !Object.keys(groups).length;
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
  const day = (value: unknown) => words(value)?.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
  const taken = day(exif.DateTimeOriginal);
  const height = number(gps.GPSAltitude);
  const below = ArrayBuffer.isView(gps.GPSAltitudeRef) ? (gps.GPSAltitudeRef as Uint8Array)[0] === 1 : gps.GPSAltitudeRef === 1;
  return {
    gps: coordinates ? 'found' : broken ? 'unreadable' : 'none',
    coordinates,
    incomplete: !coordinates && [gps, exif].some((from) => 'GPSLatitude' in from || 'GPSLongitude' in from),
    places: [...new Set(named.filter((name): name is string => Boolean(name)))],
    taken,
    saved: taken ? undefined : (day(exif.CreateDate) ?? day(ifd0.ModifyDate)),
    offset: words(exif.OffsetTimeOriginal),
    camera: [words(ifd0.Make), words(ifd0.Model)].filter(Boolean).join(' ') || undefined,
    lens: words(exif.LensModel),
    software: words(ifd0.Software),
    settings: settings(exif),
    altitude: height === undefined ? undefined : `${below ? '-' : ''}${Math.round(height)} m`,
    owner: words(exif.OwnerName) ?? words(ifd0.Artist) ?? words(ifd0.Copyright),
    serial: words(exif.SerialNumber),
    raw: Object.keys(found).length ? JSON.stringify(found, (_, value) => (ArrayBuffer.isView(value) ? '[binary data]' : value), 2).slice(0, MAX_TAG_TEXT) : '',
  };
}

export const mapLink = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
