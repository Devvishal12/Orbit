import { bodies, notes } from './data.js';
import { planetDetails, planetFactSource } from './planets.js';
import { smallBodyDetails, smallBodyOrbitSource } from './small-bodies.js';
import { solarComposition, solarLayers, solarMissions, solarSources } from './sun.js';
import { moonCatalogSource, moonsByPlanet } from './moons.js';
import { moonFacts, moonOrbitSource, moonPhysicalSource, moonEstimateBase } from './moon-facts.js';
import { meteorites } from './meteorite-profiles.js';
import { fullProfileUrl } from './profile-links.js';
import { additionalJourneys } from './lab-missions.js';
import { worldResearch, missionResearch, officialMissionUrl } from './profile-research.js';

const params = new URLSearchParams(location.search);
const requested = params.get('object');
const parent = params.get('parent');
const get = selector => document.querySelector(selector);
const nameHeading = get('#object-name');
const description = get('#object-description');
const chapters = get('.earth-profile-chapters');
const strip = get('.earth-section-links');
const nasa = 'https://science.nasa.gov/';
const labels = { sun: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', moon: 'Natural satellite',
  asteroid: 'Asteroid', comet: 'Comet', spacecraft: 'Spacecraft and satellites', meteorite: 'Meteorite' };
const number = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 });
const quantity = (value, unit = '') => Number.isFinite(value) ? `${number.format(value)}${unit ? ' ' + unit : ''}` : null;
const atlas = new Map(bodies.map(body => [body.id, body]));
const planetReference = {
  mercury: [0.3301, 3.7, .2056], venus: [4.8673, 8.87, .0068],
  mars: [0.6417, 3.71, .0934], jupiter: [1898.13, 24.79, .0489],
  saturn: [568.32, 10.44, .0565], uranus: [86.811, 8.87, .0457],
  neptune: [102.409, 11.15, .0113],
};
const orbitalDistances = {
  mercury: .38710, venus: .72334, mars: 1.52371, jupiter: 5.20289,
  saturn: 9.53668, uranus: 19.18916, neptune: 30.06992,
};
const missionJourneys = new Map(additionalJourneys.map(journey => [journey.name.toLowerCase(), journey]));
const sections = [];
const useful = value => value !== null && value !== undefined && value !== '';
const normalize = value => value.toLowerCase();
const moonRows = Object.entries(moonsByPlanet).flatMap(([planet, rows]) => rows
  .map(([name, designation, year]) => ({ id: name || designation, name: name || designation, parent: planet,
    designation, year, category: 'moon' }))
  .filter(row => row.id));

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (useful(text)) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(label, url) {
  const anchor = node('a', label);
  anchor.href = url;
  return anchor;
}

function section(id, title) {
  const element = node('section');
  element.id = id;
  element.append(node('h2', title));
  chapters.append(element);
  sections.push([id, title]);
  return element;
}

function facts(rows, list = node('dl', null, 'earth-fact-grid')) {
  for (const [label, value] of Object.entries(rows)) {
    if (!useful(value)) continue;
    const group = node('div');
    group.append(node('dt', label), node('dd', value));
    list.append(group);
  }
  return list;
}

function list(rows, className) {
  const items = node('ul', null, className);
  for (const [label, url] of rows) {
    const item = node('li');
    item.append(link(label, url));
    items.append(item);
  }
  return items;
}

function missions(rows) {
  const items = node('ul', null, 'earth-profile-missions');
  for (const [title, agency, summary, url] of rows) {
    const item = node('li');
    item.append(url ? link(title, url) : node('strong', title), node('p', `${agency} · ${summary}`));
    items.append(item);
  }
  return items;
}

function orbitDemo(container, period, eccentricity = 0) {
  if (!(period > 0) || !Number.isFinite(eccentricity) || eccentricity < 0 || eccentricity >= 1) return;
  const panel = node('div', null, 'earth-orbit-control');
  const canvas = node('canvas');
  canvas.width = 640;
  canvas.height = 260;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const range = node('input');
  range.type = 'range';
  range.id = 'object-orbital-phase';
  range.min = 0;
  range.max = 1000;
  range.value = 0;
  const label = node('label', 'Orbital phase');
  label.htmlFor = range.id;
  const output = node('output');
  output.setAttribute('for', range.id);
  label.append(output, range);
  panel.append(canvas, node('p', 'Drag or use the slider. The orbit is shown schematically, with sizes and inclination simplified.', 'earth-chart-note'), label);
  container.append(panel);
  function draw() {
    const fraction = range.valueAsNumber / 1000;
    const mean = fraction * Math.PI * 2;
    let low = 0;
    let high = Math.PI * 2;
    for (let i = 0; i < 32; i++) {
      const middle = (low + high) / 2;
      if (middle - eccentricity * Math.sin(middle) < mean) low = middle;
      else high = middle;
    }
    const phase = (low + high) / 2;
    const radiusX = 216;
    const radiusY = 82 * Math.sqrt(1 - eccentricity * eccentricity);
    const dot = (x, y, radius, color) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    ctx.clearRect(0, 0, 640, 260);
    ctx.beginPath();
    ctx.ellipse(320, 130, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#8399b5';
    ctx.lineWidth = 2;
    ctx.stroke();
    dot(320 + eccentricity * radiusX, 130, 13, '#ffc084');
    dot(320 + Math.cos(phase) * radiusX, 130 + Math.sin(phase) * radiusY, 8, '#81c4ff');
    output.textContent = `${quantity(period * fraction, 'days')} elapsed`;
  }
  range.addEventListener('input', draw);
  function scrub(event) {
    const bounds = canvas.getBoundingClientRect();
    range.value = Math.max(0, Math.min(1000, Math.round(1000 * (event.clientX - bounds.left) / bounds.width)));
    draw();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    scrub(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (canvas.hasPointerCapture(event.pointerId)) scrub(event);
  });
  draw();
}

function fillPhotograph(figure, photograph, onError) {
  const img = figure.querySelector('img');
  const caption = figure.querySelector('figcaption');
  img.alt = photograph.title;
  img.onerror = () => {
    img.onload = null;
    onError();
  };
  img.onload = () => {
    figure.hidden = false;
    caption.replaceChildren(node('strong', photograph.title + '. '), link((photograph.credit ?? 'NASA archive') + ' ↗', photograph.source));
    get('.object-profile-card').hidden = false;
  };
  img.src = photograph.file;
}

function showImage(item, info, photos) {
  const figure = get('#object-image');
  const img = figure.querySelector('img');
  function showReferenceView() {
    const paths = [...new Set([item.localImage, info?.art && `assets/${info.art}.webp`].filter(Boolean))];
    if (!paths.length) return;
    img.alt = item.name;
    img.onerror = () => {
      if (paths.length) img.src = paths.shift();
      else figure.hidden = true;
    };
    img.onload = () => {
      figure.hidden = false;
      const caption = figure.querySelector('figcaption');
      if (item.imageCredit && item.imageRecord) caption.replaceChildren(link(item.imageCredit, item.imageRecord));
      else caption.textContent = 'ORBIT reference view. Rendering and color may vary from direct imagery.';
      get('.object-profile-card').hidden = false;
    };
    img.src = paths.shift();
  }
  if (photos.length) fillPhotograph(figure, photos[0], showReferenceView);
  else showReferenceView();
}

function gallery(photos) {
  const photosSection = section('gallery', 'Image gallery');
  const grid = node('div', null, 'earth-space-gallery');
  photosSection.append(grid);
  for (const photograph of photos) {
    const figure = node('figure', null, 'earth-space-photo');
    const img = node('img');
    img.width = 560;
    img.height = 420;
    img.loading = 'lazy';
    img.decoding = 'async';
    figure.append(img, node('figcaption'));
    grid.append(figure);
    fillPhotograph(figure, photograph, () => figure.remove());
  }
}

function catalog(records, filter) {
  const category = Object.hasOwn(labels, filter) ? filter : null;
  nameHeading.textContent = category ? `${labels[category]} profiles` : 'Solar System profiles';
  description.textContent = 'Find a world, moon, spacecraft or recovered meteorite in the ORBIT catalog.';
  get('.earth-profile-links a').href = 'index.html';
  get('.earth-profile-links a').textContent = '← Dashboard';
  chapters.append(list(Object.entries(labels).map(([key, value]) => [value, `object-profile.html?category=${key}`]), 'profile-related'));
  const listing = section('profiles', 'Find a profile');
  const input = node('input');
  input.type = 'search';
  const label = node('label', 'Search by name', 'profile-catalog-search');
  label.append(input);
  const results = node('div');
  listing.append(label, results);
  const choices = records.filter(item => !category || item.category === category);
  const count = node('p');
  count.setAttribute('role', 'status');
  listing.append(count);
  function search() {
    const query = normalize(input.value.trim());
    const found = choices.filter(item => normalize(item.name).includes(query));
    results.replaceChildren(list(found.map(item => [
      item.parent && item.category === 'moon' ? `${item.name} · ${item.parent}` : item.name,
      fullProfileUrl(item.id, item.parent),
    ]), 'profile-related'));
    count.textContent = `${found.length} profiles`;
  }
  input.addEventListener('input', search);
  search();
}

function linkProfileMentions(current, catalog) {
  const destinations = new Map();
  for (const item of catalog) {
    const url = fullProfileUrl(item.id, item.parent);
    for (const name of new Set([item.name, item.id])) {
      if (!/^[A-Z][\p{L}\p{N}’(). –'-]+$/u.test(name)) continue;
      if (destinations.has(name) && destinations.get(name) !== url) destinations.set(name, null);
      else destinations.set(name, url);
    }
  }

  const currentUrl = fullProfileUrl(current.id, current.parent);
  const names = [...destinations.keys()].filter(name => {
    const url = destinations.get(name);
    return url && url !== currentUrl && name !== current.id && name !== current.name;
  }).sort((a, b) => b.length - a.length);
  if (!names.length) return;
  const escaped = names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const namesPattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const linked = new Set();

  const paragraphs = chapters.querySelectorAll('section:not(#sources) p');
  const values = chapters.querySelectorAll('section:not(#sources) dd');
  for (const element of [description, ...paragraphs, ...values]) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
      acceptNode: text => text.parentElement.closest('a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (const text of texts) {
      const fragment = document.createDocumentFragment();
      let offset = 0;
      for (const match of text.data.matchAll(namesPattern)) {
        const url = destinations.get(match[0]);
        if (linked.has(url)) continue;
        fragment.append(text.data.slice(offset, match.index), link(match[0], url));
        linked.add(url);
        offset = match.index + match[0].length;
      }
      if (offset) {
        fragment.append(text.data.slice(offset));
        text.replaceWith(fragment);
      }
    }
  }
}

function render(item, photos) {
  const key = normalize(item.id);
  const info = atlas.get(key);
  const research = worldResearch[key];
  const planet = planetDetails[key];
  const small = smallBodyDetails[key];
  const moonParent = item.parent ?? item.parentId?.toLowerCase();
  const moon = item.category === 'moon' ? moonFacts[moonParent]?.[item.id] : null;
  const name = item.id === 'sat-25544' ? 'International Space Station' : info?.name ?? item.name;
  const sources = new Map();
  const cite = (label, url) => { if (url) sources.set(url, label); };
  if (research?.source) cite('Agency fact sheet', research.source);
  for (const [label, url] of research?.sources ?? []) cite(label, url);
  if (info?.source) cite(`${name} overview`, info.source.startsWith('http') ? info.source : nasa + info.source);
  document.title = `${name} — ORBIT Object Profiles`;
  nameHeading.textContent = name;
  const category = get('#object-category');
  category.textContent = item.type ?? info?.type ?? labels[item.category];
  category.hidden = false;
  description.textContent = info?.description ?? item.description ??
    `${name} is a natural satellite cataloged in the ${moonParent} system.`;

  const physical = moon?.physical;
  const [mass, gravity, planetEccentricity] = planetReference[key] ?? [];
  const surface = ['jupiter', 'saturn', 'uranus', 'neptune'].includes(key) ? 'Cloud-level gravity' : 'Surface gravity';
  const basics = {
    'Mean radius': quantity(physical?.[0] ?? item.radiusKm, 'km'),
    'Mean density': quantity(physical?.[1], 'g/cm³'),
    'Mass': quantity(mass, '× 10²⁴ kg'),
    [surface]: quantity(gravity, 'm/s²'),
    'Gravitational parameter': quantity(physical?.[2], 'km³/s²'),
    ...(info?.facts ?? item.facts),
  };
  if (moon?.diameterEstimate) basics['Estimated diameter'] = quantity(moon.diameterEstimate, 'km');
  if (moon?.absoluteMagnitude != null) basics['Absolute magnitude (H)'] = quantity(moon.absoluteMagnitude);
  const period = moon?.orbit?.[1] ?? item.orbitalPeriodDays ?? (small?.orbit?.[5] ? small.orbit[5] * 365.25 : null);
  const spin = item.siderealRotationHours;
  const motion = {
    [item.category === 'spacecraft' ? 'Target or reference body' : 'Orbits']: item.parentId ?? moonParent,
    'Sidereal orbital period': quantity(period, 'days'),
    'Sidereal rotation': Number.isFinite(spin) ? quantity(Math.abs(spin), spin < 0 ? 'h · retrograde' : 'h') : null,
    'Axial tilt': quantity(item.axialTiltDeg, '°'),
  };
  const metadata = { 'Agency': item.agency, 'Launch date': item.launchDate, 'Mission status': item.status,
    'NORAD catalog ID': item.id.startsWith('sat-') ? item.id.slice(4) : null };
  const quick = Object.fromEntries(Object.entries({ ...basics, ...motion, ...metadata }).filter(([, value]) => useful(value)).slice(0, 8));
  facts(quick, get('.earth-profile-stats'));
  get('.object-profile-card').hidden = !Object.keys(quick).length;
  showImage(item, info, photos);

  get('#object-viewer').href = item.category === 'meteorite' ? 'asteroids-comets.html' : 'solar-system.html#system';
  if (item.category === 'meteorite') get('#object-viewer').textContent = 'Asteroids & comets ↗';
  if (item.viewable && item.category !== 'meteorite') {
    const query = new URLSearchParams({ focus: item.id });
    if (item.parent) query.set('parent', item.parent);
    get('#object-viewer').href = 'solar-system.html?' + query + '#system';
    get('#object-viewer').textContent = `View ${name} in 3D ↗`;
  }

  if (Object.values(basics).some(useful) || small?.dimensions) {
    const physicalSection = section('properties', item.category === 'meteorite' ? 'Recovery and classification' : 'Size and physical properties');
    physicalSection.append(facts(basics));
    if (small?.dimensions) physicalSection.append(node('p', small.dimensions));
  }
  if (item.category === 'spacecraft') {
    const mission = section('mission', 'Mission and operations');
    const journey = missionJourneys.get(key);
    const [official, purpose, milestones] = missionResearch[key] ?? [];
    const missionUrl = journey?.href ?? officialMissionUrl(official);
    if (journey?.stops[0]?.[0]) metadata['Launch date'] ??= journey.stops[0][0];
    if (Object.values(metadata).some(useful)) mission.append(facts(metadata));
    if (purpose) mission.append(node('p', purpose));
    if (missionUrl) {
      mission.append(link('Official mission profile ↗', missionUrl));
      cite('Official mission profile', missionUrl);
    }
    if (journey?.stops.length || milestones) {
      const timeline = section('timeline', 'Mission milestones');
      if (journey?.stops.length) {
        const unique = new Set();
        const rows = {};
        for (const [date, target, event] of journey.stops) {
          const entry = `${date} · ${event}`;
          if (unique.has(entry)) continue;
          unique.add(entry);
          rows[entry] = target;
        }
        timeline.append(facts(rows));
      }
      if (milestones) timeline.append(node('p', milestones));
    }
    if (item.parentId === 'Earth') {
      mission.append(node('p', 'The track shown in ORBIT depends on recent orbital elements when the spacecraft is modeled as an Earth orbiter. Older elements are less reliable for current ground tracks.'));
    } else mission.append(node('p', 'The 3D map displays trajectory information where samples are available. Mission phases and flybys may use different reference bodies.'));
    cite('NASA mission directory', nasa + 'missions/');
    if (item.id === 'sat-25544') {
      mission.append(node('p', 'The ISS provides a long-duration microgravity laboratory. Its crews conduct experiments in human physiology, materials, biology and Earth observation. Permanent human occupation began in November 2000.'));
      cite('NASA International Space Station', 'https://www.nasa.gov/international-space-station/');
    }
    cite('JPL Horizons trajectory data', 'https://ssd.jpl.nasa.gov/horizons/');
    if (metadata['NORAD catalog ID']) cite('CelesTrak orbital elements', `https://celestrak.org/NORAD/elements/gp.php?CATNR=${metadata['NORAD catalog ID']}&FORMAT=TLE`);
    else if (item.source) cite('Mission profile', item.source);
  }
  if (Object.values(motion).some(useful) || small?.orbit || moon?.orbit) {
    const orbit = section('orbit', item.category === 'spacecraft' ? 'Trajectory' : 'Orbit and rotation');
    let eccentricity = planetEccentricity;
    if (planetEccentricity != null) {
      const axis = orbitalDistances[key];
      Object.assign(motion, {
        'Mean orbital distance': quantity(axis, 'AU'),
        'Approximate perihelion': quantity(axis * (1 - planetEccentricity), 'AU'),
        'Approximate aphelion': quantity(axis * (1 + planetEccentricity), 'AU'),
        'Eccentricity': quantity(planetEccentricity),
      });
      cite('JPL approximate planetary elements', 'https://ssd.jpl.nasa.gov/planets/approx_pos.html');
    }
    if (small?.orbit) {
      const [axis, near, far, eccentric, inclination] = small.orbit;
      Object.assign(motion, { 'Semi-major axis': quantity(axis, 'AU'), 'Perihelion': quantity(near, 'AU'),
        'Aphelion': quantity(far, 'AU'), 'Eccentricity': quantity(eccentric), 'Inclination to the ecliptic': quantity(inclination, '°') });
      eccentricity = eccentric;
      if (small.orbitNote) orbit.append(node('p', small.orbitNote));
    }
    if (moon?.orbit) {
      const [axis, , eccentric, inclination, frame] = moon.orbit;
      Object.assign(motion, { 'Semi-major axis': quantity(axis, 'km'), 'Eccentricity': quantity(eccentric),
        'Orbital inclination': inclination == null ? null : `${quantity(inclination, '°')} (${frame})` });
      eccentricity = eccentric;
    }
    if (moon?.ringDistance) motion['Orbital distance'] = quantity(moon.ringDistance, 'km');
    orbit.append(facts(motion));
    orbitDemo(orbit, period, eccentricity);
    if (item.approximate) orbit.append(node('p', 'Some 3D viewer parameters are approximate.', 'earth-source-note'));
  }
  if (planet) {
    const atmosphere = section('atmosphere', 'Atmosphere and climate');
    atmosphere.append(node('p', planet.atmosphere), node('p', planet.climate), facts({ 'Reference temperature': planet.temperature }));
    cite('NASA planetary fact sheets', planetFactSource);
  }
  if (item.category === 'sun') {
    const structure = section('structure', 'Composition and solar layers');
    structure.append(node('p', solarComposition));
    for (const layer of solarLayers) {
      const details = node('details', null, 'profile-layer');
      details.append(node('summary', layer.name), node('p', layer.region), node('p', layer.temperature),
        node('p', layer.composition), node('p', layer.role));
      structure.append(details);
      cite(layer.name, layer.source);
    }
    const activity = section('activity', 'Magnetic activity and solar wind');
    activity.append(node('p', 'Differential rotation stretches magnetic fields across the solar surface. Active regions can produce flares and coronal mass ejections. The solar wind expands outward to form the heliosphere.'));
    cite('Solar composition', solarSources.composition);
    cite('Solar storms and flares', solarSources.flares);
  }
  if (small?.composition) section('composition', 'Composition and surface').append(node('p', small.composition));
  if (small?.discovery || item.year || moon?.discovery?.[0]) {
    const discovery = section('discovery', 'Discovery and identification');
    if (small?.discovery?.[1]) discovery.append(node('p', small.discovery[1]));
    discovery.append(facts({ 'Discovery year': small?.discovery?.[0] ?? item.year, 'Discovered by': moon?.discovery?.[0],
      'Provisional designation': item.designation, 'IAU satellite number': moon?.discovery?.[1] }));
  }
  for (const [index, [title, text]] of (research?.chapters ?? []).entries()) {
    section('research-' + (index + 1), title).append(node('p', text));
  }
  if (info?.highlight || item.significance) section('features', 'Notable features').append(node('p', info?.highlight ?? item.significance));

  const relatedMoons = moonRows.filter(row => row.parent === key);
  if (relatedMoons.length) {
    const moons = section('moons', 'Natural satellites');
    moons.append(node('p', `${relatedMoons.length} entries in ORBIT’s satellite catalog.`),
      list(relatedMoons.map(row => [row.name, fullProfileUrl(row.id, row.parent)]), 'profile-related'));
    cite('JPL satellite discovery catalog', moonCatalogSource);
  }
  if (item.category === 'moon') {
    cite('JPL satellite discovery catalog', moonCatalogSource);
    cite('JPL mean orbital elements', moonOrbitSource);
    cite('JPL physical parameters', moonPhysicalSource);
    if (moon?.diameterEstimate) cite('Published diameter estimates', moonEstimateBase + moonParent + 'moons');
  }
  const explorations = item.category === 'sun' ? solarMissions : (planet?.missions ?? small?.missions ?? []);
  if (explorations.length || small?.observations?.length) {
    const exploration = section('exploration', 'Missions and observations');
    exploration.append(missions([...explorations, ...(small?.observations ?? [])]));
  }
  if (small?.designation) cite('JPL Small-Body Database', smallBodyOrbitSource(small.designation));
  else if (['dwarf', 'asteroid', 'comet'].includes(item.category)) cite('JPL Small-Body Database', smallBodyOrbitSource(item.name));
  if (item.category === 'meteorite') {
    cite('Meteoritical Bulletin Database record', item.source);
    cite('NASA guide to meteors and meteorites', nasa + 'solar-system/meteors-meteorites/');
    const entry = notes.find(([question]) => question.startsWith('Asteroid, comet'));
    if (entry) section('classification', 'Meteoroids, meteors and meteorites').append(node('p', entry[1]));
  }
  if (photos.length > 1) gallery(photos.slice(1));
  if (item.category === 'moon' && !moon?.physical && !moon?.diameterEstimate && !item.radiusKm) {
    const coverage = section('measurements', 'Measurement coverage');
    coverage.append(node('p', 'The discovery catalog identifies this satellite, but a measured size is not available in the referenced physical-parameter table. Orbit estimates can change as observations improve.'));
  }
  const answers = Object.entries({ ...basics, ...motion, ...metadata }).filter(([, value]) => useful(value)).slice(0, 4);
  if (answers.length) {
    const faq = section('quick-answers', 'Quick answers');
    for (const [label, value] of [...(research?.answers ?? []), ...answers]) {
      const disclosure = node('details');
      disclosure.append(node('summary', label), node('p', value));
      faq.append(disclosure);
    }
  }
  if (sources.size) section('sources', 'Sources').append(list([...sources].map(([url, label]) => [label, url]), 'earth-profile-sources'));
  if (sections.length) {
    strip.append(...sections.map(([id, label]) => link(label, '#' + id)));
    get('.earth-profile-index').hidden = false;
    void import('./earth-section-nav.js').then(() => {
      const target = document.getElementById(location.hash.slice(1));
      if (target) requestAnimationFrame(() => target.scrollIntoView());
    });
  }
}

try {
  const response = await fetch('./assets/object-profiles.json');
  if (!response.ok) throw new Error('Profile data unavailable');
  const records = await response.json();
  const registered = new Map(records.map(item => [normalize(item.id), { ...item, viewable: true }]));
  const iss = registered.get('sat-25544');
  if (iss) Object.assign(iss, {
    name: 'International Space Station',
    localImage: './assets/iss-atlantis.webp',
    imageCredit: 'NASA · Photographed from Atlantis, July 2011 ↗',
    imageRecord: 'https://images.nasa.gov/details/s135e011814',
  });
  for (const item of meteorites) registered.set(normalize(item.id), item);
  const moons = moonRows.map(row => ({
    ...registered.get(normalize(row.id)), ...row, viewable: true,
  }));
  if (!requested) {
    const entries = [...registered.values()].filter(item => item.category !== 'moon' || !moons.some(row => normalize(row.id) === normalize(item.id)));
    catalog([...entries, ...moons], params.get('category'));
  } else if (normalize(requested) === 'earth') {
    location.replace('earth-profile.html');
  } else {
    const key = normalize(requested);
    const moon = moons.find(row => normalize(row.id) === key && (!parent || row.parent === parent));
    const profile = moon ?? registered.get(key) ?? moons.find(row => normalize(row.id) === key);
    if (profile) {
      const photoCatalog = await fetch('./profile-media.json').then(response => response.ok ? response.json() : {}).catch(() => ({}));
      render(profile, Object.hasOwn(photoCatalog, key) ? photoCatalog[key] : []);
      linkProfileMentions(profile, [...registered.values()].filter(item => item.category !== 'moon').concat(moons));
    }
    else description.textContent = 'This object has no profile in the ORBIT catalog. Browse all profiles to find an available entry.';
  }
} catch (error) {
  console.error(error);
  description.textContent = 'The profile couldn’t load. Refresh to try again.';
}
