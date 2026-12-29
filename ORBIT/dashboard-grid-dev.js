// The static production site never attaches the keyboard listener.
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
if (localHosts.has(location.hostname)) {
  const dashboard = document.getElementById('dashboard');
  let overlay;

  function updateTracks() {
    const columns = Number(getComputedStyle(dashboard).getPropertyValue('--grid-columns'));
    if (overlay.childElementCount === columns) return;
    overlay.replaceChildren(...Array.from({ length: columns }, () => document.createElement('span')));
  }

  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 'g' || event.repeat || event.defaultPrevented ||
        event.metaKey || event.ctrlKey || event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable], dialog')) return;

    if (overlay) {
      overlay.remove();
      overlay = null;
      return;
    }

    overlay = document.createElement('div');
    overlay.className = 'layout-grid-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    updateTracks();
    dashboard.append(overlay);
  });

  window.addEventListener('resize', () => {
    if (overlay) updateTracks();
  });
}
