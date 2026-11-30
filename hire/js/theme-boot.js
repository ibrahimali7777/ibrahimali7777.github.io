// Applied before first paint to avoid a flash of the wrong theme.
(function () {
  var t;
  try { t = localStorage.getItem('hireboard-theme'); } catch (e) { /* ignore */ }
  if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
})();
