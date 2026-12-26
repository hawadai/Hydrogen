/**
 * Puts the 89 MB picture model for the Photo Privacy Scanner into public/, in small parts the browser can cache.
 * It is too big for Git and for a Vercel upload, so it runs before every build and does nothing when the parts exist.
 * From a file you already have: node scripts/photo-model.mjs path/to/vision_model_quantized.onnx
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const model = JSON.parse(readFileSync(`${root}/src/services/photo/clip-model.json`, 'utf8'));
const folder = `${root}/public/${model.folder}`;
const saved = `${root}/node_modules/.cache/photo-ai/${model.sha256}.onnx`; // Vercel keeps node_modules between builds
const count = Math.ceil(model.bytes / model.partBytes);

const size = existsSync(folder) ? readdirSync(folder).reduce((sum, name) => sum + statSync(`${folder}/${name}`).size, 0) : 0;
if (size === model.bytes) {
  console.log('Photo model: already in place');
} else {
  const local = process.argv[2] ?? (existsSync(saved) ? saved : null);
  console.log(`Photo model: ${local ? `reading ${local}` : 'downloading 89 MB'}`);
  let bytes;
  if (local) {
    bytes = readFileSync(local);
  } else {
    const answer = await fetch(model.source, { signal: AbortSignal.timeout(300_000) });
    if (!answer.ok) throw new Error(`Photo model: the download answered ${answer.status}`);
    bytes = Buffer.from(await answer.arrayBuffer());
  }
  if (createHash('sha256').update(bytes).digest('hex') !== model.sha256) throw new Error('Photo model: this is not the expected file');
  if (!local) {
    mkdirSync(`${root}/node_modules/.cache/photo-ai`, { recursive: true });
    writeFileSync(saved, bytes);
  }
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (let i = 0; i < count; i++) writeFileSync(`${folder}/${i}.bin`, bytes.subarray(i * model.partBytes, (i + 1) * model.partBytes));
  console.log(`Photo model: ${count} parts ready`);
}
