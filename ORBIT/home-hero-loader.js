export function loadHeroFan(host, images) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let refresh;
  let loading = false;
  const active = () => visible && !reduced.matches && !document.hidden;

  async function update() {
    if (reduced.matches) delete host.dataset.heroReady;
    if (refresh) { refresh(); return; }
    if (!active() || loading) return;
    loading = true;

    // Probe before downloading the Three.js bundle.
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return;
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    try {
      const { mountHero } = await import('./hero-build/home-hero.js');
      refresh = await mountHero(host, active, images);
    } catch {
      // Leave the still visible if the GPU or any asset cannot load.
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  function start() { observer.observe(host); }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  reduced.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
}

const homeFan = document.querySelector('#dashboard .hero-fan');
if (homeFan) loadHeroFan(homeFan);
