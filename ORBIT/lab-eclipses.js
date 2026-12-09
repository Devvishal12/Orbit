import {
  Body, GeoVector, Equator, MakeTime, Observer, KM_PER_AU,
  SearchGlobalSolarEclipse, SearchLunarEclipse, SearchTransit
} from './vendor/astronomy.js';
import {tr} from './lab-language.js';
import {indianCities, indiaTime} from './eclipse-locations.js';
import {mountEclipseMap, eclipseMapMarkup} from './eclipse-world-map.js';
import {circle, dot, drawLunarShadow, lunarShadow, moonRadius, normalize, shadowAxes, sunRadius, vector} from './eclipse-diagram.js';
import {localEclipseEntry, solarEclipseAt} from './eclipse-visibility.js';
import {renderEclipseCoverage, renderEclipsePhases} from './eclipse-phase-details.js';
import {createLocalEclipseView} from './eclipse-local-view.js';
import {mountUpcomingEclipses} from './eclipse-upcoming.js';

const minimumYear = 1900;
const maximumYear = 3999;
const maximumSpan = 1000;
const pageSize = 12;
const today = new Date().toISOString().slice(0, 10);
const bodies = [Body.Moon, Body.Moon, Body.Mercury, Body.Venus];
const peakText = iso => iso.slice(0, 16).replace('T', ' ') + ' UTC';

let selectedEvent;
let selectedKind;
let selectedSite;
let catalog = null;
let worker;
let disposeUpcoming;

const eventName = type => type === 'solar' ? tr('Solar', 'सूर्य') : tr('Lunar', 'चंद्र');
function siteName({id, latitude, longitude}) {
  const city = indianCities.find(([name]) => name === id);
  return city ? tr(city[1], city[2]) : `${latitude.toFixed(3)}° N, ${longitude.toFixed(3)}° E`;
}
const kindName = kind => ({
  total: tr('Total', 'पूर्ण'),
  partial: tr('Partial', 'आंशिक'),
  annular: tr('Annular', 'वलयाकार'),
  penumbral: tr('Penumbral', 'उपच्छायात्मक')
})[kind];

export function eclipseSimulatorMarkup() {
  const options = [
    tr('Solar eclipse', 'सूर्य ग्रहण'), tr('Lunar eclipse', 'चंद्र ग्रहण'),
    tr('Mercury transit', 'बुध पारगमन'), tr('Venus transit', 'शुक्र पारगमन')
  ];
  return `
    <section id="lab-eclipse-simulator" class="lab-panel atlas-surface" aria-labelledby="lab-eclipse-title">
      <h3 id="lab-eclipse-title">${tr('Eclipse and transit simulator', 'ग्रहण और पारगमन सिम्युलेटर')}</h3>
      <form id="lab-event-form" class="lab-controls">
        <label>${tr('Event', 'घटना')}<select id="lab-event">${options.map((name, index) => `<option value="${index}">${name}</option>`).join('')}</select></label>
        <label>${tr('Search from (UTC)', 'इस तारीख से खोजें (UTC)')}<input type="date" id="lab-date" min="${minimumYear}-01-01" max="${maximumYear}-12-31" value="${today}" required></label>
        <button class="filter">${tr('Find next event', 'अगली घटना खोजें')}</button>
      </form>
      <p id="lab-event-result" class="lab-eclipse-result" aria-live="polite"></p>
      <p id="lab-local-window" class="lab-note" hidden></p>
      <canvas id="lab-eclipse" width="720" height="280" role="img" aria-describedby="lab-shadow-phase"></canvas>
      <div id="lab-city-eclipse-readout" class="eclipse-live-readout" aria-live="off" hidden></div>
      <p id="lab-shadow-phase" class="lab-shadow-phase" hidden></p>
      <ul id="lab-shadow-legend" class="lab-shadow-legend" hidden>
        <li><i class="shadow-umbra"></i>${tr('Umbra', 'गहरी छाया')}</li>
        <li><i class="shadow-penumbra"></i>${tr('Penumbra', 'हल्की छाया')}</li>
        <li><i class="shadow-track"></i>${tr('Moon path', 'चंद्रमा का पथ')}</li>
      </ul>
      <label class="lab-slider"><span id="lab-phase-label">${tr('Hours from peak', 'अधिकतम से घंटे')}</span><input id="lab-phase" type="range" min="-4" max="4" value="0" step=".05"><output id="lab-phase-value"></output></label>
      <p id="lab-event-note" class="lab-note"></p>
      <div id="lab-eclipse-coverage" hidden></div>
      <section id="lab-eclipse-phases" class="eclipse-contact-details" hidden></section>
    </section>`;
}

export function eclipseCatalogMarkup() {
  const year = Number(today.slice(0, 4));
  return `
    <section id="lab-eclipse-catalog" class="lab-panel atlas-surface" aria-labelledby="lab-eclipse-catalog-title">
      <h3 id="lab-eclipse-catalog-title">${tr('Eclipse predictions', 'ग्रहण की भविष्यवाणियाँ')}</h3>
      <p>${tr('Explore up to 1,000 calendar years of eclipses. Open an event in the simulator or use its map and time-lapse to check cities worldwide.', '1,000 कैलेंडर वर्षों तक के ग्रहण खोजें। सिम्युलेटर में कोई ग्रहण खोलें या दुनिया के शहरों की दृश्यता के लिए उसका मानचित्र और समय-क्रम देखें।')}</p>
      <form id="lab-catalog-form" class="lab-controls">
        <label>${tr('Location', 'स्थान')}<select id="lab-eclipse-location">
          <option value="worldwide">${tr('Worldwide (UTC)', 'विश्वभर (UTC)')}</option>
          <optgroup label="${tr('Cities in India', 'भारत के शहर')}">
            ${indianCities.map(([id, name, hindi]) => `<option value="${id}">${tr(name, hindi)}</option>`).join('')}
          </optgroup>
          <option value="custom">${tr('Other place in India (coordinates)', 'भारत में अन्य स्थान (निर्देशांक)')}</option>
        </select></label>
        <div id="lab-eclipse-coordinates" class="lab-eclipse-coordinates" hidden>
          <label>${tr('Latitude °N', 'अक्षांश °N')}<input id="lab-eclipse-latitude" type="number" min="6" max="38" step="any" inputmode="decimal" disabled required></label>
          <label>${tr('Longitude °E', 'देशांतर °E')}<input id="lab-eclipse-longitude" type="number" min="68" max="98" step="any" inputmode="decimal" disabled required></label>
        </div>
        <label>${tr('First year', 'पहला वर्ष')}<input id="lab-eclipse-first" type="number" min="${minimumYear}" max="${maximumYear}" value="${year}" required></label>
        <label>${tr('Last year', 'अंतिम वर्ष')}<input id="lab-eclipse-last" type="number" min="${minimumYear}" max="${maximumYear}" value="${year + maximumSpan - 1}" required></label>
        <button class="filter">${tr('Calculate eclipses', 'ग्रहण खोजें')}</button>
      </form>
      <section id="lab-city-upcoming" class="eclipse-upcoming" aria-label="${tr('Upcoming city eclipses', 'शहर में आने वाले ग्रहण')}" hidden></section>
      <p class="lab-note">${tr('City results show eclipses above the local horizon in India time. Visibility assumes a clear, unobstructed horizon. Penumbral lunar eclipses can be hard to notice. Times and visibility are less certain in distant years.', 'शहर के नतीजों में स्थानीय क्षितिज के ऊपर दिखने वाले ग्रहण भारत के समय में दिए गए हैं। दृश्यता साफ़, खुले क्षितिज के लिए है। उपच्छायात्मक चंद्र ग्रहण पहचानना मुश्किल हो सकता है। दूर के वर्षों के समय और दृश्यता अधिक अनिश्चित हैं।')}</p>
      <p id="lab-catalog-status" role="status"></p>
      <div id="lab-catalog-results" hidden>
        <div class="lab-catalog-toolbar">
          <label>${tr('Show', 'दिखाएँ')} <select id="lab-catalog-filter"><option value="all">${tr('Solar and lunar', 'सूर्य और चंद्र')}</option><option value="solar">${tr('Solar only', 'केवल सूर्य')}</option><option value="lunar">${tr('Lunar only', 'केवल चंद्र')}</option></select></label>
          <nav aria-label="${tr('Prediction pages', 'भविष्यवाणी के पन्ने')}">
            <button id="lab-catalog-prev" type="button" class="filter">${tr('Previous', 'पिछला')}</button>
            <span id="lab-catalog-range" aria-live="polite"></span>
            <button id="lab-catalog-next" type="button" class="filter">${tr('Next', 'अगला')}</button>
          </nav>
        </div>
        <ul id="lab-catalog-list" class="lab-catalog-list"></ul>
      </div>
      ${eclipseMapMarkup()}
    </section>`;
}

function solarView(canvas, event, kind, time) {
  canvas.height = 280;
  const ctx = canvas.getContext('2d');
  const observer = kind === 0 && Number.isFinite(event.latitude) && Number.isFinite(event.longitude)
    ? new Observer(event.latitude, event.longitude, 0) : null;
  const apparent = target => vector(observer ? Equator(target, time, observer, false, true).vec : GeoVector(target, time, true));
  const sun = apparent(Body.Sun);
  const mover = apparent(bodies[kind]);
  const {right, up} = shadowAxes(normalize(sun));
  const direction = normalize(mover);
  const scale = 13200;
  const x = canvas.width / 2;
  const y = canvas.height / 2;
  const radii = [moonRadius, moonRadius, 2439.7, 6051.8];
  const radius = radii[kind] * scale / (Math.hypot(...mover) * KM_PER_AU);
  circle(ctx, x, y, sunRadius * scale / (Math.hypot(...sun) * KM_PER_AU), '#ffc288');
  circle(ctx, x + dot(direction, right) * scale, y - dot(direction, up) * scale, Math.max(2, radius), '#131018');
}

function findEclipse(type, start) {
  return type === 'solar' ? SearchGlobalSolarEclipse(start) : SearchLunarEclipse(start);
}

export function mountEclipses(q) {
  const form = q('lab-event-form');
  const eventType = q('lab-event');
  const date = q('lab-date');
  const slider = q('lab-phase');
  const canvas = q('lab-eclipse');
  const result = q('lab-event-result');
  const localWindow = q('lab-local-window');
  const shadow = q('lab-shadow-phase');
  const legend = q('lab-shadow-legend');
  const note = q('lab-event-note');
  const coverage = q('lab-eclipse-coverage');
  const phases = q('lab-eclipse-phases');
  const localView = createLocalEclipseView(canvas, q('lab-city-eclipse-readout'));
  let lunarTrack = [];

  function draw() {
    if (!selectedEvent) return;
    const hours = slider.valueAsNumber;
    const time = selectedEvent.peak.AddDays(hours / 24);
    if (selectedSite) {
      localView.draw(time.date.getTime());
    } else if (selectedKind === 1) {
      const phase = drawLunarShadow(canvas, lunarShadow(time), lunarTrack);
      const phases = {
        total: tr('Moon fully inside the umbra', 'चंद्रमा पूरी तरह गहरी छाया में है'),
        partial: tr('Moon partly inside the umbra', 'चंद्रमा आंशिक रूप से गहरी छाया में है'),
        penumbral: tr('Moon in the penumbra', 'चंद्रमा हल्की छाया में है'),
        outside: tr('Moon outside Earth’s shadow', 'चंद्रमा पृथ्वी की छाया से बाहर है')
      };
      shadow.textContent = phases[phase];
      shadow.dataset.phase = phase;
    } else {
      solarView(canvas, selectedEvent, selectedKind, time);
    }
    q('lab-phase-value').value = `${hours > 0 ? '+' : ''}${hours.toFixed(2)} h`;
  }

  function setDateLimit() {
    date.max = Number(eventType.value) < 2 ? `${maximumYear}-12-31` : '2100-12-31';
  }

  function show(event, kind, hours = 0, site) {
    selectedEvent = event;
    selectedKind = kind;
    selectedSite = site;
    const lunar = kind === 1;
    canvas.height = lunar ? 360 : 280;
    const iso = event.peak.date.toISOString();
    const peakLabel = site && !site.entry.peakVisible ? tr('Best visible time', 'सबसे अच्छा दृश्य समय') : tr('Peak', 'अधिकतम');
    q('lab-phase-label').textContent = site && !site.entry.peakVisible
      ? tr('Hours from best visible time', 'सबसे अच्छे दृश्य समय से घंटे')
      : tr('Hours from peak', 'अधिकतम से घंटे');
    const shownKind = site?.entry.kind ?? event.kind;
    result.textContent = [
      peakLabel, site ? indiaTime(iso) : peakText(iso), shownKind && kindName(shownKind),
      site && siteName(site.location)
    ].filter(Boolean).join(' · ');
    localWindow.hidden = !site;
    if (site) {
      const {start, end} = site.entry;
      localWindow.textContent = `${tr('Visible from', 'दिखने का समय')} ${indiaTime(start)} → ${indiaTime(end)}`;
    }
    renderEclipseCoverage(coverage, site?.entry);
    renderEclipsePhases(phases, site?.entry, 'Asia/Kolkata');
    shadow.hidden = legend.hidden = !lunar || Boolean(site);
    canvas.setAttribute('aria-describedby', site ? 'lab-city-eclipse-readout' : 'lab-shadow-phase');
    canvas.setAttribute('aria-label', lunar
      ? tr('Moon passing through Earth’s shadow', 'पृथ्वी की छाया से गुजरता चंद्रमा')
      : tr('Observer view of alignment', 'संरेखण का प्रेक्षक दृश्य'));
    note.textContent = site
      ? tr('Illustrated sky view from the selected location. Coverage is the fraction of the full disk at this time.', 'चुने गए स्थान से आकाश का चित्रित दृश्य। प्रतिशत इस समय पूरे चक्र का ढका हिस्सा है।')
      : lunar
        ? tr('View down Earth’s shadow. The Moon, umbra and penumbra share the same scale.', 'पृथ्वी की छाया की दिशा में दृश्य। चंद्रमा, गहरी छाया और हल्की छाया एक ही पैमाने पर हैं।')
        : tr('The disks are enlarged for visibility. Solar eclipses use the peak location when available.', 'चक्रों को स्पष्टता के लिए बड़ा दिखाया गया है। उपलब्ध होने पर सूर्य ग्रहण का अधिकतम स्थान इस्तेमाल होता है।');
    if (site) {
      localView.setLocation(lunar ? 'lunar' : 'solar', {...site.location, zone: 'Asia/Kolkata'}, site.entry);
    } else {
      localView.clear();
    }
    if (lunar && !site) {
      lunarTrack = Array.from({length: 65}, (_, index) => lunarShadow(event.peak.AddDays((index / 8 - 4) / 24)));
    }
    slider.disabled = false;
    slider.value = hours;
    draw();
  }

  function searchEvent() {
    const start = new Date(date.value + 'T00:00:00Z');
    const kind = Number(eventType.value);
    try {
      const event = kind < 2 ? findEclipse(kind === 0 ? 'solar' : 'lunar', start) : SearchTransit(bodies[kind], start);
      show(event, kind);
    } catch {
      selectedEvent = undefined;
      localView.clear();
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      shadow.hidden = legend.hidden = localWindow.hidden = coverage.hidden = phases.hidden = true;
      slider.disabled = true;
      result.textContent = tr('This event could not be calculated. Try another date.', 'इस घटना की गणना नहीं हो सकी। कोई और तारीख आज़माएँ।');
    }
  }

  eventType.addEventListener('change', setDateLimit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    searchEvent();
  });
  slider.addEventListener('input', draw);
  setDateLimit();
  if (selectedEvent) show(selectedEvent, selectedKind, slider.valueAsNumber, selectedSite);
  else if (date.validity.valid) searchEvent();

  const catalogForm = q('lab-catalog-form');
  const locationSelect = q('lab-eclipse-location');
  const latitude = q('lab-eclipse-latitude');
  const longitude = q('lab-eclipse-longitude');
  const status = q('lab-catalog-status');
  const results = q('lab-catalog-results');
  const filter = q('lab-catalog-filter');
  const range = q('lab-catalog-range');
  const previous = q('lab-catalog-prev');
  const next = q('lab-catalog-next');
  const list = q('lab-catalog-list');
  const openMap = mountEclipseMap(q);
  disposeUpcoming?.();
  const upcoming = mountUpcomingEclipses(q('lab-city-upcoming'));
  disposeUpcoming = upcoming.dispose;

  function catalogLocation() {
    const city = indianCities.find(([id]) => id === locationSelect.value);
    if (city) return {id: city[0], latitude: city[3], longitude: city[4]};
    if (locationSelect.value === 'custom' && latitude.validity.valid && longitude.validity.valid) {
      return {latitude: latitude.valueAsNumber, longitude: longitude.valueAsNumber};
    }
    return null;
  }

  function updateUpcoming() {
    const location = catalogLocation();
    upcoming.setLocation(location && {...location, name: siteName(location), zone: 'Asia/Kolkata'});
  }

  function setCoordinateVisibility() {
    const custom = locationSelect.value === 'custom';
    q('lab-eclipse-coordinates').hidden = !custom;
    latitude.disabled = longitude.disabled = !custom;
    updateUpcoming();
  }
  locationSelect.addEventListener('change', setCoordinateVisibility);
  latitude.addEventListener('change', updateUpcoming);
  longitude.addEventListener('change', updateUpcoming);
  setCoordinateVisibility();

  function renderCatalog() {
    results.hidden = !catalog?.events;
    if (!catalog) return;
    if (catalog.pending) {
      status.textContent = tr('Calculating eclipses…', 'ग्रहणों की गणना हो रही है…');
      return;
    }
    if (catalog.error) {
      status.textContent = catalog.error === 'range'
        ? tr('Choose a range of 1 to 1,000 calendar years.', '1 से 1,000 कैलेंडर वर्षों की अवधि चुनें।')
        : tr('Could not calculate this range. Try again.', 'इस अवधि की गणना नहीं हो सकी। फिर से कोशिश करें।');
      return;
    }
    const matches = catalog.events.filter(event => filter.value === 'all' || event.type === filter.value);
    const start = catalog.page * pageSize;
    const count = matches.length ? tr(`${matches.length.toLocaleString()} predictions`, `${matches.length.toLocaleString('hi')} अनुमान`)
      : tr('No matching eclipses', 'कोई ग्रहण नहीं मिला');
    const place = catalog.location ? siteName(catalog.location) : '';
    status.textContent = [count, `${catalog.firstYear}–${catalog.lastYear}`, place].filter(Boolean).join(' · ');
    range.textContent = matches.length ? `${start + 1}–${Math.min(start + pageSize, matches.length)} / ${matches.length}` : '0';
    previous.disabled = catalog.page === 0;
    next.disabled = start + pageSize >= matches.length;
    list.replaceChildren(...matches.slice(start, start + pageSize).map(entry => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lab-catalog-entry';
      const time = document.createElement('time');
      time.dateTime = entry.time;
      time.textContent = catalog.location ? indiaTime(entry.time) : peakText(entry.time);
      const type = document.createElement('span');
      type.textContent = `${eventName(entry.type)} · ${kindName(entry.kind)}`;
      button.append(time, type);
      if (catalog.location) {
        const window = document.createElement('small');
        const heading = entry.peakVisible ? tr('Visible', 'दृश्य') : tr('Visible part of eclipse', 'ग्रहण का दृश्य भाग');
        window.textContent = `${heading} · ${indiaTime(entry.start)} → ${indiaTime(entry.end)}`;
        button.append(window);
      }
      button.addEventListener('click', () => {
        const isoDate = entry.time.slice(0, 10);
        const kind = entry.type === 'solar' ? 0 : 1;
        const site = catalog.location ? {location: catalog.location, entry} : undefined;
        const peak = Date.parse(entry.time);
        const searchStart = new Date(peak - 86400000);
        let event;
        if (site) {
          const observer = new Observer(site.location.latitude, site.location.longitude, 0);
          try {
            site.entry = (entry.type === 'solar' ? solarEclipseAt(peak, observer, true)
              : localEclipseEntry('lunar', findEclipse('lunar', searchStart), observer, true)) ?? entry;
          } catch {
            // The catalogue's timing remains available if the detailed lookup fails.
          }
          event = {peak: MakeTime(new Date(site.entry.time)), kind: site.entry.kind};
        } else {
          event = findEclipse(entry.type, searchStart);
        }
        eventType.value = kind;
        date.value = isoDate;
        setDateLimit();
        show(event, kind, 0, site);
        q('lab-eclipse-title').scrollIntoView({block: 'start'});
        eventType.focus({preventScroll: true});
      });
      row.append(button);
      const map = document.createElement('a');
      map.href = '#lab-eclipse-map';
      map.className = 'solar-path-link';
      map.textContent = entry.type === 'solar' ? tr('Path map', 'पथ मानचित्र') : tr('Visibility map', 'दृश्यता मानचित्र');
      map.setAttribute('aria-label', `${map.textContent} · ${time.textContent}`);
      map.addEventListener('click', event => {
        event.preventDefault();
        const preferred = catalog.location
          ? {...catalog.location, name: siteName(catalog.location), zone: 'Asia/Kolkata'} : undefined;
        openMap(entry.type, entry.time, preferred);
      });
      row.append(map);
      return row;
    }));
  }

  function connectWorker(activeWorker) {
    function finish({events, failed}) {
      if (worker !== activeWorker) return;
      catalog.pending = false;
      catalog.events = events;
      catalog.error = failed ? 'calculation' : null;
      activeWorker.terminate();
      worker = undefined;
      renderCatalog();
    }
    activeWorker.onmessage = ({data}) => finish(data);
    activeWorker.onerror = () => finish({failed: true});
  }

  catalogForm.addEventListener('submit', event => {
    event.preventDefault();
    const firstYear = q('lab-eclipse-first').valueAsNumber;
    const lastYear = q('lab-eclipse-last').valueAsNumber;
    const location = catalogLocation();
    updateUpcoming();
    worker?.terminate();
    worker = undefined;
    catalog = {firstYear, lastYear, page: 0, location};
    if (lastYear < firstYear || lastYear - firstYear + 1 > maximumSpan) {
      catalog.error = 'range';
    } else {
      try {
        worker = new Worker(new URL('./eclipse-catalog-worker.js', import.meta.url), {type: 'module'});
        catalog.pending = true;
        connectWorker(worker);
        worker.postMessage({firstYear, lastYear, location});
      } catch {
        catalog.pending = false;
        catalog.error = 'calculation';
      }
    }
    renderCatalog();
  });
  filter.addEventListener('change', () => {catalog.page = 0; renderCatalog();});
  previous.addEventListener('click', () => {catalog.page--; renderCatalog();});
  next.addEventListener('click', () => {catalog.page++; renderCatalog();});
  if (worker) connectWorker(worker);
  renderCatalog();
}
