// Applies the saved theme before first paint. A file, not inline, so the CSP can forbid inline scripts.
try {
  const root = document.documentElement;
  root.dataset.theme = localStorage.getItem('cs.look') === 'dark' ? 'dark' : 'light';
  root.dataset.colour = localStorage.getItem('cs.colour') === 'blue' ? 'blue' : 'green';
  root.dataset.back = localStorage.getItem('cs.back') === 'ribs' ? 'ribs' : 'glow';
  // the same four as BAR in src/context/AppContext.tsx
  document.querySelector('meta[name="theme-color"]').content = { greenlight: '#f7f9f9', greendark: '#070909', bluelight: '#f5f9f9', bluedark: '#03090c' }[root.dataset.colour + root.dataset.theme];
  if (root.dataset.colour === 'blue') document.querySelector('link[rel="icon"]').href = '/favicon.svg';
} catch (e) {
  /* storage blocked: keep the default */
}
