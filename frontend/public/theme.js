// Applies the saved theme before first paint. A file, not inline, so the CSP can forbid inline scripts.
try {
  document.documentElement.dataset.theme = localStorage.getItem('cs.look') === 'dark' ? 'dark' : 'light';
  if (document.documentElement.dataset.theme === 'dark') document.querySelector('meta[name="theme-color"]').content = '#03090c';
} catch (e) {
  /* storage blocked: keep the default */
}
