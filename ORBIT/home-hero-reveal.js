const intro = document.querySelector('#dashboard .hero .intro');
const motion = matchMedia('(prefers-reduced-motion: reduce)');

if (intro && !motion.matches && typeof Intl.Segmenter === 'function' &&
    typeof Element.prototype.animate === 'function') {
  const heading = intro.querySelector('h1');
  const original = Array.from(heading.childNodes);
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  original.forEach(node => visual.append(node.cloneNode(true)));

  const walker = document.createTreeWalker(visual, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) textNodes.push(node);
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const letters = [];
  for (const node of textNodes) {
    const fragment = document.createDocumentFragment();
    // Keep the original spaces as the only word-break opportunities.
    for (const part of node.data.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        fragment.append(part);
        continue;
      }
      const word = document.createElement('span');
      word.style.whiteSpace = 'nowrap';
      for (const { segment } of segmenter.segment(part)) {
        const letter = document.createElement('span');
        letter.style.display = 'inline-block';
        letter.textContent = segment;
        letters.push(letter);
        word.append(letter);
      }
      fragment.append(word);
    }
    node.replaceWith(fragment);
  }

  const animations = [];
  const easing = 'cubic-bezier(.2,.65,.3,1)';
  function reveal(element, delay, duration, blur) {
    animations.push(element.animate([
      { opacity: 0, translate: '0 .16em', filter: `blur(${blur}px)` },
      { opacity: 1, translate: '0 0', filter: 'blur(0)' },
    ], { delay, duration, easing, fill: 'backwards' }));
  }
  function finish() {
    motion.removeEventListener('change', finish);
    animations.forEach(animation => animation.cancel());
    heading.replaceChildren(...original);
  }

  try {
    heading.replaceChildren(visual);
    letters.forEach((letter, index) => reveal(letter, index * 30, 300, 3));
    const headlineEnd = Math.max(0, letters.length - 1) * 30 + 300;
    reveal(intro.querySelector('p'), headlineEnd, 240, 1);
    reveal(intro.querySelector('.launch'), headlineEnd + 240, 240, 1);
    motion.addEventListener('change', finish, { once: true });
    Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
  } catch {
    finish();
  }
}
