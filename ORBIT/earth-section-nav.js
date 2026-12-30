const profile = document.querySelector('.earth-profile');
const nav = profile.querySelector('.earth-profile-index');
const strip = nav.querySelector('.earth-section-links');
const header = document.querySelector('.orbit-bar');
const links = [...strip.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
const [earlier, later] = nav.querySelectorAll('button');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const scrollBehavior = () => motion.matches ? 'instant' : 'smooth';

function updateArrows() {
  earlier.disabled = strip.scrollLeft <= 1;
  later.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
}

for (const button of [earlier, later]) {
  button.hidden = false;
  button.addEventListener('click', () => {
    strip.scrollBy({ left: Number(button.dataset.direction) * strip.clientWidth * .8, behavior: scrollBehavior() });
  });
}

let current = -1;
let frame;
function updateSection() {
  frame = undefined;
  const threshold = nav.getBoundingClientRect().bottom + 40;
  let next = -1;
  sections.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= threshold) next = index;
  });
  if (document.scrollingElement.scrollTop + innerHeight >= document.scrollingElement.scrollHeight - 2) {
    next = sections.length - 1;
  }
  if (next === current) return;
  links[current]?.removeAttribute('aria-current');
  current = next;
  const selected = links[current];
  if (!selected) return;
  selected.setAttribute('aria-current', 'location');
  const visible = strip.getBoundingClientRect();
  const item = selected.getBoundingClientRect();
  if (item.left < visible.left || item.right > visible.right) {
    strip.scrollBy({ left: (item.left + item.right - visible.left - visible.right) / 2, behavior: scrollBehavior() });
  }
}

function scheduleSection() {
  if (frame === undefined) frame = requestAnimationFrame(updateSection);
}

const resize = new ResizeObserver(() => {
  profile.style.setProperty('--earth-sticky-top', `${header.offsetHeight}px`);
  profile.style.setProperty('--earth-strip-height', `${nav.offsetHeight}px`);
  updateArrows();
  scheduleSection();
});
resize.observe(header);
resize.observe(nav);
resize.observe(strip);
strip.addEventListener('scroll', updateArrows, { passive: true });
window.addEventListener('scroll', scheduleSection, { passive: true });
window.addEventListener('hashchange', scheduleSection);
updateArrows();
scheduleSection();
