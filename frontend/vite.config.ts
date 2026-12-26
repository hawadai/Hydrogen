import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import hosting from './vercel.json';

// `npm run preview` sends the same security headers as production, so CSP problems show up locally.
const headers = Object.fromEntries(hosting.headers[0].headers.map((h) => [h.key, h.value]));

// /api/media goes to the detector service (port 8001), everything else under /api to the main API.
const proxy = {
  '/api/media': { target: 'http://127.0.0.1:8001', rewrite: (path: string) => path.replace(/^\/api\/media/, '') },
  '/api': 'http://127.0.0.1:8000',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
