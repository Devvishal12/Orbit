// Only existing arrow characters get a moving wrapper. Leave the 3D HUD alone.
const controls = 'a, button';
const ignored = '#system, #solar-flight-viewer';
const arrows = /[↗→↓←]$/u;

function decorate(control) {
  if (control.closest(ignored) || control.querySelector('.micro-arrow')) return;
  const tail = control.lastChild;
  if (tail?.nodeType !== Node.TEXT_NODE) return;
  const text = tail.data.trimEnd();
  if (text.length < 2 || !arrows.test(text)) return;
  const arrow = document.createElement('span');
  arrow.className = 'micro-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = text.at(-1);
  if (arrow.textContent === '↓') arrow.dataset.direction = 'down';
  if (arrow.textContent === '←') arrow.dataset.direction = 'left';
  tail.data = text.slice(0, -1);
  control.append(arrow);
}

document.querySelectorAll(controls).forEach(decorate);
new MutationObserver(records => {
  for (const record of records) {
    const control = record.target.closest?.(controls);
    if (control) decorate(control);
    for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE || node.closest(ignored)) continue;
      if (node.matches(controls)) decorate(node);
      else node.querySelectorAll(controls).forEach(decorate);
    }
  }
}).observe(document.body, { childList: true, subtree: true });
