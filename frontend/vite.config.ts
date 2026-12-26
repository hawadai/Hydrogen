import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import hosting from './vercel.json';

// `npm run preview` sends the same security headers as production, so CSP problems show up locally.
const headers = Object.fromEntries(hosting.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development the browser talks to /api and Vite forwards it to FastAPI.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  preview: { port: 4173, headers, proxy: { '/api': 'http://127.0.0.1:8000' } },
});
