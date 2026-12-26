/**
 * Finds and reads words in a photo, such as a shop sign, with two PaddleOCR models. Plain arithmetic on pixels, so the same
 * code runs in the worker and in tests. The steps around the models follow PaddleOCR's own (DB text finder, CTC reader).
 */
import type { InferenceSession, Tensor } from 'onnxruntime-web';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Words {
  /** Lines the model was reasonably sure of, top to bottom. */
  lines: string[];
  /** Known place names among them, such as "Kathmandu, Nepal". */
  places: string[];
}
interface Box {
  cx: number;
  cy: number;
  /** Along the text, across it, and the slope of the text. */
  w: number;
  h: number;
  angle: number;
}
type NewTensor = new (type: 'float32', data: Float32Array, dims: number[]) => Tensor;

const INK = 0.3;
const SURE_BOX = 0.5;
const GROW = 1.6; // the finder marks a shrunken core of each line
const SURE_TEXT = 0.6;
const MAX_LINES = 40;

/** Groups of marked pixels, each as a box that may be tilted. */
export function boxes(map: ArrayLike<number>, width: number, height: number): Box[] {
  const seen = new Uint8Array(width * height);
  const found: Box[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || map[start] <= INK) continue;
    seen[start] = 1;
    const group = [start];
    let [sx, sy, total] = [0, 0, 0];
    for (let i = 0; i < group.length; i++) {
      const at = group[i];
      const x = at % width;
      const y = (at - x) / width;
      sx += x;
      sy += y;
      total += map[at];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = at + dy * width + dx;
          if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height || seen[next] || map[next] <= INK) continue;
          seen[next] = 1;
          group.push(next);
        }
      }
    }
    const n = group.length;
    if (n < 12 || total / n < SURE_BOX) continue;
    const [mx, my] = [sx / n, sy / n];
    let [xx, xy, yy] = [0, 0, 0];
    for (const at of group) {
      const dx = (at % width) - mx;
      const dy = Math.floor(at / width) - my;
      xx += dx * dx;
      xy += dx * dy;
      yy += dy * dy;
    }
    let angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    if (Math.abs(angle) > Math.PI / 4) angle = 0; // upright text is read as it stands
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const at of group) {
      const dx = (at % width) - mx;
      const dy = Math.floor(at / width) - my;
      const u = dx * cos + dy * sin;
      const v = dy * cos - dx * sin;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    if (Math.min(w, h) < 3) continue;
    const grow = (w * h * GROW) / (2 * (w + h));
    const [u, v] = [(left + right) / 2, (top + bottom) / 2];
    found.push({ cx: mx + u * cos - v * sin + 0.5, cy: my + u * sin + v * cos + 0.5, w: w + 2 * grow, h: h + 2 * grow, angle });
  }
  return found.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MAX_LINES).sort((a, b) => a.cy - b.cy);
}

/** The models want blue, green, red. */
function toInput({ data, width, height }: Pixels, mean: number[], spread: number[]) {
  const size = width * height;
  const input = new Float32Array(3 * size);
  for (let c = 0; c < 3; c++) for (let i = 0; i < size; i++) input[c * size + i] = (data[i * 4 + 2 - c] / 255 - mean[c]) / spread[c];
  return input;
}

/** One line of text cut out, straightened and made 48 pixels high. Shrinking averages, so thin strokes survive. */
function cut(from: Pixels, box: Box, scale: number): Pixels {
  const height = 48;
  const step = (box.h * scale) / height;
  const width = Math.max(8, Math.min(1600, Math.round((box.w / box.h) * height)));
  const data = new Uint8ClampedArray(width * height * 4);
  const [cos, sin] = [Math.cos(box.angle), Math.sin(box.angle)];
  const n = Math.min(4, Math.max(1, Math.ceil(step)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const u = (x + (i + 0.5) / n - width / 2) * step;
          const v = (y + (j + 0.5) / n - height / 2) * step;
          const px = Math.min(from.width - 1.001, Math.max(0, box.cx * scale + u * cos - v * sin - 0.5));
          const py = Math.min(from.height - 1.001, Math.max(0, box.cy * scale + u * sin + v * cos - 0.5));
          const [x0, y0] = [Math.floor(px), Math.floor(py)];
          const [fx, fy] = [px - x0, py - y0];
          const at = (y0 * from.width + x0) * 4;
          const below = at + from.width * 4;
          for (let c = 0; c < 3; c++) {
            sum[c] += (from.data[at + c] * (1 - fx) + from.data[at + 4 + c] * fx) * (1 - fy) + (from.data[below + c] * (1 - fx) + from.data[below + 4 + c] * fx) * fy;
          }
        }
      }
      for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = sum[c] / (n * n);
    }
  }
  return { data, width, height };
}

/** The best letter at each step, with repeats and gaps dropped. */
function spell(scores: Float32Array, steps: number, letters: string[]): { text: string; score: number } {
  const kinds = scores.length / steps;
  let text = '';
  let total = 0;
  let count = 0;
  let last = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    for (let k = 1; k < kinds; k++) if (scores[t * kinds + k] > scores[t * kinds + best]) best = k;
    if (best && best !== last) {
      text += letters[best - 1] ?? ' '; // one past the list is a space
      total += scores[t * kinds + best];
      count += 1;
    }
    last = best;
  }
  return { text: text.trim(), score: count ? total / count : 0 };
}

export async function readLines(small: Pixels, large: Pixels, finder: InferenceSession, reader: InferenceSession, letters: string[], NewTensor: NewTensor): Promise<string[]> {
  const map = (await finder.run({ [finder.inputNames[0]]: new NewTensor('float32', toInput(small, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, small.height, small.width]) }))[finder.outputNames[0]];
  const lines: string[] = [];
  for (const box of boxes(map.data as Float32Array, small.width, small.height)) {
    const line = cut(large, box, large.width / small.width);
    // short lines get empty room on the right, as in training
    const width = Math.max(320, line.width);
    const input = new Float32Array(3 * 48 * width);
    const tight = toInput(line, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
    for (let c = 0; c < 3; c++) for (let y = 0; y < 48; y++) input.set(tight.subarray((c * 48 + y) * line.width, (c * 48 + y + 1) * line.width), (c * 48 + y) * width);
    const out = (await reader.run({ [reader.inputNames[0]]: new NewTensor('float32', input, [1, 3, 48, width]) }))[reader.outputNames[0]];
    const { text, score } = spell(out.data as Float32Array, out.dims[1], letters);
    if (score >= SURE_TEXT && /\p{L}{2}/u.test(text) && new Set(text).size > 2) lines.push(text.slice(0, 80));
  }
  return lines;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Towns whose names are everyday words on signs. */
const EVERYDAY = new Set(['nice', 'reading', 'mobile', 'split', 'orange', 'bath', 'male', 'most', 'same', 'sale', 'salt', 'hall', 'media', 'enterprise', 'independence', 'progress', 'union', 'garden', 'sandwich', 'police', 'best', 'date', 'man', 'bar', 'as', 'of']);

/** Known places written out in full in the text. Nothing is guessed from part of a name. */
export function placesIn(lines: string[], places: [string, string][], nepal: string[]): string[] {
  const text = ` ${lines.map(plain).join(' ')} `;
  const joined = lines.map((line) => plain(line).replace(/ /g, ''));
  const known = [...places.filter(([kind]) => kind === 'city' || kind === 'country' || kind === 'landmark').map(([, name]) => name), ...nepal.map((name) => `${name}, Nepal`)];
  const hits = known.filter((full) => {
    const name = plain(full.split(', ')[0]);
    if (name.length < 4 || EVERYDAY.has(name)) return false;
    const tight = name.replace(/ /g, '');
    return text.includes(` ${name} `) || (tight.length >= 7 && joined.some((line) => line.includes(tight))); // signs often leave no visible gap
  });
  // "Kathmandu, Nepal" already says Nepal
  return [...new Set(hits)].filter((name) => !hits.some((other) => other !== name && other.endsWith(`, ${name}`))).slice(0, 4);
}
