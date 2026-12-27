// Applies the saved theme before first paint. A file, not inline, so the CSP can forbid inline scripts.
try {
  const root = document.documentElement;
  root.dataset.theme = localStorage.getItem('cs.look') === 'dark' ? 'dark' : 'light';
  root.dataset.colour = localStorage.getItem('cs.colour') === 'blue' ? 'blue' : 'green';
  root.dataset.back = localStorage.getItem('cs.back') === 'ribs' ? 'ribs' : 'glow';
  // the same four as BAR in src/context/AppContext.tsx
  document.querySelector('meta[name="theme-color"]').content = { greenlight: '#f7f9f9', greendark: '#070909', bluelight: '#f5f9f9', bluedark: '#03090c' }[root.dataset.colour + root.dataset.theme];
  if (location.pathname === '/') root.dataset.home = ''; // the home page's top bar is wider, see index.html
  if (root.dataset.colour === 'blue') document.querySelector('link[rel="icon"]').href = '/favicon.svg';
} catch (e) {
  /* storage blocked: keep the default */
}

// Asks at once for the language and page this visit needs. The list is written by vite.config.ts when the site is built.
try {
  const early = JSON.parse(document.querySelector('meta[name="early-files"]').content);
  const path = location.pathname.replace(/(.)\/$/, '$1');
  const page = early.pages[path] || early.pages['/' + path.split('/')[1]] || [];
  const language = localStorage.getItem('cs.lang') === '"ne"' ? 'ne' : 'en';
  document.documentElement.lang = language;
  for (const file of new Set([...early[language], ...page])) {
    const link = document.createElement('link');
    link.rel = file.endsWith('.js') ? 'modulepreload' : 'preload';
    if (link.rel === 'preload') link.as = 'font';
    link.crossOrigin = 'anonymous';
    link.href = '/assets/' + file;
    document.head.append(link);
  }
} catch (e) {
  /* nothing to ask for early: the page still loads */
}
