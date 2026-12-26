import {mountVisits} from "./planet-visits.js";
import {preparePlanet,lightMarker,setupSky} from "./solar-visuals.js";
import {tr} from './lab-language.js';
import { bodies } from './data.js';
import { moonFacts } from './moon-facts.js';
import { moonsByPlanet } from './moons.js';
import { smallBodyDetails } from './small-bodies.js';
import { interpolateMoon, kmPerAu, moonInterval, moonSamples, moonTimelineSamples, orbitFromState, positionsAt, timelineSchedule, timelineState } from './ephemeris.js';

const planetOrbits = {
  mercury: [0.387, 0.206, 0.241, 7.00],
  venus: [0.723, 0.007, 0.615, 3.39],
  earth: [1, 0.017, 1, 0],
  mars: [1.524, 0.093, 1.881, 1.85],
  jupiter: [5.203, 0.049, 11.86, 1.30],
  saturn: [9.58, 0.057, 29.45, 2.49],
  uranus: [19.2, 0.047, 84, 0.77],
  neptune: [30.1, 0.009, 165, 1.77]
};

const filters = ['All objects', 'Planets', 'Dwarf planets', 'Asteroids', 'Comets', 'Moons'];
const moonPageSize = 12;
const samples = 96;
const tau = 2 * Math.PI;
const goldenAngle = 2.399963;
const defaultCamera = {yaw: -0.35, pitch: 0.88, zoom: 1};
const zoomLimits = [0.55, 3.5];
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const playbackDuration = 20000;
const maxTimelineIntervals = 160;
const maxTimelineTime = Date.parse('2100-12-31T23:59:59Z');
const utcInput = time => new Date(time).toISOString().slice(0, 19);
const utcLabel = date => `${utcInput(date).replace('T', ' ')} UTC`;
const bodyById = new Map(bodies.map(body => [body.id, body]));
const moonByName = new Map(bodies.filter(body => body.category === 'Moons').map(body => [body.name, body]));
const parents = ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

const sunTracks = bodies.filter(body => planetOrbits[body.id] || smallBodyDetails[body.id]).map((body, index) => {
  const orbit = smallBodyDetails[body.id]?.orbit;
  const [axis, eccentricity, period, inclination] = orbit ? [orbit[0], orbit[3], orbit[5], orbit[4]] : planetOrbits[body.id];
  return {...body, axis, eccentricity, period, inclination, index};
});

function moonTracks(parent) {
  if (parent === 'pluto') {
    // Charon is the Plutonian moon with a profile in the atlas.
    return [{...bodyById.get('charon'), axis: 19596, eccentricity: 0, period: 6.387, inclination: 0, index: 0}];
  }
  return moonsByPlanet[parent].map(([name, designation], index) => {
    const title = name || designation;
    const featured = moonByName.get(title);
    const {orbit, ringDistance} = moonFacts[parent][title];
    const [axis, period, eccentricity, inclination] = orbit || [ringDistance, null, 0, 0];
    return {
      id: `${parent}-moon-${index}`, name: title, designation, parent, moonIndex: index,
      type: 'Moon', category: 'Moons', art: featured?.art, color: featured?.color ?? '#bfacf2',
      index, axis, period, eccentricity, inclination
    };
  });
}

function setObjectTarget(button, body) {
  if (body.parent) {
    button.dataset.moonPlanet = body.parent;
    button.dataset.moonIndex = body.moonIndex;
  } else {
    button.dataset.object = body.id;
  }
}

function objectButton(body, marker, center = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = marker ? 'map-world' : 'map-object-row';
  button.dataset.track = body.id;
  button.style.setProperty('--body-color', body.color);
  button.setAttribute('aria-haspopup', 'dialog');
  setObjectTarget(button, body);

  if (marker) {
    button.setAttribute('aria-label', `Open ${body.name} profile`);
    button.dataset.name = body.name;
    button.classList.toggle('center', center);
    const dot = document.createElement('span');
    dot.className = 'map-world-dot';
    if (body.art) {
      const img = document.createElement('img');
      img.src = `assets/${body.art}.webp`;
      img.alt = '';
      img.draggable = false;
      dot.append(img);
      dot.classList.add('with-art');
    }
    preparePlanet(dot,body.id);
    button.append(dot);
  } else {
    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    dot.setAttribute('aria-hidden', 'true');
    const name = document.createElement('strong');
    name.textContent = body.name;
    const type = document.createElement('small');
    type.textContent = body.id === 'sun' ? 'Star' : body.category === 'Dwarf planets' ? 'Dwarf planet'
      : body.type === 'Moon' ? 'Moon' : body.category.slice(0,-1);
    type.setAttribute('aria-hidden', 'true');
    button.append(dot, name, type);
  }
  return button;
}

function orbitPoints(body, scaleDistance) {
  // Inclination defines the plane and the direction of travel. The node and
  // periapsis orientations keep this a schematic view rather than an ephemeris.
  const inclination = body.inclination * Math.PI / 180;
  const node = body.index * goldenAngle;
  const apsis = body.index * 0.71;
  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  const cosApsis = Math.cos(apsis);
  const sinApsis = Math.sin(apsis);
  const cosInclination = Math.cos(inclination);
  const sinInclination = Math.sin(inclination);
  const minor = body.axis * Math.sqrt(1 - body.eccentricity ** 2);
  return Array.from({length: samples + 1}, (_, index) => {
    const angle = index / samples * tau;
    const x = body.axis * (Math.cos(angle) - body.eccentricity);
    const y = minor * Math.sin(angle);
    const distance = Math.hypot(x, y);
    const scale = scaleDistance(distance) / distance;
    const u = (x * cosApsis - y * sinApsis) * scale;
    const v = (x * sinApsis + y * cosApsis) * scale;
    return [
      u * cosNode - v * cosInclination * sinNode,
      u * sinNode + v * cosInclination * cosNode,
      v * sinInclination
    ];
  });
}

const guideRings = [0.24, 0.5, 0.75, 1].map(radius =>
  Array.from({length: samples + 1}, (_, i) => {
    const angle = i / samples * tau;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 0];
  })
);

function cameraProjection(camera, width, height) {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);
  const radius = (Math.min(width, height) / 2 - 23) * camera.zoom;
  return ([x, y, z]) => {
    const side = x * cosYaw - y * sinYaw;
    const forward = x * sinYaw + y * cosYaw;
    const up = forward * cosPitch - z * sinPitch;
    const depth = forward * sinPitch + z * cosPitch;
    const perspective = 3.4 / (3.4 - depth);
    return [width / 2 + side * radius * perspective, height / 2 - up * radius * perspective, depth];
  };
}

function distanceToSegmentSquared(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fraction = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return (x - x1 - fraction * dx) ** 2 + (y - y1 - fraction * dy) ** 2;
}

export function initOrbitMap(normalizeMoon) {
  const map = document.querySelector('#orbit-map');
  const drawBelt=setupSky(map);
  let beltScale,projectBelt;
  const mapFrame = map.closest('.map-frame');
  const classicFrame = map.closest('#classic-orbit-map') ?? mapFrame;
  const canvas = document.querySelector('#orbit-paths');
  const ctx = canvas.getContext('2d');
  const markers = document.querySelector('#orbit-markers');
  const legend = document.querySelector('#map-legend');
  const filterBar = document.querySelector('#map-filters');
  const motion = document.querySelector('#toggle-motion');
  const moonTools = document.querySelector('#map-moon-tools');
  const moonParent = document.querySelector('#map-moon-parent');
  const query = document.querySelector('#map-moon-query');
  const previous = document.querySelector('#map-prev');
  const next = document.querySelector('#map-next');
  const range = document.querySelector('#map-range');
  const count = document.querySelector('#map-count');
  const viewLabel = document.querySelector('#map-view-label');
  const zoomOut = document.querySelector('#map-zoom-out');
  const zoomIn = document.querySelector('#map-zoom-in');
  const zoomValue = document.querySelector('#map-zoom-value');
  const resetView = document.querySelector('#map-reset-view');
  const speed = document.querySelector('#map-speed');
  const speedValue = document.querySelector('#map-speed-value');
  const speedControl = speed.closest('label');
  const cameraControls = speedControl.parentElement;
  const timeForm = document.querySelector('#map-time-form');
  const timeInput = document.querySelector('#map-date');
  const liveButton = document.querySelector('#map-live');
  const showDateButton = document.querySelector('#map-show-date');
  const timelineButton = document.querySelector('#map-timelapse');
  const timelinePanel = document.querySelector('#map-timeline');
  const timelineSlider = timelinePanel.querySelector('.map-timeline-slider');
  const timelineFooter = timelinePanel.querySelector('.map-timeline-footer');
  const mapHead = motion.parentElement;
  const timelineForm = document.querySelector('#map-timeline-form');
  const startInput = document.querySelector('#map-start');
  const endInput = document.querySelector('#map-end');
  const timelineError = document.querySelector('#map-timeline-error');
  const scrubber = document.querySelector('#map-scrub');
  const scrubProgress = document.querySelector('#map-timeline-progress');
  const timelineStart = document.querySelector('#map-timeline-start');
  const timelineEnd = document.querySelector('#map-timeline-end');
  const demoButton = document.querySelector('#map-demo');
  const timeReadout = document.querySelector('#map-epoch');
  const ephemerisStatus = document.querySelector('#map-ephemeris-status');
  const positionNote = document.querySelector('#map-position-note');
  const sourceNote = positionNote.innerHTML;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const camera = {...defaultCamera};
  const pointers = new Map();

  let filter = filters[0];
  let mode = 'live';
  let selectedTime = new Date();
  let timeline;
  let timelineRequest;
  let scrubTimer;
  let timelinePaint = 0;
  let centerId = 'sun';
  let request;
  let page = 0;
  let tracks = [];
  let scaleTracks = sunTracks;
  let pathsVisible=true,visits;
  let width = 0;
  let height = 0;
  let projectedGuides = [];
  let highlighted;
  let running = !reduceMotion.matches;
  let demoRunning = running;
  let gestureMoved = false;
  let inView = false;
  let elapsed = 0;
  let lastFrame;
  let frameRequest;

  filterBar.innerHTML = filters.map(label =>
    `<button class="filter" type="button" data-orbit-filter="${label}" aria-pressed="${label === filter}">${label}</button>`
  ).join('');
  moonParent.replaceChildren(...parents.map(id => new Option(bodyById.get(id).name, id)));
  moonParent.value = 'jupiter';
  timeInput.value = selectedTime.toISOString().slice(0, 19);

  function drawPaths() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    if(projectBelt && beltScale && centerId==='sun' && [filters[0],'Asteroids','Planets'].includes(filter)){
      drawBelt(ctx,projectBelt,beltScale,mode==='demo'?elapsed*.22:0);
    }
    if(!pathsVisible)return;
    ctx.strokeStyle = '#cfacd4';
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 5]);
    for (const points of projectedGuides) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.stroke();
    }
    const ordered = highlighted
      ? [...tracks.filter(track => track.body.id !== highlighted), tracks.find(track => track.body.id === highlighted)].filter(Boolean)
      : tracks;
    for (const {body, points} of ordered) {
      const active = body.id === highlighted;
      ctx.strokeStyle = body.color;
      ctx.globalAlpha = active ? 0.72 : (highlighted ? 0.15 : 0.34);
      ctx.lineWidth = active ? 2 : 0.9;
      ctx.setLineDash(body.category === 'Comets' ? [4, 3] : body.category === 'Asteroids' ? [2, 3] : []);
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.stroke();

      // Emphasize the half of the orbit closer to the camera.
      ctx.globalAlpha = active ? 0.85 : (highlighted ? 0.11 : 0.36);
      ctx.beginPath();
      for (let i = 1; i < points.length; i++) {
        const [x1, y1, z1] = points[i - 1];
        const [x2, y2, z2] = points[i];
        if (z1 + z2 <= 0) continue;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  function moveMarkers() {
    for (const {body, points, marker, projectedPosition} of tracks) {
      let position = projectedPosition;
      if (mode === 'demo' && points.length) {
        const cycle = 11 + Math.log1p(body.period ?? 1) * 11;
        const progress = body.index * 0.381966 + 0.12 + (body.period ? elapsed / cycle : 0);
        const pathIndex = (progress - Math.floor(progress)) * samples;
        const index = Math.min(samples - 1, Math.floor(pathIndex));
        const percent = pathIndex - index;
        position = points[index].map((value, dimension) => value + (points[index + 1][dimension] - value) * percent);
      }
      if (!position) {
        marker.hidden = true;
        continue;
      }
      const [x, y, depth] = position;
      marker.hidden = x < 5 || x > width - 5 || y < 5 || y > height - 5;
      if(centerId==="sun"&&!marker.hidden)lightMarker(marker,x,y,depth,width,height,camera.zoom);
      marker.style.left = `${x}px`;
      marker.style.top = `${y}px`;
      marker.style.setProperty('--map-depth', String(Math.round(100 + depth * 70)));
      marker.style.setProperty('--map-marker-scale', String(3.4 / (3.4 - depth) * (planetOrbits[body.id] ? camera.zoom ** .54 : 1)));
    }
    visits?.update();
  }

  function layoutTracks() {
    if (!width || !height) return;
    const maxDistance = Math.max(...scaleTracks.map(body => body.axis * (1 + body.eccentricity)));
    const pivot = filter === 'Moons' ? Math.min(...scaleTracks.map(body => body.axis)) / 2 : 0.075;
    const scaleDistance = distance => Math.log1p(distance / pivot) / Math.log1p(maxDistance / pivot);
    beltScale=scaleDistance;
    const unit = filter === 'Moons' ? 1 : kmPerAu;
    const compress = vector => {
      const radius = Math.hypot(...vector);
      const factor = Math.min(1.65, scaleDistance(radius / unit)) / radius;
      return vector.map(value => value * factor);
    };
    for (const track of tracks) {
      if (mode === 'demo') {
        track.spacePoints = orbitPoints(track.body, scaleDistance);
        track.spacePosition = null;
      } else {
        track.spacePoints = track.state ? orbitFromState(track.state, centerId, samples).map(compress) : [];
        track.spacePosition = track.state ? compress(track.state.position) : null;
      }
    }
    projectScene();
  }

  function projectScene() {
    if (!width || !height) return;
    const project = cameraProjection(camera, width, height);
    projectBelt=project;
    projectedGuides = guideRings.map(points => points.map(project));
    for (const track of tracks) {
      track.points = track.spacePoints.map(project);
      track.projectedPosition = track.spacePosition ? project(track.spacePosition) : null;
    }
    drawPaths();
    moveMarkers();
  }

  function setZoom(zoom) {
    camera.zoom = clamp(zoom, ...zoomLimits);
    zoomValue.value = `${Math.round(camera.zoom * 100)}%`;
    zoomOut.disabled = camera.zoom <= zoomLimits[0];
    zoomIn.disabled = camera.zoom >= zoomLimits[1];
    projectScene();
  }

  function rotateView(dx, dy) {
    camera.yaw = (camera.yaw + dx) % tau;
    camera.pitch = clamp(camera.pitch + dy, -1.51, 1.51);
    projectScene();
  }

  function resetCamera() {
    Object.assign(camera, defaultCamera);
    setZoom(camera.zoom);
  }

  function setHighlight(id) {
    if (id === highlighted) return;
    highlighted = id;
    for (const item of [...markers.children, ...legend.querySelectorAll('[data-track]')]) {
      item.classList.toggle('is-highlighted', item.dataset.track === id);
    }
    drawPaths();
  }

  document.addEventListener('orbit-language', () => {updateMotion(); translateFilters();});

  function translateFilters() {
    const names = ['सभी पिंड','ग्रह','बौने ग्रह','क्षुद्रग्रह','धूमकेतु','चंद्रमा'];
    [...filterBar.children].forEach((button,i)=>button.textContent=tr(filters[i],names[i]));
  }

  function updateMotion() {
    const playback = mode === 'demo' || mode === 'timeline';
    motion.hidden = !playback;
    speedControl.hidden = !playback;
    motion.setAttribute('aria-pressed', String(running));
    motion.textContent = mode === 'timeline'
      ? (running ? tr('Ⅱ  Pause time-lapse','Ⅱ  समय-क्रम रोकें') : tr('▷  Play time-lapse','▷  समय-क्रम चलाएँ'))
      : (running ? tr('Ⅱ  Pause motion','Ⅱ  गति रोकें') : tr('▷  Play motion','▷  गति चलाएँ'));
    const animate = shouldAnimate();
    if (animate && !frameRequest) frameRequest = requestAnimationFrame(tick);
    if (!animate && frameRequest) {
      cancelAnimationFrame(frameRequest);
      frameRequest = undefined;
    }
    if (!animate) lastFrame = undefined;
  }

  function shouldAnimate() {
    return (mode === 'demo' || mode === 'timeline') && running && inView && !timelineRequest;
  }

  function tick(time) {
    // Holding a pointer or keyboard focus over a marker keeps its target in place.
    const holdingMarker = pointers.size > 0 || markers.matches(':hover') || markers.contains(document.activeElement);
    if (lastFrame != null && !holdingMarker && !document.hidden && width > 0 && height > 0 && !document.querySelector('dialog[open]')) {
      const delta = Math.min(time - lastFrame, 100) * speed.valueAsNumber;
      if (mode === 'timeline') advanceTimeline(delta, time);
      else {
        const previousStep=Math.floor(elapsed*15);
        elapsed += delta / 1000;
        if(previousStep!==Math.floor(elapsed*15))drawPaths();
        moveMarkers();
      }
    }
    const animate = shouldAnimate();
    lastFrame = animate ? time : undefined;
    frameRequest = animate ? requestAnimationFrame(tick) : undefined;
  }

  function timelineInstant() {
    const instant = timeline.frame == null
      ? timeline.start + (timeline.end - timeline.start) * timeline.progress
      : timeline.frames[timeline.frame];
    return new Date(instant);
  }

  function syncScrubber() {
    const date = timelineInstant();
    const progress = (date.getTime() - timeline.start) / (timeline.end - timeline.start);
    scrubber.value = Math.round(progress * scrubber.max);
    scrubber.setAttribute('aria-valuetext', utcLabel(date));
    scrubProgress.value = `${Math.round(progress * 100)}%`;
  }

  function advanceTimeline(delta, now) {
    const prior = timeline.frame;
    timeline.progress = Math.min(1, timeline.progress + delta / playbackDuration);
    timeline.frame = tracks.some(track => track.requiresHorizons)
      ? Math.floor(timeline.progress * (timeline.frames.length - 1))
      : null;
    if (timeline.progress === 1 || (timeline.frame == null ? now - timelinePaint >= 40 : timeline.frame !== prior)) {
      timelinePaint = now;
      refreshPositions(false);
    }
    if (timeline.progress === 1) {
      running = false;
      updateMotion();
    }
  }

  const statusLabels = {
    computed: 'Computed', estimate: 'Estimate', horizons: 'JPL Horizons',
    loading: 'Loading…', unavailable: 'Unavailable', retry: 'Try again'
  };

  function updatePositionStatus() {
    const statuses = Object.fromEntries(Object.keys(statusLabels).map(key => [key, 0]));
    for (const {row, state, status, typeLabel} of tracks) {
      const flag = state?.status ?? status;
      const label = mode === 'demo' ? typeLabel : statusLabels[flag];
      if (flag) statuses[flag]++;
      row.querySelector('small').textContent = label;
      row.setAttribute('aria-description', label);
      row.classList.toggle('map-position-missing', mode !== 'demo' && !state);
    }
    const plotted = statuses.computed + statuses.estimate + statuses.horizons;
    const summary = [
      `${plotted} orbiters plotted`,
      statuses.loading && `${statuses.loading} loading`,
      statuses.unavailable && `${statuses.unavailable} outside coverage`,
      statuses.retry && `${statuses.retry} need retry`
    ].filter(Boolean).join(' · ');
    if (ephemerisStatus.textContent !== summary) ephemerisStatus.textContent = summary;
  }

  function cancelRequest() {
    request?.controller.abort();
    request = undefined;
  }

  function refreshPositions(loadPoints = true) {
    if (mode === 'demo') {
      layoutTracks();
      return;
    }
    const date = mode === 'live' ? new Date() : mode === 'timeline' ? timelineInstant() : selectedTime;
    const model = positionsAt(date);
    const interval = moonInterval(model.julianDay);
    if (request && request.interval !== interval) cancelRequest();
    timeReadout.dateTime = date.toISOString();
    timeReadout.textContent = `${mode === 'live' ? 'Live · ' : ''}${utcLabel(date)}`;
    if (mode === 'timeline') syncScrubber();
    const pending = [];
    for (const track of tracks) {
      track.state = model.state(track.body);
      track.requiresHorizons = !track.state;
      if (track.state) continue;
      if (mode === 'timeline' && timeline.frame != null && track.timelineData) {
        track.state = timelineState(track.timelineData.samples?.[timeline.frame]);
        track.status = track.timelineData.status === 'retry' ? 'retry' : 'unavailable';
      } else if (mode === 'timeline' && running) {
        track.status = 'loading';
      } else if (track.interval === interval && track.samples) {
        track.state = interpolateMoon(track.samples, model.julianDay);
        track.status = track.samples.status;
      } else {
        track.status = 'loading';
        pending.push(track);
      }
    }
    updatePositionStatus();
    layoutTracks();
    if (loadPoints && inView && pending.length && !request) {
      request = {controller: new AbortController(), interval};
      void loadMoonPositions(pending, request);
    }
  }

  function cancelTimelineRequest() {
    timelineRequest?.controller.abort();
    timelineRequest = undefined;
  }

  function prepareTimelinePlayback() {
    if (!inView || timelineRequest) return;
    if (tracks.some(track => track.requiresHorizons)) {
      timeline.frame = Math.floor(timeline.progress * (timeline.frames.length - 1));
    }
    const pending = tracks.filter(track => track.requiresHorizons && (!track.timelineData || track.timelineData.status === 'retry'));
    if (!pending.length) {
      refreshPositions(false);
      updateMotion();
      return;
    }
    cancelRequest();
    timelineRequest = {controller: new AbortController(), parameters: timeline.parameters};
    updateMotion();
    void loadTimelineFrames(pending, timelineRequest);
  }

  async function loadTimelineFrames(pending, job) {
    const {signal} = job.controller;
    for (const track of pending) {
      if (signal.aborted) return;
      let result;
      try {
        result = await moonTimelineSamples(track.body, job.parameters, signal);
      } catch {
        result = {status: 'retry'};
      }
      if (signal.aborted) return;
      track.timelineData = result;
      refreshPositions(false);
    }
    if (timelineRequest === job) {
      timelineRequest = undefined;
      updateMotion();
    }
  }

  async function loadMoonPositions(pending, job) {
    const {signal} = job.controller;
    for (const track of pending) {
      if (signal.aborted) return;
      let result;
      try {
        result = await moonSamples(track.body, job.interval, signal);
      } catch {
        result = {status: 'retry'};
      }
      if (signal.aborted) return;
      track.samples = result;
      track.interval = job.interval;
      refreshPositions();
    }
    if (request === job) request = undefined;
  }

  function setTimeMode(nextMode) {
    if (mode === 'demo') demoRunning = running;
    mode = nextMode;
    const demo = mode === 'demo';
    running = demo && demoRunning;
    liveButton.setAttribute('aria-pressed', String(mode === 'live'));
    showDateButton.setAttribute('aria-pressed', String(mode === 'date'));
    demoButton.setAttribute('aria-pressed', String(demo));
    timelineButton.setAttribute('aria-pressed', String(mode === 'timeline'));
    timelinePanel.hidden = mode !== 'timeline';
    const motionHost = mode === 'timeline' ? timelineSlider : mapHead;
    if (motion.parentElement !== motionHost) {
      if (mode === 'timeline') motionHost.prepend(motion);
      else motionHost.append(motion);
    }
    if (mode === 'timeline') timelineFooter.append(speedControl);
    else if (speedControl.parentElement !== cameraControls) cameraControls.insertBefore(speedControl, resetView);
    timeReadout.hidden = demo;
    ephemerisStatus.hidden = demo;
    positionNote.innerHTML = demo
      ? 'Demo motion uses illustrative orbital phases and speeds. Choose Live now or Show date for computed positions.'
      : sourceNote;
    for (const track of tracks) {
      track.state = null;
      track.samples = null;
      track.status = 'loading';
    }
    cancelRequest();
    cancelTimelineRequest();
    clearTimeout(scrubTimer);
    updateMotion();
    if (demo) updatePositionStatus();
    refreshPositions();
  }

  function applyTimelineRange(start, end) {
    const duration = end - start;
    const intervals = Math.min(maxTimelineIntervals, Math.max(1, Math.floor(duration / 1000)));
    timeline = {start, end, ...timelineSchedule(start, end, intervals), progress: 0, frame: 0};
    for (const track of tracks) track.timelineData = null;
    timelineStart.dateTime = new Date(start).toISOString();
    timelineStart.textContent = utcLabel(new Date(start));
    timelineEnd.dateTime = new Date(end).toISOString();
    timelineEnd.textContent = utcLabel(new Date(end));
    setTimeMode('timeline');
  }

  function pauseTimeline() {
    running = false;
    cancelTimelineRequest();
    updateMotion();
  }

  function render() {
    const moons = filter === 'Moons';
    const center = bodyById.get(moons ? moonParent.value : 'sun');
    centerId = center.id;
    moonTools.hidden = !moons;
    viewLabel.textContent = `${center.name.toUpperCase()}-CENTERED VIEW`;
    for (const button of filterBar.children) {
      button.setAttribute('aria-pressed', String(button.dataset.orbitFilter === filter));
    }

    scaleTracks = moons ? moonTracks(center.id) : sunTracks;
    const keyword = normalizeMoon(query.value);
    const matches = moons
      ? scaleTracks.filter(body => normalizeMoon(body.name).includes(keyword) || normalizeMoon(body.designation || '').includes(keyword))
      : scaleTracks.filter(body => filter === filters[0] || body.category === filter);
    const first = page * moonPageSize;
    const visible = moons ? matches.slice(first, first + moonPageSize) : matches;
    previous.disabled = first === 0;
    next.disabled = first + moonPageSize >= matches.length;
    range.textContent = matches.length ? `${first + 1}–${first + visible.length} of ${matches.length}` : '0 matches';
    count.textContent = moons ? `${visible.length} ${visible.length === 1 ? 'moon' : 'moons'}` : `${visible.length + 1} objects`;

    cancelRequest();
    cancelTimelineRequest();
    tracks = visible.map(body => {
      const marker = objectButton(body, true);
      const row = objectButton(body, false);
      marker.hidden = true;
      return {body, marker, row, typeLabel: row.querySelector('small').textContent, spacePoints: [], points: []};
    });
    markers.replaceChildren(objectButton(center, true, true), ...tracks.map(track => track.marker));
    legend.replaceChildren(objectButton(center, false), ...tracks.map(track => track.row));
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'map-list-empty';
      empty.textContent = 'No moons match this search.';
      legend.append(empty);
    }
    highlighted = undefined;
    refreshPositions();
    if (mode === 'timeline' && running) prepareTimelinePlayback();
  }

  function nearestTrack(event) {
    if(!pathsVisible)return null;
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let nearest;
    let threshold = 7 ** 2;
    for (const track of tracks) {
      for (let i = 1; i < track.points.length; i++) {
        const distance = distanceToSegmentSquared(x, y, track.points[i - 1], track.points[i]);
        if (distance < threshold) {
          threshold = distance;
          nearest = track;
        }
      }
    }
    return nearest;
  }

  canvas.addEventListener('pointermove', event => {
    if (pointers.size) return;
    const track = nearestTrack(event);
    canvas.style.cursor = track ? 'pointer' : 'grab';
    setHighlight(track?.body.id);
  });
  canvas.addEventListener('pointerleave', () => setHighlight(undefined));
  canvas.addEventListener('click', event => nearestTrack(event)?.marker.click());

  map.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    if (!pointers.size) gestureMoved = false;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (pointers.size < 2) return;
    gestureMoved = true;
    map.classList.add('is-dragging');
    setHighlight(undefined);
    for (const id of pointers.keys()) map.setPointerCapture(id);
  });

  map.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (!gestureMoved && Math.hypot(dx, dy) < 5) return;
    if (!gestureMoved) {
      gestureMoved = true;
      map.classList.add('is-dragging');
      map.setPointerCapture(event.pointerId);
      setHighlight(undefined);
    }
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(point.x - other.x, point.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (before > 1 && after > 1) setZoom(camera.zoom * after / before);
    } else {
      rotateView(dx * 0.009, dy * 0.009);
    }
    point.x = event.clientX;
    point.y = event.clientY;
  });

  function endPointer(event) {
    if (pointers.delete(event.pointerId) && !pointers.size) map.classList.remove('is-dragging');
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  map.addEventListener('click', event => {
    if (!gestureMoved || !event.detail) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  map.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    setZoom(camera.zoom * Math.exp(-delta * 0.0016));
  }, {passive:false});

  const viewKeys = {
    ArrowLeft: () => rotateView(-0.15, 0),
    ArrowRight: () => rotateView(0.15, 0),
    ArrowUp: () => rotateView(0, -0.15),
    ArrowDown: () => rotateView(0, 0.15),
    '+': () => setZoom(camera.zoom * 1.2),
    '=': () => setZoom(camera.zoom * 1.2),
    '-': () => setZoom(camera.zoom / 1.2),
    Home: resetCamera
  };
  map.addEventListener('keydown', event => {
    if (event.target !== map || event.altKey || event.ctrlKey || event.metaKey) return;
    const action = viewKeys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
  zoomOut.addEventListener('click', () => setZoom(camera.zoom / 1.25));
  zoomIn.addEventListener('click', () => setZoom(camera.zoom * 1.25));
  resetView.addEventListener('click', resetCamera);
  speed.addEventListener('input', () => {
    speedValue.value = `${speed.valueAsNumber}×`;
    speed.setAttribute('aria-valuetext', speedValue.value);
  });

  for (const container of [markers, legend]) {
    const setFromTarget = event => setHighlight(event.target.closest('[data-track]')?.dataset.track);
    container.addEventListener('pointerover', setFromTarget);
    container.addEventListener('focusin', setFromTarget);
    container.addEventListener('pointerleave', () => setHighlight(undefined));
    container.addEventListener('focusout', () => setHighlight(undefined));
  }

  filterBar.addEventListener('click', event => {
    const button = event.target.closest('[data-orbit-filter]');
    if (!button || button.dataset.orbitFilter === filter) return;
    filter = button.dataset.orbitFilter;
    render();
  });
  moonParent.addEventListener('change', () => {
    query.value = '';
    page = 0;
    render();
  });
  query.addEventListener('input', () => {
    page = 0;
    render();
  });
  previous.addEventListener('click', () => {
    page--;
    render();
    if (previous.disabled) next.focus();
  });
  next.addEventListener('click', () => {
    page++;
    render();
    if (next.disabled) previous.focus();
  });
  timeForm.addEventListener('submit', event => {
    event.preventDefault();
    const date = new Date(`${timeInput.value}Z`);
    if (!Number.isFinite(date.getTime())) return;
    selectedTime = date;
    setTimeMode('date');
  });
  liveButton.addEventListener('click', () => {
    timeInput.value = new Date().toISOString().slice(0, 19);
    setTimeMode('live');
  });
  demoButton.addEventListener('click', () => setTimeMode('demo'));
  timelineButton.addEventListener('click', () => {
    if (timeline) {
      if (mode !== 'timeline') setTimeMode('timeline');
      return;
    }
    const baseTime = mode === 'date' ? selectedTime.getTime() : Date.now();
    const start = Math.min(Math.floor(baseTime / 1000) * 1000, maxTimelineTime - 1000);
    const end = Math.min(start + 7 * 86400000, maxTimelineTime);
    startInput.value = utcInput(start);
    endInput.value = utcInput(end);
    applyTimelineRange(start, end);
  });
  timelineForm.addEventListener('input', () => {
    timelineError.textContent = '';
  });
  timelineForm.addEventListener('submit', event => {
    event.preventDefault();
    const start = Date.parse(`${startInput.value}Z`);
    const end = Date.parse(`${endInput.value}Z`);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
      timelineError.textContent = 'Choose an end time after the start time.';
      return;
    }
    timelineError.textContent = '';
    applyTimelineRange(start, end);
  });
  scrubber.addEventListener('input', () => {
    const progress = scrubber.valueAsNumber / Number(scrubber.max);
    pauseTimeline();
    cancelRequest();
    timeline.progress = progress;
    timeline.frame = null;
    refreshPositions(false);
    clearTimeout(scrubTimer);
    scrubTimer = setTimeout(refreshPositions, 220);
  });
  motion.addEventListener('click', () => {
    // The controls can enter view before the intersection observer has reported it.
    const bounds = mapFrame.getBoundingClientRect();
    inView = bounds.bottom > 0 && bounds.top < document.documentElement.clientHeight;
    if (mode === 'timeline') {
      if (running) {
        pauseTimeline();
        timeline.progress = (timelineInstant().getTime() - timeline.start) / (timeline.end - timeline.start);
        refreshPositions();
      } else {
        clearTimeout(scrubTimer);
        cancelRequest();
        if (timeline.progress === 1) {
          timeline.progress = 0;
          timeline.frame = 0;
        }
        running = true;
        timelinePaint = 0;
        prepareTimelinePlayback();
        refreshPositions(false);
      }
      return;
    }
    running = !running;
    updateMotion();
  });
  reduceMotion.addEventListener('change', () => {
    demoRunning = !reduceMotion.matches;
    if (mode === 'demo') running = demoRunning;
    if (mode === 'timeline' && reduceMotion.matches) pauseTimeline();
    updateMotion();
  });
  new ResizeObserver(([entry]) => {
    ({width, height} = entry.contentRect);
    const pixelRatio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    layoutTracks();
  }).observe(map);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) {
      refreshPositions();
      if (mode === 'timeline' && running) prepareTimelinePlayback();
    } else {
      cancelRequest();
      cancelTimelineRequest();
    }
    updateMotion();
  }).observe(classicFrame);
  setInterval(() => {
    if (mode === 'live' && inView && !document.hidden) refreshPositions();
  }, 5000);

  visits=mountVisits(classicFrame,map,legend,{
    paths(value){pathsVisible=value;drawPaths()},
    epoch(){return mode==='timeline'?timelineInstant():mode==='date'?selectedTime:new Date()},
    demo(){return mode==='demo'},
    reveal(id){
      const old=filter;
      if(!markers.querySelector('[data-track="'+id+'"]')){
        filter='Planets';render();
      }
      return ()=>{if(old!==filter){filter=old;render()}};
    }
  });
  render();
  // Apply deep links only after the map and its controls are ready.
  const incoming = new URLSearchParams(location.search);
  function readInstant(key) {
    const raw = incoming.get(key);
    if (!raw || !/^-?\d{1,13}$/.test(raw)) return null;
    const value = Number(raw);
    return value >= Date.UTC(1900, 0, 1) && value <= maxTimelineTime ? value : null;
  }
  const moment = readInstant('moment');
  const from = readInstant('from'), to = readInstant('to');
  if (incoming.get('mode') === 'date' && moment !== null) {
    selectedTime = new Date(moment);
    timeInput.value = utcInput(moment);
    setTimeMode('date');
  } else if (incoming.get('mode') === 'timeline' && from !== null && to !== null && from < to) {
    startInput.value = utcInput(from);
    endInput.value = utcInput(to);
    applyTimelineRange(from, to);
  }
  setZoom(camera.zoom);
  updateMotion();
}
