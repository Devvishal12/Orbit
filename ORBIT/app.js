import {tr} from './lab-language.js';
import { bodies, categories, notes } from './data.js';
import { moonCatalogChecked, moonCatalogSource, moonsByPlanet } from './moons.js';
import { moonEstimateBase, moonFacts, moonOrbitSource, moonPhysicalSource } from './moon-facts.js';
import { planetDetails, planetFactSource } from './planets.js';
import { smallBodyDetails, smallBodyOrbitSource } from './small-bodies.js';
import { solarComposition, solarLayers, solarMissions, solarSources } from './sun.js';
import { initOrbitMap } from './orbits.js';
import { initPlanetExplorer } from './planet-explorer.js';

const catalog = document.querySelector('#catalog');
const moonDirectory = document.querySelector('#moon-directory');
const filters = document.querySelector('#filters');
const count = document.querySelector('#result-count');
const showMore = document.querySelector('#show-more');
const details = document.querySelector('#details');
const moonDetail = document.querySelector('#moon-detail');
const search = document.querySelector('#search');
const searchInput = document.querySelector('#search-input');
const searchResults = document.querySelector('#search-results');
const byId = new Map(bodies.map(body => [body.id, body]));
const featuredMoons = new Map(bodies.filter(body => body.category === 'Moons').map(body => [body.name, body]));
const planets = bodies.filter(body => body.category === 'Planets');
const planetExplorer = document.querySelector('#planet-explorer');
const showPlanetExplorer = initPlanetExplorer(planetExplorer, [byId.get('sun'), ...planets],
  body => chooseCategory(body.category, body.id));
const moonTotal = Object.values(moonsByPlanet).reduce((total, moons) => total + moons.length, 0);
const pageSize = 8;
let selected = categories[0];
let visible = pageSize;
let searchReturn;
let detailReturn;
let moonDetailReturn;

const illustrated = new Set(['haumea', 'makemake', 'eris', 'ryugu', 'psyche']);
const art = body => `<img class="object-image" src="assets/${body.art}.webp" alt="" width="500" height="500" loading="lazy">`;
const color = body => `style="--body-color:${body.color}"`;
const link = body => ({
  halley: 'https://science.nasa.gov/solar-system/comets/1p-halley/',
  ryugu: 'https://www.hayabusa2.jaxa.jp/en/'
})[body.id] ?? `https://science.nasa.gov/${body.source || 'solar-system/'}`;

filters.innerHTML = categories.map(category =>
  `<button class="filter" type="button" data-filter="${category}" aria-pressed="${category === selected}">${category}</button>`
).join('');

function renderCatalog(worldId) {
  showPlanetExplorer(selected, worldId);
  catalog.hidden = selected === 'Sun';
  const showingMoons = selected === 'Moons';
  moonDirectory.hidden = !showingMoons;
  const countArea = showingMoons ? moonDirectory.querySelector('.moon-profiles-header') : filters.parentElement;
  if (count.parentElement !== countArea) countArea.append(count);
  const matches = selected === categories[0] ? bodies : bodies.filter(body => body.category === selected);
  const displayed = matches.slice(0, visible);
  const itemLabel = showingMoons ? 'PROFILES' : 'OBJECTS';
  count.textContent = displayed.length === matches.length
    ? `${matches.length} ${matches.length === 1 ? 'OBJECT' : itemLabel}`
    : `${displayed.length} OF ${matches.length} ${itemLabel}`;
  catalog.innerHTML = displayed.map(body => `
    <button class="card atlas-surface" type="button" data-object="${body.id}" ${color(body)}>
      <span class="card-top"><span class="type-label">${body.type}</span><span class="card-arrow" aria-hidden="true"><span class="arrow-up-right"></span></span></span>
      <span class="card-art" aria-hidden="true">${art(body)}</span>
      <span><span class="card-title">${body.name}</span><span class="card-caption">${body.line}</span></span>
    </button>
  `).join('');
  showMore.hidden = matches.length <= visible;
}

function selectCategory(category, worldId) {
  if (category === selected) return;
  selected = category;
  visible = pageSize;
  for (const filter of filters.children) {
    filter.setAttribute('aria-pressed', String(filter.dataset.filter === category));
  }
  renderCatalog(worldId);
}

function chooseCategory(category, worldId) {
  selectCategory(category, worldId);
  if (!globeRoutes.has(location.hash)) return;
  const route = category === 'Sun' ? '#sun' : category === 'Planets' ? '#planet-explorer' : '#explore';
  if (location.hash !== route) history.replaceState(null, '', route);
  updateNav();
}

filters.addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (button) chooseCategory(button.dataset.filter);
});

showMore.addEventListener('click', () => {
  const firstNewCard = catalog.children.length;
  visible += pageSize;
  renderCatalog();
  catalog.children[firstNewCard]?.focus({ preventScroll: true });
});

const external = (url, label) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label} <span class="arrow-up-right" aria-hidden="true"></span></a>`;
const safeText = text => String(text).replace(/[&<>]/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'})[character]);

function moonList(planet) {
  const moons = moonsByPlanet[planet.id];
  if (!moons.length) return `<p class="moon-empty">${planet.name} has no known natural satellites.</p>`;
  return `
    <div data-moon-list="${planet.id}">
      <div class="moon-tools">
        <label>Find a moon <input type="search" data-moon-query placeholder="Name or designation" autocomplete="off"></label>
        <p class="result-count" data-moon-count aria-live="polite">${moons.length} ${moons.length === 1 ? 'MOON' : 'MOONS'}</p>
      </div>
      <div class="moon-table-scroll" role="region" aria-label="${planet.name} moon list" tabindex="0">
        <table class="moon-table" aria-label="${planet.name} moons">
          <thead><tr><th scope="col">Moon</th><th scope="col">Alternate designation</th><th scope="col">Discovery</th></tr></thead>
          <tbody>${moons.map(([name, designation, year], index) => `
            <tr><th scope="row"><button class="moon-name" type="button" data-moon-index="${index}" aria-haspopup="dialog">${safeText(name || designation)} <span aria-hidden="true">›</span></button></th><td>${safeText(name ? designation || '—' : '—')}</td><td>${safeText(year || 'Antiquity')}</td></tr>
          `).join('')}</tbody>
        </table>
        <p class="moon-empty" data-no-moons hidden>No moons match this search.</p>
      </div>
    </div>
  `;
}

function compactMoonText(text) {
  return formatQuery(text).replace(/[^a-z0-9]/g, '');
}

function filterMoonList(event) {
  const input = event.target.closest('[data-moon-query]');
  if (!input) return;
  const list = input.closest('[data-moon-list]');
  const moons = moonsByPlanet[list.dataset.moonList];
  const query = compactMoonText(input.value);
  const rows = list.querySelectorAll('tbody tr');
  let matches = 0;
  for (const [index, moon] of moons.entries()) {
    const match = moon.some(part => compactMoonText(part).includes(query));
    rows[index].hidden = !match;
    if (match) matches++;
  }
  list.querySelector('[data-moon-count]').textContent = query
    ? `${matches} OF ${moons.length} MOONS`
    : `${moons.length} ${moons.length === 1 ? 'MOON' : 'MOONS'}`;
  list.querySelector('[data-no-moons]').hidden = matches > 0;
  list.querySelector('.moon-table').hidden = matches === 0;
  list.querySelector('.moon-table-scroll').scrollTop = 0;
}

const moonSource = () => `<p class="catalog-source">${external(moonCatalogSource, 'JPL satellite catalog')} · Checked ${moonCatalogChecked}. Unnamed moons are listed by their provisional designations.</p>`;

moonDirectory.innerHTML = `
  <div class="moon-directory-panel atlas-surface">
    <div class="moon-directory-header">
      <div>
        <h3 id="moon-directory-heading">Moon directory</h3>
        <p>${moonTotal} known natural satellites across the eight planets.</p>
      </div>
      <label>Planet <select id="moon-planet">
        ${planets.map(planet => `<option value="${planet.id}" ${planet.id === 'jupiter' ? 'selected' : ''}>${planet.name} · ${moonsByPlanet[planet.id].length}</option>`).join('')}
      </select></label>
    </div>
    <div id="directory-moon-list">${moonList(byId.get('jupiter'))}</div>
    ${moonSource()}
  </div>
  <div class="moon-profiles-header"><h3 class="moon-profiles-heading">Featured moon profiles</h3></div>
`;
moonDirectory.querySelector('#moon-planet').addEventListener('change', event => {
  moonDirectory.querySelector('#directory-moon-list').innerHTML = moonList(byId.get(event.target.value));
});
moonDirectory.addEventListener('input', filterMoonList);
details.addEventListener('input', filterMoonList);

const factHindi = {
  'Equatorial diameter':'विषुवतीय व्यास','Mean temperature':'औसत तापमान','Known moons':'ज्ञात चंद्रमा',
  'Distance from Sun':'सूर्य से दूरी','Orbital period':'कक्षीय अवधि','Rotation period':'घूर्णन अवधि',
  'Discovery year':'खोज वर्ष','Mean diameter':'औसत व्यास','Mean radius':'औसत त्रिज्या','Composition':'संरचना'
};
const sectionHindi = {overview:'परिचय',moons:'चंद्रमा',missions:'अंतरिक्ष मिशन',orbit:'कक्षा',layers:'परतें',flares:'सौर ज्वालाएँ'};
const planetHindi = {
  mercury:'बुध सूर्य के सबसे पास और आठ ग्रहों में सबसे छोटा है। इसकी पथरीली सतह पर कई पुराने टक्कर गड्ढे हैं।',
  venus:'शुक्र के घने कार्बन डाइऑक्साइड वायुमंडल में ऊष्मा फँसती है। इसकी सतह सौरमंडल के ग्रहों में सबसे गर्म है।',
  earth:'पृथ्वी की अधिकांश सतह महासागरों से ढकी है। इसका वायुमंडल मुख्यतः नाइट्रोजन और ऑक्सीजन से बना है।',
  mars:'मंगल का लाल रंग लोहे के ऑक्साइड से आता है। इसके दो छोटे चंद्रमा फोबोस और डीमोस हैं।',
  jupiter:'बृहस्पति सौरमंडल का सबसे बड़ा ग्रह है। इसके बादलों में प्रसिद्ध विशाल लाल तूफ़ान दिखाई देता है।',
  saturn:'शनि एक गैस दानव है। इसके चमकीले छल्लों में मुख्यतः बर्फ़ के कण हैं।',
  uranus:'अरुण एक बर्फ़ीला दानव है। इसकी धुरी का बड़ा झुकाव इसे लगभग करवट पर घुमाता है।',
  neptune:'वरुण सूर्य से सबसे दूर का ग्रह है। इसके वायुमंडल में सौरमंडल की सबसे तेज़ हवाओं में से कुछ बहती हैं।'
};
function factsList(facts) {
  return `<dl class="detail-facts">${Object.entries(facts).map(([label, value]) => `<div><dt>${safeText(tr(label, factHindi[label] || label))}</dt><dd>${safeText(value)}</dd></div>`).join('')}</dl>`;
}

function profileSwitcher(prefix, sections) {
  return `<div class="profile-switcher" role="group" aria-label="Profile sections">
    ${sections.map(([id, label, count], index) => `
      <button class="filter" type="button" data-profile-section="${id}" aria-controls="${prefix}-${id}" aria-pressed="${index === 0}">${tr(label,sectionHindi[id] || label)}${count != null ? ` <span>${count}</span>` : ''}</button>
    `).join('')}
  </div>`;
}

function missionList(missions) {
  return `<ul class="mission-list">${missions.map(([name, metadata, description, url]) => `
    <li><h4>${external(url, name)}</h4><p class="mission-meta">${metadata}</p><p>${description}</p></li>
  `).join('')}</ul>`;
}

const profileNumber = new Intl.NumberFormat('en', {maximumSignificantDigits: 6});
const quantity = (value, unit) => `${profileNumber.format(value)} ${unit}`;

function moonOrbitalFacts(orbit, ringDistance) {
  if (ringDistance) return {'Orbital distance': quantity(ringDistance, 'km')};
  const [axis, period, eccentricity, inclination, frame] = orbit;
  return {
    'Sidereal orbital period': quantity(period, 'days'),
    'Semi-major axis': quantity(axis, 'km'),
    'Eccentricity': profileNumber.format(eccentricity),
    'Inclination': `${profileNumber.format(inclination)}° (${frame === 'Laplace' ? 'Laplace plane' : frame})`
  };
}

function moonSizeFacts(physical, estimate, absoluteMagnitude) {
  if (!physical) {
    const facts = estimate
      ? {'Estimated diameter': `About ${quantity(estimate, 'km')}`}
      : {'Diameter': 'No published size in these sources'};
    if (absoluteMagnitude != null) facts['Absolute magnitude (H)'] = profileNumber.format(absoluteMagnitude);
    return facts;
  }
  const [radius, density, gm] = physical;
  const facts = {'Mean diameter': quantity(radius * 2, 'km'), 'Mean radius': quantity(radius, 'km')};
  if (density != null) facts['Mean density'] = quantity(density, 'g/cm³');
  if (gm != null) facts['Gravitational parameter (GM)'] = quantity(gm, 'km³/s²');
  return facts;
}

function discoveryBulletin(reference) {
  const match = /^MPEC (\d{4})-([A-Z]\d+)$/.exec(reference);
  if (!match) return '';
  const [, year, serial] = match;
  const cycle = `${String.fromCharCode(65 + Math.floor(Number(year) / 100) - 10)}${year.slice(-2)}`;
  return external(`https://minorplanetcenter.net/mpec/${cycle}/${cycle}${serial}.html`, reference);
}

function openMoonDetail(button) {
  const planetId = button.dataset.moonPlanet ?? button.closest('[data-moon-list]').dataset.moonList;
  const planet = byId.get(planetId);
  const [name, designation, year] = moonsByPlanet[planet.id][Number(button.dataset.moonIndex)];
  const title = name || designation;
  const featured = featuredMoons.get(title);
  const {discovery, orbit, physical, diameterEstimate, ringDistance, absoluteMagnitude} = moonFacts[planet.id][title];
  const [discoverer, number, reference] = discovery;
  const discoveryFacts = {'Discovery year': year || 'Known since antiquity'};
  if (discoverer) discoveryFacts['Discovered by'] = discoverer;
  if (designation) discoveryFacts['Provisional designation'] = designation;
  if (number) discoveryFacts['IAU satellite number'] = number;
  if (reference) discoveryFacts['Discovery reference'] = reference;

  const estimateSource = `${moonEstimateBase}${planet.id}moons`;
  moonDetailReturn = button;
  moonDetail.style.setProperty('--body-color', featured?.color ?? planet.color);
  moonDetail.innerHTML = `
    <div class="detail-top">
      ${featured ? `<div class="detail-art" aria-hidden="true">${art(featured)}</div>` : ''}
      <button class="close-button" type="button" data-close aria-label="Close moon profile" autofocus>×</button>
      <div><div class="type-label">Natural satellite of ${safeText(planet.name)}</div><h2 id="moon-detail-title">${safeText(title)}</h2></div>
    </div>
    <div class="detail-content">
      ${featured ? `<p>${featured.description}</p>` : ''}
      <section class="moon-fact-group">
        <h3>Size and physical properties</h3>
        ${factsList(moonSizeFacts(physical, diameterEstimate, absoluteMagnitude))}
        ${diameterEstimate ? '<p class="catalog-source">Published size estimate. Small moons can be irregularly shaped.</p>' : ''}
      </section>
      <section class="moon-fact-group">
        <h3>Orbit around ${safeText(planet.name)}</h3>
        ${factsList(moonOrbitalFacts(orbit, ringDistance))}
        ${ringDistance ? '<p class="catalog-source">This moonlet lies at the outer edge of Saturn’s B ring. A full orbit is unavailable in the JPL mean-elements table.</p>' : '<p class="catalog-source">Mean orbital elements. Inclination is measured from the reference plane shown.</p>'}
      </section>
      <section class="moon-fact-group">
        <h3>Discovery</h3>
        ${factsList(discoveryFacts)}
      </section>
      ${featured ? `<p class="highlight"><strong>Worth knowing.</strong> ${featured.highlight}</p>` : ''}
      <div class="profile-sources">
        ${external(moonCatalogSource, 'JPL discovery catalog')}
        ${orbit ? external(moonOrbitSource, 'JPL mean orbital elements') : ''}
        ${physical ? external(moonPhysicalSource, 'JPL physical parameters') : ''}
        ${diameterEstimate || ringDistance ? external(estimateSource, 'Carnegie Science satellite table') : ''}
        ${discoveryBulletin(reference)}
        ${featured ? external(link(featured), 'NASA moon profile') : ''}
      </div>
    </div>`;
  moonDetail.querySelector('.detail-content').scrollTop = 0;
  moonDetail.showModal();
}

function planetProfile(body, planet) {
  const moons = moonsByPlanet[body.id];
  const facts = {
    'Equatorial diameter': body.facts.Diameter.replace(' at equator', ''),
    'Mean temperature': planet.temperature,
    'Known moons': moons.length,
    ...Object.fromEntries(Object.entries(body.facts).filter(([label]) => !['Diameter', 'Known moons'].includes(label)))
  };
  return `
    ${profileSwitcher('planet', [['overview', 'Overview'], ['moons', 'Moons', moons.length], ['missions', 'Space missions']])}
    <section class="detail-content" data-profile-panel="overview" id="planet-overview" aria-label="Overview">
      <p>${tr(body.description,planetHindi[body.id])}</p>
      ${factsList(facts)}
      <div class="profile-topic"><h3>${tr("Temperature","तापमान")}</h3><p>${planet.climate}</p></div>
      <div class="profile-topic"><h3>${tr("Atmosphere","वायुमंडल")}</h3><p>${planet.atmosphere}</p></div>
      <p class="highlight"><strong>Worth knowing.</strong> ${body.highlight}</p>
      <div class="profile-sources">${external(link(body), 'NASA planet profile')}${external(planetFactSource, 'NASA Planetary Fact Sheet')}</div>
    </section>
    <section class="detail-content" data-profile-panel="moons" id="planet-moons" aria-label="Moons" hidden>
      <h3 class="profile-heading">${body.name}’s moons</h3>
      ${moonList(body)}
      ${moonSource()}
    </section>
    <section class="detail-content" data-profile-panel="missions" id="planet-missions" aria-label="Space missions" hidden>
      <h3 class="profile-heading">${tr("Space missions","अंतरिक्ष मिशन")}</h3>
      ${missionList(planet.missions)}
    </section>
  `;
}

function smallBodyProfile(body, record) {
  const [axis, perihelion, aphelion, eccentricity, inclination, period] = record.orbit;
  const [sizeLabel, size] = record.size;
  const [discoveryYear, discovery] = record.discovery;
  const discoveryLabel = body.id === 'halley' ? 'Earliest confirmed record' : 'Discovery year';
  const orbitSource = external(smallBodyOrbitSource(record.designation), 'JPL Small-Body Database');
  const facts = {
    [sizeLabel]: size,
    [discoveryLabel]: discoveryYear,
    'Orbital period': quantity(period, 'Earth years')
  };
  if (body.facts['Known moons'] != null) facts['Known moons'] = body.facts['Known moons'];
  return `
    ${profileSwitcher('small-body', [['overview', 'Overview'], ['orbit', 'Orbit'], ['missions', 'Space missions']])}
    <section class="detail-content" data-profile-panel="overview" id="small-body-overview" aria-label="Overview">
      <p>${body.description}</p>
      ${factsList(facts)}
      <div class="profile-topic"><h3>Size</h3><p>${record.dimensions}</p></div>
      <div class="profile-topic"><h3>Composition</h3><p>${record.composition}</p></div>
      <div class="profile-topic"><h3>Discovery</h3><p>${discovery}</p></div>
      <p class="highlight"><strong>Worth knowing.</strong> ${body.highlight}</p>
      <div class="profile-sources">
        ${external(link(body), body.id === 'ryugu' ? 'JAXA mission overview' : 'NASA object overview')}
        ${orbitSource}
        ${record.measurements ? external(record.measurements[1], record.measurements[0]) : ''}
      </div>
    </section>
    <section class="detail-content" data-profile-panel="orbit" id="small-body-orbit" aria-label="Orbit" hidden>
      <h3 class="profile-heading">Orbit around the Sun</h3>
      <p>${record.orbitNote}</p>
      ${factsList({
        'Orbital period': quantity(period, 'Earth years'),
        'Semi-major axis': quantity(axis, 'AU'),
        'Perihelion (closest)': quantity(perihelion, 'AU'),
        'Aphelion (farthest)': quantity(aphelion, 'AU'),
        'Eccentricity': profileNumber.format(eccentricity),
        'Inclination to the ecliptic': `${profileNumber.format(inclination)}°`
      })}
      <p class="catalog-source">Approximate values from a JPL orbital solution. 1 AU is about 149.6 million km. Orbital elements can change over time.</p>
      <div class="profile-sources">${orbitSource}</div>
    </section>
    <section class="detail-content" data-profile-panel="missions" id="small-body-missions" aria-label="Space missions" hidden>
      <h3 class="profile-heading">Space missions</h3>
      ${record.missions.length ? missionList(record.missions) : `<p>No spacecraft has visited ${body.name}.</p>`}
      ${record.observations?.length ? `
        <div class="profile-topic"><h3>Space telescope observations</h3></div>
        ${missionList(record.observations)}
      ` : ''}
    </section>
  `;
}

function solarLayerExplorer() {
  // Widen the thin atmospheric layers so every region is visible in the diagram.
  const diameters = [25, 49, 67, 75, 84, 92, 100];
  return `
    <div class="solar-layer-explorer">
      <div class="solar-diagram" aria-hidden="true">
        ${solarLayers.map((layer, index) => `
          <span class="solar-ring${index === 0 ? ' active' : ''}" data-solar-ring="${layer.id}"
            style="--layer-color:${layer.color};--diameter:${diameters[index]}%"></span>
        `).reverse().join('')}
      </div>
      <div class="solar-layer-controls" role="group" aria-label="Select a solar layer">
        ${solarLayers.map((layer, index) => `
          <button class="solar-layer-button" type="button" data-solar-layer="${layer.id}" aria-controls="solar-layer-${layer.id}"
            aria-pressed="${index === 0}" style="--layer-color:${layer.color}">
            <span aria-hidden="true"></span>${layer.name}
          </button>
        `).join('')}
      </div>
    </div>
    <p class="catalog-source">Diagram is schematic. Temperatures are approximate and vary with depth and solar activity.</p>
    ${solarLayers.map((layer, index) => `
      <section id="solar-layer-${layer.id}" class="solar-layer-detail" data-solar-layer-panel="${layer.id}" aria-labelledby="solar-heading-${layer.id}" ${index ? 'hidden' : ''}>
        <h4 id="solar-heading-${layer.id}">${layer.name}</h4>
        ${factsList({'Approximate temperature': layer.temperature, 'Location': layer.region})}
        <div class="profile-topic"><h5>Composition</h5><p>${layer.composition}</p></div>
        <div class="profile-topic"><h5>What happens here</h5><p>${layer.role}</p></div>
        <div class="profile-sources">${external(layer.source, 'NASA solar physics')}</div>
      </section>
    `).join('')}
  `;
}

function sunProfile(body) {
  const flareClasses = [['A', 8], ['B', 7], ['C', 6], ['M', 5], ['X', 4]];
  return `
    ${profileSwitcher('sun', [['overview', 'Overview'], ['layers', 'Layers'], ['flares', 'Solar flares'], ['missions', 'Space missions']])}
    <section class="detail-content" data-profile-panel="overview" id="sun-overview" aria-label="Overview">
      <p>${body.description}</p>
      ${factsList(body.facts)}
      <div class="profile-topic"><h3>Composition</h3><p>${solarComposition}</p></div>
      <div class="profile-topic"><h3>Rotation and the magnetic cycle</h3><p>The equator rotates in about 25 Earth days, while the poles take about 36. Sunspot numbers and flare activity rise and fall over an approximately 11-year cycle.</p></div>
      <p class="highlight"><strong>Worth knowing.</strong> ${body.highlight}</p>
      <div class="profile-sources">${external(solarSources.overview, 'NASA Sun facts')}${external(solarSources.composition, 'NASA Sun fact sheet')}</div>
    </section>
    <section class="detail-content" data-profile-panel="layers" id="sun-layers" aria-label="Layers" hidden>
      <h3 class="profile-heading">Layers of the Sun</h3>
      <p>Select a layer to see its temperature, composition, and role.</p>
      ${solarLayerExplorer()}
    </section>
    <section class="detail-content" data-profile-panel="flares" id="sun-flares" aria-label="Solar flares" hidden>
      <h3 class="profile-heading">Solar flares</h3>
      <p>A solar flare is a sudden burst of electromagnetic radiation. Near active regions, tangled magnetic fields can reconnect and release stored energy, heating plasma and accelerating particles. Flares can last from minutes to hours.</p>
      <div class="profile-topic">
        <h4>How flare strength is measured</h4>
        <p>NOAA’s GOES satellites classify flares by peak soft X-ray flux measured near Earth in the 0.1–0.8 nm band. Each class starts at ten times the flux of the previous class.</p>
        <dl class="flare-scale" aria-label="Starting X-ray flux for each flare class, in watts per square metre">
          ${flareClasses.map(([letter, exponent]) => `<div><dt>${letter}</dt><dd>10<sup>−${exponent}</sup></dd></div>`).join('')}
        </dl>
        <p class="catalog-source">Starting flux in W/m². The number is a multiplier. For example, M5 is five times M1. X-class has no upper limit.</p>
      </div>
      <div class="profile-topic"><h4>What happens near Earth</h4><p>Flare radiation takes about 8 minutes and 20 seconds to travel from the Sun to Earth. Strong X-rays can ionize the upper atmosphere on Earth’s sunlit side and disrupt high-frequency radio communications.</p></div>
      <div class="profile-topic"><h4>Coronal mass ejections and solar energetic particles</h4><p>A coronal mass ejection (CME) is a cloud of magnetized plasma expelled from the corona. A flare and a CME can occur together. An Earth-directed CME can trigger a geomagnetic storm and auroras after it arrives. Energetic particles from solar eruptions can also affect spacecraft and raise radiation exposure for astronauts.</p></div>
      <div class="profile-sources">${external(solarSources.flares, 'NASA solar storms and flares')}${external(solarSources.classification, 'NOAA flare scale')}${external(solarSources.cmes, 'NOAA coronal mass ejections')}</div>
    </section>
    <section class="detail-content" data-profile-panel="missions" id="sun-missions" aria-label="Space missions" hidden>
      <h3 class="profile-heading">Space missions</h3>
      ${missionList(solarMissions)}
      <div class="profile-sources">${external(solarSources.parkerFlyby, 'Parker’s closest-approach report')}${external(solarSources.polarViews, 'Solar Orbiter’s polar images')}</div>
    </section>
  `;
}

details.addEventListener('click', event => {
  const button = event.target.closest('[data-solar-layer]');
  if (!button) return;
  const selectedLayer = button.dataset.solarLayer;
  for (const control of details.querySelectorAll('[data-solar-layer]')) {
    control.setAttribute('aria-pressed', String(control === button));
  }
  for (const region of details.querySelectorAll('[data-solar-ring]')) {
    region.classList.toggle('active', region.dataset.solarRing === selectedLayer);
  }
  for (const section of details.querySelectorAll('[data-solar-layer-panel]')) {
    section.hidden = section.dataset.solarLayerPanel !== selectedLayer;
  }
});

details.addEventListener('click', event => {
  const button = event.target.closest('[data-profile-section]');
  if (!button) return;
  for (const control of details.querySelectorAll('[data-profile-section]')) {
    control.setAttribute('aria-pressed', String(control === button));
  }
  for (const section of details.querySelectorAll('[data-profile-panel]')) {
    section.hidden = section.dataset.profilePanel !== button.dataset.profileSection;
  }
});

function openDetail(body, trigger) {
  detailReturn = search.open ? searchReturn : trigger;
  if (search.open) search.close('result');
  details.style.setProperty('--body-color', body.color);
  const planet = planetDetails[body.id];
  const smallBody = smallBodyDetails[body.id];
  const sun = body.id === 'sun';
  details.classList.toggle('tabbed-dialog', Boolean(sun || planet || smallBody));
  details.innerHTML = `
    <div class="detail-top">
      <div class="detail-art" aria-hidden="true">${art(body)}</div>
      <button class="close-button" type="button" data-close aria-label="Close profile" autofocus>×</button>
      <div><div class="type-label">${body.type}</div><h2 id="detail-title">${body.name}</h2></div>
    </div>
    ${sun ? sunProfile(body) : planet ? planetProfile(body, planet) : smallBody ? smallBodyProfile(body, smallBody) : `<div class="detail-content">
      <p>${body.description}</p>
      ${factsList(body.facts)}
      <p class="highlight"><strong>Worth knowing.</strong> ${body.highlight}</p>
      <a class="source-link" href="${link(body)}" target="_blank" rel="noopener noreferrer">Read more at ${body.id === 'ryugu' ? 'JAXA' : 'NASA'} <span class="arrow-up-right" aria-hidden="true"></span></a>
      ${illustrated.has(body.id) ? '<p class="illustration-note">Artwork is an illustrative representation.</p>' : ''}
    </div>`}
  `;
  details.scrollTop = 0;
  details.showModal();
}

function formatQuery(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '');
}

function renderSearch() {
  const query = formatQuery(searchInput.value.trim());
  const found = query ? bodies.filter(body => {
    const text = formatQuery([body.id, body.name, body.category, body.type, ...Object.values(body.facts)].join(' '));
    return query.split(/\s+/).every(word => text.includes(word));
  }) : ['sun','earth','jupiter','moon','pluto'].map(id => byId.get(id));
  document.querySelector('#search-heading').textContent = query
    ? `${found.length} ${found.length === 1 ? 'RESULT' : 'RESULTS'}`
    : 'QUICK PICKS';
  searchResults.innerHTML = found.length ? found.map(body => `
    <button type="button" class="search-row" data-object="${body.id}" ${color(body)}>
      <span><span class="legend-dot" aria-hidden="true"></span>${body.name}</span><span>${body.type} <span class="arrow-up-right" aria-hidden="true"></span></span>
    </button>`
  ).join('') : '<p class="empty">No objects found. Try a name like Neptune or a category like moons.</p>';
}

function openSearch() {
  if (search.open || details.open || moonDetail.open) return;
  searchReturn = document.activeElement;
  search.returnValue = '';
  searchInput.value = '';
  renderSearch();
  search.showModal();
  searchInput.focus();
}

document.querySelector('.search-trigger').addEventListener('click', openSearch);
searchInput.addEventListener('input', renderSearch);
searchInput.addEventListener('keydown', event => {
  const first = searchResults.querySelector('button');
  if (!first) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    first.click();
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    first.focus();
  }
});
searchResults.addEventListener('keydown', event => {
  if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
  const button = event.target.closest('button');
  if (!button) return;
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? button.nextElementSibling : button.previousElementSibling || searchInput;
  next?.focus();
});
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
});
document.addEventListener('click', event => {
  const moon = event.target.closest('[data-moon-index]');
  if (moon) openMoonDetail(moon);
  const object = event.target.closest('[data-object]');
  if (object) openDetail(byId.get(object.dataset.object), object);
  const close = event.target.closest('[data-close]');
  close?.closest('dialog').close();
  if (event.target.matches('dialog')) {
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
      event.target.close();
    }
  }
});
search.addEventListener('close', () => {
  if (search.returnValue !== 'result') searchReturn?.focus({ preventScroll: true });
});
details.addEventListener('close', () => detailReturn?.focus({ preventScroll: true }));
moonDetail.addEventListener('close', () => moonDetailReturn?.focus({ preventScroll: true }));

initOrbitMap(compactMoonText);

document.querySelector('#notes-list').innerHTML = notes.map(([question, answer]) =>
  `<details class="atlas-surface"><summary>${question}</summary><p>${answer}</p></details>`
).join('');

const navLinks = [...document.querySelectorAll('.top-nav a')];
const globeRoutes = new Map([['#sun', 'Sun'], ['#planet-explorer', 'Planets']]);
for (const nav of navLinks) {
  const category = globeRoutes.get(nav.hash);
  if (category) nav.addEventListener('click', () => selectCategory(category));
}
function updateNav() {
  const hash = location.hash || '#explore';
  const category = globeRoutes.get(hash);
  if (category && selected !== category) {
    selectCategory(category);
    requestAnimationFrame(() => planetExplorer.scrollIntoView());
  }
  for (const nav of navLinks) {
    const current = nav.hash === hash;
    nav.classList.toggle('current', current);
    if (current) nav.setAttribute('aria-current', 'location');
    else nav.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', updateNav);
updateNav();

const stars = document.querySelector('#stars');
function paintStars() {
  const { width, height } = stars.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 2);
  stars.width = Math.floor(width * scale);
  stars.height = Math.floor(height * scale);
  const ctx = stars.getContext('2d');
  ctx.scale(scale, scale);
  let state = 7559;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const amount = Math.floor(width * height / 2300);
  for (let index = 0; index < amount; index++) {
    const x = random() * width;
    const y = random() * height;
    const light = random();
    const r = light > .97 ? 1.1 : .22 + random() * .55;
    ctx.fillStyle = `rgba(236, ${172 + Math.round(random() * 47)}, 205, ${.12 + light * .48})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
    if (light > .993) {
      ctx.strokeStyle = '#fbc7b750';
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
      ctx.stroke();
    }
  }
}
new ResizeObserver(paintStars).observe(stars);
renderCatalog();
