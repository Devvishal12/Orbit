import {initLandmarks} from './landmarks.js';
import {tr} from './lab-language.js';
import {createPlanetRenderer, surfaceViews} from './planet-renderer.js';

const minimumZoom = .75;
const maximumZoom = 3.2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function initPlanetExplorer(section, worlds, onSelect) {
  const stage = section.querySelector('#world-stage');
  const canvas = section.querySelector('#world-canvas');
  const fallback = section.querySelector('#world-fallback');
  const instructions = section.querySelector('#world-instructions');
  const announcement = section.querySelector('#world-announcement');
  const name = section.querySelector('#world-name');
  const order = section.querySelector('#world-order');
  const description = section.querySelector('#world-description');
  const profile = section.querySelector('#world-profile');
  const profileLabel = profile.querySelector('span');
  const facts = section.querySelector('#world-facts');
  const previous = section.querySelector('#world-prev');
  const next = section.querySelector('#world-next');
  const zoomOut = section.querySelector('#world-zoom-out');
  const zoomIn = section.querySelector('#world-zoom-in');
  const zoomLabel = section.querySelector('#world-scale');
  const spin = section.querySelector('#world-spin');
  const reset = section.querySelector('#world-reset');
  const fullscreen = section.querySelector('#world-fullscreen');
  const roster = section.querySelector('#world-roster');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Map();
  const view = {yaw: 0, pitch: 0, zoom: 1};
  let lastPlanet = worlds.findIndex(body => body.id === 'earth');
  let selected = lastPlanet;
  let visible = false;
  let onscreen = false;
  let spinning = !reducedMotion.matches;
  let renderer;
  let texture;
  let generation = 0;
  let runningFrame;
  let lastFrame;
  let targetZoom = 1;

  const landmarks = initLandmarks(section, stage, (yaw, pitch) => {
    view.yaw = yaw; view.pitch = pitch; spinning = false;
    setZoom(Math.max(targetZoom, 1.55)); updateSpin();
  });
  const wrap = index => (index + worlds.length) % worlds.length;
  const thumbnail = body => `assets/${body.art}.webp`;
  const rosterButtons = worlds.map((body, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    const image = document.createElement('img');
    image.src = thumbnail(body);
    image.alt = '';
    image.width = 38;
    image.height = 38;
    image.loading = 'lazy';
    const label = document.createElement('span');
    label.textContent = body.name;
    button.append(image, label);
    button.addEventListener('click', () => browse(index));
    return button;
  });
  roster.replaceChildren(...rosterButtons);

  function schedule() {
    if (visible && onscreen && runningFrame == null) runningFrame = requestAnimationFrame(draw);
  }

  function draw(time) {
    runningFrame = undefined;
    if (!visible || !onscreen) return;
    const elapsed = lastFrame == null ? 16 : Math.min(time - lastFrame, 50);
    lastFrame = time;
    if (spinning && !pointers.size && texture) view.yaw = (view.yaw + elapsed * .00018) % (Math.PI * 2);
    view.zoom += (targetZoom - view.zoom) * (reducedMotion.matches ? 1 : Math.min(1, elapsed / 115));
    if (Math.abs(targetZoom - view.zoom) < .004) view.zoom = targetZoom;
    if (texture) renderer?.draw(worlds[selected], texture, view);
    else fallback.style.scale = String(view.zoom);
    landmarks.draw(worlds[selected].id, view, surfaceViews[worlds[selected].id].roll, Boolean(texture));
    if (spinning && texture || view.zoom !== targetZoom) schedule();
    else lastFrame = undefined;
  }

  function updateSpin() {
    spin.textContent = spinning ? tr('Pause rotation','घूमना रोकें') : tr('Play rotation','घुमाएँ');
    spin.setAttribute('aria-pressed', String(spinning));
    spin.disabled = !texture;
    instructions.textContent = texture ? tr('Drag to rotate. Scroll or pinch to zoom.','खींचकर घुमाएँ। स्क्रॉल या पिंच से ज़ूम करें।') : tr('Scroll or pinch to zoom.','स्क्रॉल या पिंच से ज़ूम करें।');
    schedule();
  }

  function setZoom(value) {
    targetZoom = clamp(value, minimumZoom, maximumZoom);
    zoomLabel.value = `${Math.round(targetZoom * 100)}%`;
    zoomOut.disabled = targetZoom === minimumZoom;
    zoomIn.disabled = targetZoom === maximumZoom;
    schedule();
  }

  function resize() {
    if (!visible) return;
    const bounds = stage.getBoundingClientRect();
    const pixelRatio = Math.min(devicePixelRatio, 1.75);
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    stage.style.setProperty('--world-fit', `${Math.min(bounds.width, bounds.height)}px`);
    schedule();
  }

  async function loadTexture() {
    if (!visible) return;
    const id = worlds[selected].id;
    const current = ++generation;
    try {
      renderer ??= createPlanetRenderer(canvas);
      if (!renderer) return;
      const nextTexture = await renderer.load(id);
      if (current !== generation) return;
      texture = nextTexture;
      renderer.draw(worlds[selected], texture, view);
      stage.classList.add('world-rendered');
      updateSpin();
    } catch {
      if (current !== generation) return;
      texture = undefined;
      stage.classList.remove('world-rendered');
      updateSpin();
    }
  }

  function updateNeighbor(button, index, direction) {
    const body = worlds[wrap(index)];
    button.querySelector('img').src = thumbnail(body);
    button.querySelector('strong').textContent = body.name;
    button.setAttribute('aria-label', `${direction} object, ${body.name}`);
  }

  function resetView() {
    const initial = surfaceViews[worlds[selected].id];
    view.yaw = initial.yaw;
    view.pitch = initial.pitch;
    setZoom(1);
  }

  function updateProfileLabel() {
    profileLabel.textContent = worlds[selected].id === 'sun'
      ? tr('Open Sun profile','सूर्य की प्रोफ़ाइल खोलें')
      : tr('Open planet profile','ग्रह की प्रोफ़ाइल खोलें');
  }

  function select(index, initial = false) {
    const normalized = wrap(index);
    if (!initial && selected === normalized) return;
    selected = normalized;
    const body = worlds[selected];
    const isSun = body.id === 'sun';
    if (!isSun) lastPlanet = selected;
    landmarks.select(body.id);
    texture = undefined;
    stage.classList.remove('world-rendered');
    fallback.src = thumbnail(body);
    fallback.style.scale = '1';
    section.style.setProperty('--world-color', body.color);
    section.classList.toggle('world-ringed', body.id === 'saturn');
    section.classList.toggle('world-solar', isSun);
    name.textContent = body.name;
    order.textContent = body.type;
    description.textContent = body.line;
    profile.dataset.object = body.id;
    updateProfileLabel();
    const labels = isSun ? ['Diameter', 'Visible surface', 'Age'] : ['Diameter', 'Distance from Sun', 'Orbital period'];
    facts.replaceChildren(...labels.map(label => {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      const value = document.createElement('dd');
      term.textContent = label;
      value.textContent = body.facts[label];
      item.append(term, value);
      return item;
    }));
    stage.setAttribute('aria-label', `Interactive globe of ${body.name}`);
    announcement.textContent = `${body.name}, ${body.type}.`;
    rosterButtons.forEach((button, position) => button.setAttribute('aria-pressed', String(position === selected)));
    updateNeighbor(previous, selected - 1, 'Previous');
    updateNeighbor(next, selected + 1, 'Next');
    view.zoom = reducedMotion.matches || initial ? 1 : .86;
    resetView();
    updateSpin();
    if (!reducedMotion.matches && !initial) {
      name.animate([{opacity: 0, translate: '0 12px'}, {opacity: 1, translate: '0 0'}], {duration: 430, easing: 'ease-out'});
      stage.animate([{opacity: .35}, {opacity: 1}], {duration: 440, easing: 'ease-out'});
    }
    void loadTexture();
  }

  function browse(index) {
    select(index);
    onSelect(worlds[selected]);
  }

  previous.addEventListener('click', () => browse(selected - 1));
  next.addEventListener('click', () => browse(selected + 1));
  zoomOut.addEventListener('click', () => setZoom(targetZoom / 1.4));
  zoomIn.addEventListener('click', () => setZoom(targetZoom * 1.4));
  spin.addEventListener('click', () => {
    spinning = !spinning;
    updateSpin();
  });
  reset.addEventListener('click', resetView);

  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const step = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
    setZoom(targetZoom * Math.exp(-step * .0017));
  }, {passive: false});
  stage.addEventListener('dblclick', () => setZoom(targetZoom * 1.5));
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('world-dragging');
  });
  stage.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(point.x - other.x, point.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (before > 1 && after > 1) setZoom(targetZoom * after / before);
    } else if (texture) {
      view.yaw += (event.clientX - point.x) * .009 / view.zoom;
      view.pitch = clamp(view.pitch + (event.clientY - point.y) * .008 / view.zoom, -1.52, 1.52);
      schedule();
    }
    point.x = event.clientX;
    point.y = event.clientY;
  });
  function releasePointer(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) stage.classList.remove('world-dragging');
  }
  for (const eventType of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(eventType, releasePointer);
  }
  stage.addEventListener('keydown', event => {
    const cameraKeys = {
      ArrowLeft: () => {view.yaw -= .17;},
      ArrowRight: () => {view.yaw += .17;},
      ArrowUp: () => {view.pitch = clamp(view.pitch - .13, -1.52, 1.52);},
      ArrowDown: () => {view.pitch = clamp(view.pitch + .13, -1.52, 1.52);},
      '+': () => setZoom(targetZoom * 1.4),
      '=': () => setZoom(targetZoom * 1.4),
      '-': () => setZoom(targetZoom / 1.4),
      Home: resetView
    };
    const action = cameraKeys[event.key];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    action();
    schedule();
  });

  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === section) await document.exitFullscreen();
      else await section.requestFullscreen();
    } catch {
      announcement.textContent = 'Full screen is unavailable in this browser.';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement === section ? tr('Exit full screen','पूर्ण स्क्रीन बंद करें') : tr('Full screen','पूर्ण स्क्रीन');
    resize();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    generation++;
    renderer = undefined;
    texture = undefined;
    stage.classList.remove('world-rendered');
    updateSpin();
  });
  canvas.addEventListener('webglcontextrestored', () => { void loadTexture(); });
  reducedMotion.addEventListener('change', event => {
    spinning = !event.matches;
    updateSpin();
  });
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    lastFrame = undefined;
    if (onscreen) schedule();
    else if (runningFrame != null) {
      cancelAnimationFrame(runningFrame);
      runningFrame = undefined;
    }
  }).observe(stage);

  document.addEventListener('orbit-language', () => {
    updateSpin();
    updateProfileLabel();
    fullscreen.textContent = document.fullscreenElement === section ? tr('Exit full screen','पूर्ण स्क्रीन बंद करें') : tr('Full screen','पूर्ण स्क्रीन');
  });
  select(selected, true);
  return (category, id) => {
    const show = category === 'Sun' || category === 'Planets';
    if (show) {
      const index = id ? worlds.findIndex(body => body.id === id) : category === 'Sun' ? 0 : lastPlanet;
      select(index);
    }
    if (show === visible) return;
    visible = show;
    section.hidden = !show;
    if (show) {
      resize();
      if (!texture) void loadTexture();
    } else {
      if (document.fullscreenElement === section) void document.exitFullscreen();
      if (runningFrame != null) cancelAnimationFrame(runningFrame);
      runningFrame = undefined;
      lastFrame = undefined;
      pointers.clear();
      stage.classList.remove('world-dragging');
    }
  };
}
