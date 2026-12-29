const page = document.getElementById('dashboard');
const hero = page.querySelector('.hero');
const chapter = page.querySelector('.scroll-chapter');
const stage = chapter.querySelector('.scroll-stage');
const guide = stage.querySelector('.field-guide');
const lookup = stage.querySelector('#lookup');
const header = page.querySelector('.orbit-bar');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const planets = ['Earth', 'Mars', 'Saturn', 'Jupiter'];
const clamp = value => Math.max(0, Math.min(1, value));

let frame = 0;
let selectedStep = -1;
let manualSelection = false;

function paint() {
  frame = 0;
  if (motion.matches) {
    delete page.dataset.scrollMotion;
    delete chapter.dataset.pinned;
    selectedStep = -1;
    manualSelection = false;
    return;
  }

  const viewport = window.innerHeight;
  const headerHeight = header.offsetHeight;
  const heroRect = hero.getBoundingClientRect();
  const chapterRect = chapter.getBoundingClientRect();
  const lookupStyle = getComputedStyle(lookup);
  const blockHeight = lookup.offsetHeight + parseFloat(lookupStyle.marginTop) +
    parseFloat(lookupStyle.marginBottom) + guide.offsetHeight;
  const canPin = blockHeight + headerHeight < viewport;
  const exitProgress = clamp((headerHeight - heroRect.top) / heroRect.height);
  const reveal = clamp((exitProgress - .06) / .76);

  page.dataset.scrollMotion = '';
  chapter.toggleAttribute('data-pinned', canPin);
  page.style.setProperty('--scroll-screen', `${viewport}px`);
  page.style.setProperty('--scroll-header', `${headerHeight}px`);
  hero.style.setProperty('--scroll-light', reveal);
  // Protect the copy before the lighter backdrop becomes bright.
  hero.style.setProperty('--scroll-scrim', clamp(reveal * 5));
  hero.style.setProperty('--scroll-back', `${exitProgress * 22}px`);
  hero.style.setProperty('--scroll-front', `${exitProgress * -44}px`);

  const distance = headerHeight - chapterRect.top;
  if (!canPin || distance < 0 || distance > viewport) {
    selectedStep = -1;
    manualSelection = false;
    return;
  }
  const step = Math.min(planets.length - 1, Math.floor(distance / viewport * planets.length));
  if (!manualSelection && step !== selectedStep) {
    selectedStep = step;
    guide.dispatchEvent(new CustomEvent('orbit:guide-planet', { detail: planets[step] }));
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(paint);
}
guide.addEventListener('click', () => { manualSelection = true; });
guide.addEventListener('pointerdown', () => { manualSelection = true; });
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
window.addEventListener('pageshow', schedule);
motion.addEventListener('change', schedule);
const observer = new ResizeObserver(schedule);
for (const element of [header, hero, lookup, guide]) observer.observe(element);
schedule();
