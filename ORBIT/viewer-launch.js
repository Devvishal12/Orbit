// Keep Three.js and the ephemerides off catalog and Space Lab routes.
const mount = document.querySelector('#solar-flight-viewer');
let loading;
function loadViewer() {
  if (loading) return loading;
  loading = import('./viewer-build/viewer.js').then(() => observer.disconnect()).catch(error => {
    loading = null;
    const message = document.createElement('p');
    message.className = 'fly-message';
    message.textContent = 'The 3D map could not load. ';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Try again';
    retry.addEventListener('click', loadViewer, { once: true });
    message.append(retry);
    mount.replaceChildren(message);
    console.error(error);
  });
  return loading;
}
function followMapLink() {
  if (['#system', '#orbit-map', '#map-timeline'].includes(location.hash) && mount.getClientRects().length) {
    void loadViewer();
  }
}
const observer = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) void loadViewer();
});
observer.observe(mount);
window.addEventListener('hashchange', followMapLink);
followMapLink();
