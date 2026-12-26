// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identify, mapLink, readTags } from '../src/services/photo/metadata.ts';
import { guessPlace } from '../src/services/photo/rank.ts';
import { boxes, placesIn } from '../src/services/photo/words.ts';

type Triple = [number, number, number];
/** A tiny JPEG (header only) whose EXIF block holds just the GPS tags given. */
function jpeg(gps?: { lat?: Triple; latRef?: string; lon?: Triple; lonRef?: string }, spoil = false) {
  const parts = [Buffer.from([0xff, 0xd8])];
  if (gps) {
    const tags: { id: number; type: number; value: string | Triple }[] = [];
    if (gps.latRef) tags.push({ id: 1, type: 2, value: gps.latRef });
    if (gps.lat) tags.push({ id: 2, type: 5, value: gps.lat });
    if (gps.lonRef) tags.push({ id: 3, type: 2, value: gps.lonRef });
    if (gps.lon) tags.push({ id: 4, type: 5, value: gps.lon });
    const tiff = Buffer.alloc(26 + 2 + tags.length * 12 + 4 + 48);
    tiff.write('II*\0', 0, 'latin1');
    tiff.writeUInt32LE(8, 4);
    tiff.writeUInt16LE(1, 8); // one tag: where the GPS block is
    tiff.writeUInt16LE(0x8825, 10);
    tiff.writeUInt16LE(4, 12);
    tiff.writeUInt32LE(1, 14);
    tiff.writeUInt32LE(26, 18);
    tiff.writeUInt16LE(tags.length, 26);
    let data = 28 + tags.length * 12 + 4;
    tags.forEach(({ id, type, value }, i) => {
      const at = 28 + i * 12;
      tiff.writeUInt16LE(id, at);
      tiff.writeUInt16LE(type, at + 2);
      tiff.writeUInt32LE(type === 2 ? 2 : 3, at + 4);
      if (typeof value === 'string') return void tiff.write(value, at + 8, 'latin1');
      tiff.writeUInt32LE(data, at + 8);
      for (const n of value) {
        tiff.writeUInt32LE(Math.round(n * 100), data);
        tiff.writeUInt32LE(100, data + 4);
        data += 8;
      }
    });
    if (spoil) tiff.writeUInt32LE(0xffffffff, 4);
    const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
    parts.push(Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body);
  }
  parts.push(Buffer.from([0xff, 0xc0, 0, 11, 8, 1, 0x2c, 1, 0x90, 1, 1, 0x11, 0]), Buffer.from([0xff, 0xd9]));
  const all = Buffer.concat(parts);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}
const kathmandu = { lat: [27, 42, 18] as Triple, latRef: 'N', lon: [85, 18, 27] as Triple, lonRef: 'E' };

test('reads GPS, with south and west as negative', async () => {
  const north = await readTags(jpeg(kathmandu));
  assert.equal(north.gps, 'found');
  assert.ok(Math.abs(north.coordinates!.lat - 27.705) < 1e-9);
  const south = await readTags(jpeg({ lat: [33, 30, 0], latRef: 'S', lon: [70, 15, 0], lonRef: 'W' }));
  assert.deepEqual(south.coordinates, { lat: -33.5, lon: -70.25, placeholder: false });
});

test('shows no place without a hemisphere, and does not list the guess the parser makes', async () => {
  const tags = await readTags(jpeg({ ...kathmandu, latRef: undefined }));
  assert.equal(tags.gps, 'none');
  assert.equal(tags.coordinates, null);
  assert.equal(tags.incomplete, true);
  assert.ok(!/"latitude"/.test(tags.raw));
});

test('reads the same details from WebP and HEIC, and says when a block is lost', async () => {
  const source = Buffer.from(jpeg(kathmandu));
  const tiff = source.subarray(12, 12 + source.readUInt16BE(4) - 8);
  const own = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
  const chunk = (name: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.write(name, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
  };
  const riff = Buffer.concat([Buffer.from('WEBP'), chunk('VP8X', Buffer.from([8, 0, 0, 0, 0x8f, 1, 0, 0x2b, 1, 0])), chunk('EXIF', tiff)]);
  const webp = own(chunk('RIFF', riff));
  assert.deepEqual(identify(new Uint8Array(webp)), { type: 'webp', width: 400, height: 300 });
  assert.ok(Math.abs((await readTags(webp)).coordinates!.lat - 27.705) < 1e-9);

  const start = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic\0\0\0\x14ispe\0\0\0\0\0\0\x01\x90\0\0\x01\x2c..infe..Exif\0..mdat', 'latin1');
  const heic = own(Buffer.concat([start, Buffer.from('\0\0\0\x06Exif\0\0', 'latin1'), tiff, Buffer.alloc(90_000, 7)]));
  assert.deepEqual(identify(new Uint8Array(heic)), { type: 'heic', width: 400, height: 300 });
  assert.ok(Math.abs((await readTags(heic)).coordinates!.lon - 85.3075) < 1e-9);
  assert.equal((await readTags(own(start))).gps, 'unreadable');
});

test('accepts the ways phones write a direction and rounded seconds', async () => {
  assert.ok((await readTags(jpeg({ ...kathmandu, latRef: 'n', lonRef: 'e' }))).coordinates);
  assert.ok((await readTags(jpeg({ ...kathmandu, lat: [27, 42, 60] }))).coordinates);
  assert.equal((await readTags(jpeg({ ...kathmandu, latRef: 'E' }))).coordinates, null);
});

test('refuses impossible numbers and marks 0, 0', async () => {
  assert.equal((await readTags(jpeg({ ...kathmandu, lat: [97, 0, 0] }))).coordinates, null);
  assert.equal((await readTags(jpeg({ ...kathmandu, lat: [27, 75, 0] }))).coordinates, null);
  assert.equal((await readTags(jpeg({ lat: [0, 0, 0], latRef: 'N', lon: [0, 0, 0], lonRef: 'E' }))).coordinates?.placeholder, true);
});

test('tells no metadata from damaged metadata', async () => {
  assert.equal((await readTags(jpeg())).gps, 'none');
  assert.equal((await readTags(jpeg(kathmandu, true))).gps, 'unreadable');
});

test('knows a file by its bytes', () => {
  assert.deepEqual(identify(new Uint8Array(jpeg())), { type: 'jpeg', width: 400, height: 300 });
  assert.equal(identify(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(identify(Buffer.from('\0\0\0\x18ftypavif\0\0\0\0mif1avif\0\0\0\0\0\0\0\0', 'latin1')), null);
  assert.equal(identify(new Uint8Array([0xff, 0xd8])), null);
});

test('finds only place names that are written out', () => {
  const known: [string, string][] = [['city', 'Kathmandu, Nepal'], ['city', 'Nice, France'], ['city', 'Lima, Peru'], ['country', 'Nepal'], ['scene', 'a beach']];
  assert.deepEqual(placesIn(['SALO', 'DE', 'KATHmANDU'], known, []), ['Kathmandu, Nepal']);
  assert.deepEqual(placesIn(['HOTELKATHMANDU', 'NEPAL'], known, []), ['Kathmandu, Nepal']);
  assert.deepEqual(placesIn(['HOTELPOKHARAVIEW'], known, ['Pokhara']), ['Pokhara, Nepal']);
  assert.deepEqual(placesIn(['NICE SALE', 'Climate', 'a beach'], known, ['Pokhara']), []);
});

test('boxes one line of text', () => {
  const map = new Float32Array(100 * 40);
  for (let y = 15; y < 25; y++) map.fill(0.9, y * 100 + 20, y * 100 + 80);
  const [box, ...rest] = boxes(map, 100, 40);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(box.cx - 50) < 1 && Math.abs(box.cy - 20) < 1 && box.w > 60 && box.h > 10 && Math.abs(box.angle) < 0.01);
});

test('encodes map searches', () => {
  assert.equal(mapLink('A&b=1, Paris'), 'https://www.google.com/maps/search/?api=1&query=A%26b%3D1%2C%20Paris');
});

const places: [string, string][] = [
  ['landmark', 'Eiffel Tower, Paris, France'], ['landmark', 'Tokyo Tower, Tokyo, Japan'], ['city', 'Paris, France'], ['city', 'Tokyo, Japan'],
  ['country', 'France'], ['country', 'Japan'], ['scene', 'a famous monument'], ['scene', 'a beach'], ['other', 'a single solid color'], ['other', 'food'],
];
test('names a place only when both views clearly agree', () => {
  const clear = [0.31, 0.25, 0.28, 0.22, 0.25, 0.21, 0.26, 0.2, 0.2, 0.18];
  assert.equal(guessPlace(places, clear, clear).best?.name, 'Eiffel Tower, Paris, France');
  const unlike = clear.with(8, 0.3); // looks more like a plain colour than a scene
  assert.equal(guessPlace(places, unlike, unlike).best, null);
  const weak = clear.map((n) => n - 0.06);
  assert.equal(guessPlace(places, weak, weak).best, null);
  assert.equal(guessPlace(places, [0.33, 0.25, 0.25, 0.25, 0.2, 0.2, 0.26, 0.2, 0.2, 0.18], [0.27, 0.3, 0.25, 0.25, 0.2, 0.2, 0.26, 0.2, 0.2, 0.18]).best, null);
});
