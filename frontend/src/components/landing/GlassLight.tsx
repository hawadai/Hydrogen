/**
 * The two moving backgrounds. People choose between them in Settings.
 *
 * SoftGlow: large pools of colour drifting under a fine grain, on every page. It is bright behind the opening words of the
 * home page and calm everywhere else, so text stays readable.
 *
 * GlassLight, the home page's light in the "glass strips" style: coloured light moving behind ribbed glass. Every rib bends the light like a lens,
 * the ribs light up one after another when the page opens, and a soft glow follows the mouse.
 * It fades to the calm page background, and stops drawing, once the reader scrolls on. Without WebGL the CSS gradient
 * underneath stays; with reduced motion it is a still picture.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useApp } from '../../context/AppContext';
import { cx } from '../ui/primitives';

const RIB = 28; // px, the same as --rib in index.css
// drawn smaller and stretched: the light is soft, and phones have less to draw
const SCALE = { ribs: 0.6, glow: 0.14 };
const COLOURS = ['--mesh-base', '--mesh-1', '--mesh-2', '--mesh-3', '--mesh-4', '--mesh-deep', '--back-3', '--back-4', '--bg'];
type Style = keyof typeof SCALE;

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const RIBS = `
precision highp float;
uniform vec2 size;
uniform float rib, time, opened, shade;
uniform vec3 mouse; // x, y, strength
uniform vec3 colour[6];

float pool(vec2 p, vec2 at, vec2 radius) {
  vec2 d = (p - at) / radius;
  return exp(-dot(d, d) * 2.2);
}

void main() {
  float cell = floor(gl_FragCoord.x / rib);
  float f = fract(gl_FragCoord.x / rib) - 0.5;
  // each rib squeezes a wide strip of the picture behind it
  vec2 p = vec2((cell + 0.5 + f * 5.0) * rib, size.y - gl_FragCoord.y) / size;
  float t = time * 0.55;
  p += 0.045 * vec2(sin(p.y * 4.0 + t * 1.3), cos(p.x * 3.5 - t));

  vec3 c = colour[0];
  c = mix(c, colour[1], pool(p, vec2(0.60 + 0.09 * sin(t * 0.9), 0.02 + 0.05 * cos(t)), vec2(0.42, 0.58)));
  c = mix(c, colour[2], 0.9 * pool(p, vec2(0.62 + 0.10 * cos(t * 0.7), 0.40 + 0.09 * sin(t * 1.1)), vec2(0.40, 0.50)));
  c = mix(c, colour[3], pool(p, vec2(0.80 + 0.11 * sin(t * 0.8 + 1.0), 0.72 + 0.12 * cos(t * 0.6)), vec2(0.44, 0.50)));
  c = mix(c, colour[4], 0.85 * pool(p, vec2(1.02 + 0.06 * cos(t), 0.98 + 0.05 * sin(t * 0.8)), vec2(0.34, 0.38)));
  c = mix(c, colour[5], pool(p, vec2(0.02 + 0.05 * sin(t * 0.6), 0.52), vec2(0.46, 0.80)));

  float across = (cell + 0.5) * rib / size.x;
  vec2 m = (p - mouse.xy) * vec2(size.x / size.y, 1.0);
  c = mix(c, colour[3], 0.42 * mouse.z * exp(-dot(m, m) * 9.0));
  // now and then a glint passes from rib to rib
  float glint = (across - (mod(time, 7.0) / 7.0 * 2.4 - 0.4)) / 0.07;
  c = mix(c, colour[3], 0.22 * exp(-glint * glint));

  // white words need darker light behind them: the left side on wide screens, nearly all of a phone
  bool tall = size.y > size.x;
  c = mix(c, colour[5], shade * (1.0 - smoothstep(tall ? 0.85 : 0.42, tall ? 1.15 : 0.75, across)));

  c = mix(colour[5], c, smoothstep(0.0, 1.0, opened * 2.0 - (1.0 - across)));
  // a grain of noise hides the steps in the dark parts
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
  gl_FragColor = vec4(c, 1.0);
}`;

const GLOW = `
precision highp float;
uniform vec2 size;
uniform float time, opened, shade, calm;
uniform vec3 mouse; // x, y, strength
uniform vec3 colour[9];

float pool(vec2 p, vec2 at, vec2 radius) {
  vec2 d = (p - at) / radius;
  return exp(-dot(d, d) * 2.2);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float t = time * 0.5;
  // slow currents pull the pools out of shape
  vec2 q = p;
  q += 0.10 * vec2(sin(q.y * 3.1 + t), cos(q.x * 2.7 - t * 0.8));
  q += 0.05 * vec2(sin(q.y * 6.3 - t * 1.3 + q.x * 2.0), cos(q.x * 5.1 + t * 1.1));

  vec3 aqua = mix(colour[3], colour[6], calm);
  vec3 pale = mix(colour[4], colour[7], calm);
  vec3 c = colour[0];
  c = mix(c, colour[1], 0.95 * pool(q, vec2(0.84 + 0.10 * sin(t * 0.7), 0.10 + 0.08 * cos(t * 0.9)), vec2(0.50, 0.56)));
  c = mix(c, colour[2], pool(q, vec2(0.50 + 0.10 * cos(t * 0.6), 0.88 + 0.09 * sin(t * 0.8)), vec2(0.34, 0.50)));
  c = mix(c, aqua, pool(q, vec2(0.97 + 0.08 * sin(t * 0.8 + 1.0), 0.70 + 0.11 * cos(t * 0.7)), vec2(0.44, 0.62)));
  c = mix(c, pale, 0.9 * pool(q, vec2(1.05 + 0.05 * cos(t * 0.9), 0.78 + 0.08 * sin(t)), vec2(0.32, 0.46)));
  c = mix(c, colour[1], 0.7 * pool(q, vec2(0.00 + 0.05 * sin(t * 0.8), 1.10 + 0.04 * cos(t)), vec2(0.26, 0.24)));
  c = mix(c, colour[5], 0.85 * pool(q, vec2(0.10 + 0.05 * cos(t * 0.6), 0.46), vec2(0.42, 0.60)));

  vec2 m = (p - mouse.xy) * vec2(size.x / size.y, 1.0);
  c = mix(c, aqua, 0.30 * mouse.z * (1.0 - calm) * exp(-dot(m, m) * 7.0));

  // white words need darker light behind them: the left side on wide screens, nearly all of a phone
  bool tall = size.y > size.x;
  c = mix(c, colour[5], (tall ? min(1.0, shade * 1.4) : shade) * (1.0 - calm) * (1.0 - smoothstep(tall ? 0.96 : 0.42, tall ? 1.70 : 0.78, p.x)));
  // and the menu along the top needs a quieter strip
  c = mix(c, colour[8], (shade > 0.0 ? 0.62 : 0.35) * (1.0 - smoothstep(0.05, 0.24, p.y)));
  c = mix(c, colour[8], (shade > 0.0 ? 0.52 : 0.45) * calm);
  c = mix(colour[8], c, opened);
  gl_FragColor = vec4(c, 1.0);
}`;

function readColours() {
  const style = getComputedStyle(document.documentElement);
  return COLOURS.flatMap((name) => {
    const hex = parseInt(style.getPropertyValue(name).trim().slice(1), 16);
    return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  });
}

/** Draws until stopped. Returns null when the device cannot do it. */
function start(canvas: HTMLCanvasElement, look: Style, onFail: () => void) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, look === 'ribs' ? RIBS : GLOW]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [size, rib, time, opened, shade, mouse, colour, calm] = ['size', 'rib', 'time', 'opened', 'shade', 'mouse', 'colour', 'calm'].map(at);
  const scale = SCALE[look];
  // the glow moves on every page, so phones draw every second frame of it
  const rest = look === 'glow' && window.matchMedia('(pointer: coarse)').matches ? 25 : 0;

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0.8, y: 0.7, on: 0, toX: 0.8, toY: 0.7, toOn: 0 };
  let clock = 0;
  let last = 0;
  let frame = 0;
  let running = false;
  const quiet = { now: 0, to: 0 };

  const draw = () => {
    gl.uniform1f(time, clock);
    const k = still.matches ? 1 : Math.min(clock / 1.8, 1);
    gl.uniform1f(opened, 1 - (1 - k) ** 3);
    gl.uniform1f(calm, quiet.now);
    gl.uniform3f(mouse, pointer.x, pointer.y, still.matches ? 0 : pointer.on);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < rest) return;
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += step;
    const follow = 1 - Math.exp(-step * 4);
    pointer.x += (pointer.toX - pointer.x) * follow;
    pointer.y += (pointer.toY - pointer.y) * follow;
    pointer.on += (pointer.toOn - pointer.on) * follow;
    quiet.now += (quiet.to - quiet.now) * (1 - Math.exp(-step * 3));
    draw();
  };
  const run = (on: boolean) => {
    running = on;
    cancelAnimationFrame(frame);
    if (!on || still.matches) return draw();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const paint = () => {
    const colours = readColours();
    gl.uniform3fv(colour, look === 'ribs' ? colours.slice(0, 18) : colours);
    gl.uniform1f(shade, colours[1] < 0.5 ? 0.38 : 0); // dark theme only
    draw();
  };
  const fit = () => {
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(rib, RIB * scale);
    draw();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    pointer.toX = e.clientX / canvas.clientWidth;
    pointer.toY = e.clientY / canvas.clientHeight;
    pointer.toOn = 1;
  };
  const onLeave = () => {
    pointer.toOn = 0;
  };
  const onStill = () => run(running);

  fit();
  paint();
  const resized = new ResizeObserver(fit);
  resized.observe(canvas);
  const themed = new MutationObserver(paint);
  themed.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-colour'] });
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  still.addEventListener('change', onStill);
  canvas.addEventListener('webglcontextlost', onFail);
  return {
    run,
    /** Bright behind the opening words, calm behind everything else. */
    calm: (on: boolean, atOnce = false) => {
      quiet.to = Number(on);
      if (atOnce || still.matches || !running) {
        quiet.now = quiet.to;
        draw();
      }
    },
    stop: () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      themed.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      still.removeEventListener('change', onStill);
      canvas.removeEventListener('webglcontextlost', onFail);
    },
  };
}

/** Marks the page while the home page's opening screen is in view; SoftGlow is outside the router and reads the mark. */
export function HeroLight({ hero }: { hero: RefObject<HTMLElement | null> }) {
  const { back } = useApp();
  // marked before the first paint, so the light does not start calm and then brighten
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.hero = 'on';
    return () => {
      delete root.dataset.hero;
    };
  }, []);
  // this sits before the opening screen in the page, so its ref is only filled in by the time ordinary effects run
  useEffect(() => {
    const root = document.documentElement;
    if (!hero.current) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio > 0.6) root.dataset.hero = 'on';
      else delete root.dataset.hero;
    }, { threshold: [0.6] });
    seen.observe(hero.current);
    return () => seen.disconnect();
  }, [hero]);
  return back === 'ribs' ? <GlassLight hero={hero} /> : null;
}

export function SoftGlow() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const light = canvas.current && start(canvas.current, 'glow', () => setFailed(true));
    if (!light) return setFailed(true);
    const root = document.documentElement;
    const follow = () => light.calm(root.dataset.hero !== 'on');
    light.calm(root.dataset.hero !== 'on', true);
    light.run(true);
    const marked = new MutationObserver(follow);
    marked.observe(root, { attributeFilter: ['data-hero'] });
    return () => {
      marked.disconnect();
      light.stop();
    };
  }, []);
  return (
    <div aria-hidden className={cx('glow', failed && 'glow-still')}>
      {!failed && <canvas ref={canvas} className="absolute inset-0 size-full" />}
      <div className="grain" />
    </div>
  );
}

function GlassLight({ hero }: { hero: RefObject<HTMLElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const light = useRef<ReturnType<typeof start>>(null);
  const [shown, setShown] = useState(true);
  const [failed, setFailed] = useState(false);

  // before the first paint, so the gradient underneath never flashes
  useLayoutEffect(() => {
    if (!canvas.current) return;
    light.current = start(canvas.current, 'ribs', () => setFailed(true));
    if (!light.current) setFailed(true);
    return () => light.current?.stop();
  }, []);

  useEffect(() => {
    if (!hero.current) return;
    const seen = new IntersectionObserver(([entry]) => setShown(entry.intersectionRatio > 0.75), { threshold: [0.75] });
    seen.observe(hero.current);
    return () => seen.disconnect();
  }, [hero]);

  useEffect(() => light.current?.run(shown && !failed), [shown, failed]);

  return (
    <div aria-hidden className={cx('mesh glass-light', !failed && 'drawn', !shown && 'opacity-0')}>
      <canvas ref={canvas} className={cx('absolute inset-0 size-full', failed && 'hidden')} />
      <div className="ribs" />
    </div>
  );
}
