import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/noto-sans-devanagari';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startLanguage } from './locales';
import './styles/index.css';

// After an update, a page that was open the whole time asks for files that are gone. Loading it again fetches the new ones.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('cs.reloaded'));
  if (Date.now() - last < 60_000 || !navigator.onLine) return; // it did not help, so let the page show its error
  sessionStorage.setItem('cs.reloaded', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

startLanguage().then(
  () =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  () => document.getElementById('start-failed')?.removeAttribute('hidden'),
);
