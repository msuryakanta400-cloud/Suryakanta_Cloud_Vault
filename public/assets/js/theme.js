// Runs before first paint so the saved theme never flashes.
(function () {
  var t;
  try { t = localStorage.getItem('scv-theme'); } catch (e) {}
  if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
})();
