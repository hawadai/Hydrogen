// Applies the saved theme before first paint. A file, not inline, so the CSP can forbid inline scripts.
try {
  document.documentElement.dataset.theme = localStorage.getItem('cs.theme') === 'light' ? 'light' : 'dark';
} catch (e) {
  /* storage blocked: keep the default */
}
