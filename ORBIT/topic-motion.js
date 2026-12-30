const page = document.body;
const hero = page.querySelector('main > :is(.topic-cover, .picture, #star, #lunar-view), #space-lab .lab-intro');
let chapter = hero?.nextElementSibling;
while (chapter?.hidden) chapter = chapter.nextElementSibling;
const pin = chapter?.matches('section') ? document.createElement('div') : null;
if (pin) {
  pin.className = 'topic-chapter';
  chapter.before(pin);
  pin.append(chapter);
}
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0;

function paint() {
  frame = 0;
  if (motion.matches) {
    delete hero.dataset.topicMotion;
    if (pin) delete pin.dataset.pinned;
    return;
  }
  const { top, height } = hero.getBoundingClientRect();
  const headerHeight = page.querySelector('.orbit-bar').offsetHeight;
  const progress = Math.max(0, Math.min(1, (headerHeight - top) / height));
  hero.dataset.topicMotion = '';
  hero.style.setProperty('--topic-fade', Math.max(0, Math.min(1, (progress - .08) / .72)));
  hero.style.setProperty('--topic-back', `${progress * 22}px`);
  hero.style.setProperty('--topic-front', `${progress * -44}px`);

  if (pin) {
    const available = innerHeight - headerHeight;
    const fits = chapter.offsetHeight < available * .9;
    pin.toggleAttribute('data-pinned', fits);
    if (fits) {
      pin.style.setProperty('--topic-pin-top', `${headerHeight}px`);
      pin.style.setProperty('--topic-pin-length', `${innerHeight}px`);
      const travel = Math.max(0, Math.min(1, (headerHeight - pin.getBoundingClientRect().top) / innerHeight));
      chapter.style.setProperty('--topic-chapter-shift', `${(1 - travel) * 12}px`);
    }
  }
}

function schedule() {
  if (hero && !frame) frame = requestAnimationFrame(paint);
}
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
window.addEventListener('pageshow', schedule);
motion.addEventListener('change', schedule);
if (pin) new ResizeObserver(schedule).observe(chapter);
schedule();

// Static catalog covers can use the same glass fan. Interactive planet and
// solar/lunar models keep their original simulation and controls.
const artwork = hero?.querySelector('.topic-cover > img');
if (artwork) {
  const fan = document.createElement('figure');
  fan.className = 'topic-fan';
  artwork.replaceWith(fan);
  fan.append(artwork);
  import('./home-hero-loader.js').then(({ loadHeroFan }) => loadHeroFan(fan, [
    './assets/hero-cards/earth.webp', artwork.src, './assets/hero-cards/saturn.webp'
  ])).catch(() => {});
}
