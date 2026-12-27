import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import hosting from './vercel.json';

// `npm run preview` sends the same security headers as production, so CSP problems show up locally.
const headers = Object.fromEntries(hosting.headers[0].headers.map((h) => [h.key, h.value]));

// /api/media goes to the detector service (port 8001), everything else under /api to the main API.
const proxy = {
  '/api/media': { target: 'http://127.0.0.1:8001', rewrite: (path: string) => path.replace(/^\/api\/media/, '') },
  '/api': 'http://127.0.0.1:8000',
};

/**
 * Writes into index.html which files each page, and each language, will need. public/theme.js then asks for them at once,
 * instead of the browser finding out only after the main script has run.
 */
function earlyFiles(): Plugin {
  return {
    name: 'early-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const files = Object.values(bundle ?? {});
        const chunks = files.filter((file) => file.type === 'chunk');
        const first = new Set<string>();
        const collect = (name: string, into: Set<string>) => {
          if (into.has(name) || first.has(name)) return;
          into.add(name);
          chunks.find((c) => c.fileName === name)?.imports.forEach((next) => collect(next, into));
        };
        const entry = chunks.find((c) => c.isEntry);
        if (!entry) throw new Error('early-files: no main script');
        collect(entry.fileName, first);
        const needs = (module: string) => {
          const chunk = chunks.find((c) => c.moduleIds.some((id) => id.replaceAll('\\', '/').endsWith(`/src/${module}`)));
          if (!chunk) throw new Error(`early-files: ${module} is missing`);
          const all = new Set<string>();
          collect(chunk.fileName, all);
          return [...all];
        };
        const font = (name: string) => files.find((f) => f.fileName.includes(name) && f.fileName.endsWith('.woff2'))!.fileName;
        const list = readFileSync(new URL('./src/routes/pages.tsx', import.meta.url), 'utf8');
        const pages = Object.fromEntries([...list.matchAll(/'(\/[^']+)': page\(\(\) => import\('\.\.\/(pages\/\w+)'\)\)/g)].map(([, path, module]) => [path, needs(`${module}.tsx`)]));
        if (!Object.keys(pages).length) throw new Error('early-files: no pages found');
        const early = { pages, en: needs('locales/pack.en.ts'), ne: [...needs('locales/pack.ne.ts'), font('noto-sans-devanagari-devanagari')] };
        return {
          html,
          tags: [
            { tag: 'meta', attrs: { name: 'early-files', content: JSON.stringify(early).replaceAll('assets/', '') }, injectTo: 'head-prepend' },
            { tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${font('plus-jakarta-sans-latin-wght')}`, crossorigin: true }, injectTo: 'head' },
          ],
        };
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), earlyFiles()],
  build: {
    rollupOptions: {
      output: {
        // libraries rarely change, so returning visitors keep them after an update; the icons are tiny and travel together
        manualChunks(id) {
          if (/node_modules\/lucide-react\//.test(id)) return 'icons';
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|i18next|react-i18next|framer-motion|motion-dom|motion-utils|axios)\//.test(id)) return 'vendor';
        },
      },
    },
  },
  worker: { format: 'es' }, // the photo models load in pieces, only when asked for
  // prepared at start-up, or the dev server would reload the page the first time the photo models are used
  optimizeDeps: { include: ['exifr/dist/full.esm.mjs', 'onnxruntime-web/wasm', '@tensorflow/tfjs-core', '@tensorflow/tfjs-layers', '@tensorflow/tfjs-backend-cpu'] },
  server: {
    port: 5173,
    // In development the browser talks to /api and Vite forwards it to FastAPI.
    proxy,
  },
  preview: { port: 4173, headers, proxy },
});
