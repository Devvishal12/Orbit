const params = new URLSearchParams(location.search);
const id = params.get('object');
const parent = params.get('parent');
const get = selector => document.querySelector(selector);
const format = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 });
const quantity = (value, unit) => Number.isFinite(value) ? `${format.format(value)} ${unit}` : null;
const categories = { sun: 'Star', dwarf: 'Dwarf planet', moon: 'Natural satellite', asteroid: 'Asteroid', comet: 'Comet', spacecraft: 'Spacecraft' };

async function moonProfile() {
  if (!parent) return null;
  const [{ moonsByPlanet, moonCatalogSource }, { moonFacts }] = await Promise.all([
    import('./moons.js'), import('./moon-facts.js'),
  ]);
  if (!Object.hasOwn(moonsByPlanet, parent)) return null;
  const row = moonsByPlanet[parent].find(([name]) => name === id);
  if (!row) return null;
  const facts = moonFacts[parent]?.[id];
  const parentId = parent[0].toUpperCase() + parent.slice(1);
  return {
    name: id, category: 'moon', parentId,
    description: `${id} is a natural satellite of ${parentId}.`,
    radiusKm: facts?.physical?.[0], orbitalPeriodDays: facts?.orbit?.[1],
    designation: row[1], discoveryYear: row[2], source: moonCatalogSource,
  };
}

async function loadProfile() {
  if (!id) return null;
  const response = await fetch('./assets/object-profiles.json');
  if (!response.ok) throw new Error('Profile data unavailable');
  const profiles = await response.json();
  return profiles.find(item => item.id === id) ?? await moonProfile();
}

function renderProfile(item) {
  document.title = `${item.name} — ORBIT`;
  get('#object-name').textContent = item.name;
  get('#object-category').textContent = categories[item.category];
  get('#object-category').hidden = false;
  get('#object-description').textContent = item.description;
  const facts = [
    [item.category === 'spacecraft' ? 'Target or reference body' : 'Orbits', item.parentId],
    ['Agency', item.agency], ['Launch date', item.launchDate], ['Mission status', item.status],
    ['Radius', quantity(item.radiusKm, 'km')], ['Orbital period', quantity(item.orbitalPeriodDays, 'days')],
    ['Axial tilt', quantity(item.axialTiltDeg, '°')], ['Sidereal rotation', quantity(item.siderealRotationHours, 'hours')],
    ['Provisional designation', item.designation], ['Discovery year', item.discoveryYear],
  ];
  const list = get('#object-facts dl');
  for (const [label, value] of facts) {
    if (!value) continue;
    const term = document.createElement('dt');
    const definition = document.createElement('dd');
    term.textContent = label;
    definition.textContent = value;
    list.append(term, definition);
  }
  get('#object-facts').hidden = !list.childElementCount && !item.source;
  get('#object-approximate').hidden = !item.approximate;
  if (item.source) {
    const link = get('#object-source');
    link.href = item.source;
    link.hidden = false;
  }
  const figure = get('#object-image');
  const image = figure.querySelector('img');
  if (item.imageUrl || item.localImage) {
    image.alt = item.name;
    image.onload = () => {
      figure.querySelector('figcaption').textContent = image.src === item.imageUrl ? 'NASA / JPL' : '';
      figure.hidden = false;
    };
    image.onerror = () => {
      if (item.localImage && image.getAttribute('src') !== item.localImage) image.src = item.localImage;
      else figure.hidden = true;
    };
    image.src = item.imageUrl || item.localImage;
  }
}

try {
  const item = await loadProfile();
  if (item) renderProfile(item);
  else get('#object-description').textContent = 'This object has no profile in the ORBIT catalog.';
} catch {
  get('#object-description').textContent = 'The profile couldn’t load. Refresh to try again.';
}
