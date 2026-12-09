import {tr} from './lab-language.js';
import {wrapLongitude} from './solar-eclipse-geometry.js';
import {eclipseClock as clock, renderEclipseCoverage, renderEclipsePhases} from './eclipse-phase-details.js';
import {MakeTime} from './vendor/astronomy.js';
import {drawLunarShadow, lunarShadow} from './eclipse-diagram.js';
import {createLocalEclipseView} from './eclipse-local-view.js';
import {mountUpcomingEclipses} from './eclipse-upcoming.js';
import {indianCities} from './eclipse-locations.js';

const width = 1200;
const height = 600;
const playbackDuration = 22000;
const palette = {total: '#ffd188', annular: '#7de4d6', partial: '#ac92e9', penumbral: '#aac2f0'};
const lunarVisibility = '#62cfba';
const regionNames = new Intl.DisplayNames(['en'], {type: 'region'});
const countries = new Map();
let landRequest;
let citiesRequest;
let selection;
let dispose;

const label = kind => ({
  total: tr('Total', 'पूर्ण'),
  annular: tr('Annular', 'वलयाकार'),
  partial: tr('Partial', 'आंशिक'),
  penumbral: tr('Penumbral', 'उपच्छायात्मक'),
  none: tr('Not visible', 'दृश्य नहीं')
})[kind];
function countryName(code) {
  if (!countries.has(code)) countries.set(code, regionNames.of(code) ?? code);
  return countries.get(code);
}
const cityName = city => `${city[0]}, ${countryName(city[2])}`;
const fromCity = city => ({name: cityName(city), latitude: city[3], longitude: city[4], zone: city[5]});
function localizedSite(site) {
  const city = site && indianCities.find(([id]) => id === site.id);
  return city ? {...site, name: tr(city[1], city[2])} : site;
}
const normalize = text => text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '');

async function getAsset(name) {
  const response = await fetch(`assets/eclipse-${name}.json`);
  if (!response.ok) throw new Error('Map data unavailable');
  return response.json();
}

export function eclipseMapMarkup() {
  return `
    <section id="lab-eclipse-map" class="lab-solar-map" aria-labelledby="lab-eclipse-map-title" hidden>
      <div class="solar-map-heading">
        <div><h4 id="lab-eclipse-map-title" tabindex="-1">${tr('Solar eclipse path', 'सूर्य ग्रहण का पथ')}</h4><p id="solar-map-event" aria-live="polite"></p></div>
        <div class="solar-map-zoom" role="group" aria-label="${tr('Map zoom', 'मानचित्र का ज़ूम')}">
          <button id="solar-map-out" class="filter" type="button" aria-label="${tr('Zoom out', 'ज़ूम घटाएँ')}">−</button>
          <button id="solar-map-in" class="filter" type="button" aria-label="${tr('Zoom in', 'ज़ूम बढ़ाएँ')}">+</button>
          <button id="solar-map-reset" class="filter" type="button">${tr('Reset', 'रीसेट')}</button>
        </div>
      </div>
      <div class="solar-map-layout">
        <div>
          <canvas id="solar-map-canvas" width="${width}" height="${height}" role="img"
            aria-label="${tr('Interactive world map of the selected solar eclipse. Use the city search to check a location by keyboard.', 'चुने हुए सूर्य ग्रहण का विश्व मानचित्र। स्थान जाँचने के लिए शहर की खोज का उपयोग करें।')}"></canvas>
          <p id="solar-map-status" class="lab-note" role="status"></p>
          <div id="solar-map-timeline" class="solar-map-timeline" hidden>
            <div class="solar-map-timeline-toolbar">
              <div class="solar-map-playback" role="group" aria-label="${tr('Eclipse playback', 'ग्रहण का प्लेबैक')}">
                <button id="solar-map-play" class="filter" type="button">${tr('Play', 'चलाएँ')}</button>
                <button id="solar-map-overview" class="filter" type="button" aria-pressed="true">${tr('Full path', 'पूरा पथ')}</button>
              </div>
              <output id="solar-map-now" for="solar-map-time" aria-live="off"></output>
            </div>
            <label for="solar-map-time">${tr('Eclipse time (UTC)', 'ग्रहण का समय (UTC)')}</label>
            <div class="solar-map-slider">
              <input id="solar-map-time" type="range" min="0" max="1" step="any" value="0">
              <span id="solar-map-city-tick" hidden aria-hidden="true"></span>
            </div>
            <div class="solar-map-timeline-limits"><time id="solar-map-start"></time><time id="solar-map-end"></time></div>
            <button id="solar-map-jump" class="filter" type="button" hidden>${tr('Jump to local start', 'स्थानीय शुरुआत पर जाएँ')}</button>
          </div>
          <ul id="solar-map-key" class="solar-map-key">
            ${['total', 'annular', 'partial'].map(kind => `<li><i style="--key:${palette[kind]}"></i>${kind === 'partial' ? tr('Partial visibility area', 'आंशिक दृश्यता क्षेत्र') : label(kind) + tr(' path', ' पथ')}</li>`).join('')}
          </ul>
          <ul id="lunar-map-key" class="solar-map-key" hidden>
            <li><i style="--key:${lunarVisibility}"></i><span id="lunar-map-key-label">${tr('Eclipse visible at some point', 'ग्रहण किसी समय दिखेगा')}</span></li>
          </ul>
        </div>
        <aside class="solar-map-sidebar" aria-label="${tr('Visibility at a location', 'किसी स्थान पर दृश्यता')}">
          <label for="solar-map-city">${tr('Find a city', 'शहर खोजें')}</label>
          <input id="solar-map-city" type="search" autocomplete="off" placeholder="${tr('City or country', 'शहर या देश')}" disabled>
          <ul id="solar-map-suggestions" class="solar-city-list" hidden></ul>
          <p class="lab-note">${tr('Choose a city or click the map. Drag to pan after zooming.', 'शहर चुनें या मानचित्र पर क्लिक करें। ज़ूम के बाद खींचकर मानचित्र सरकाएँ।')}</p>
          <figure id="eclipse-city-view" class="eclipse-city-view" hidden>
            <figcaption>${tr('Local sky view', 'स्थानीय आकाश का दृश्य')}</figcaption>
            <canvas id="eclipse-city-canvas" width="480" height="240" role="img" aria-describedby="eclipse-city-readout"></canvas>
            <div id="eclipse-city-readout" class="eclipse-live-readout" aria-live="off" hidden></div>
            <div class="eclipse-city-controls">
              <button id="eclipse-city-play" class="filter" type="button" aria-label="${tr('Play local view', 'स्थानीय दृश्य चलाएँ')}">${tr('Play', 'चलाएँ')}</button>
              <input id="eclipse-city-time" type="range" aria-label="${tr('Local view time', 'स्थानीय दृश्य का समय')}" min="0" max="1" step="any" value="0">
            </div>
          </figure>
        </aside>
      </div>
      <div class="eclipse-map-details">
        <div id="solar-map-location" class="solar-map-location" aria-live="polite" hidden></div>
        <figure id="lunar-map-diagram" class="lunar-map-diagram" hidden>
          <figcaption>${tr('Earth’s shadow diagram', 'पृथ्वी की छाया का चित्र')}</figcaption>
          <canvas id="lunar-map-moon" width="480" height="240" role="img"
            aria-label="${tr('The Moon crossing the umbra and penumbra', 'गहरी और हल्की छाया से गुज़रता चंद्रमा')}" aria-describedby="lunar-map-phase"></canvas>
          <time id="lunar-map-time"></time>
          <p id="lunar-map-phase"></p>
          <ul class="lab-shadow-legend">
            <li><i class="shadow-umbra"></i>${tr('Umbra', 'गहरी छाया')}</li>
            <li><i class="shadow-penumbra"></i>${tr('Penumbra', 'हल्की छाया')}</li>
          </ul>
        </figure>
      </div>
      <section id="eclipse-map-upcoming" class="eclipse-upcoming" aria-label="${tr('Upcoming city eclipses', 'शहर में आने वाले ग्रहण')}" hidden></section>
      <section id="eclipse-map-phases" class="eclipse-contact-details" hidden></section>
      <div id="solar-map-featured" hidden>
        <h5>${tr('Example cities', 'उदाहरण के शहर')}</h5>
        <ul id="solar-map-city-list" class="solar-city-list"></ul>
      </div>
      <p class="lab-note solar-map-credit">${tr('Shadow limits are approximate. City results assume an open horizon. Long-range times and paths are less certain.', 'छाया की सीमाएँ अनुमानित हैं। शहर के नतीजे खुले क्षितिज के लिए हैं। दूर के वर्षों के समय और पथ अधिक अनिश्चित हैं।')}
        <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a> ·
        <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a> <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">(CC BY 4.0)</a>
      </p>
    </section>`;
}

export function mountEclipseMap(q) {
  dispose?.();
  const panel = q('lab-eclipse-map');
  const canvas = q('solar-map-canvas');
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = width;
  base.height = height;
  const baseContext = base.getContext('2d');
  const eventLabel = q('solar-map-event');
  const status = q('solar-map-status');
  const input = q('solar-map-city');
  const suggestions = q('solar-map-suggestions');
  const featured = q('solar-map-featured');
  const featuredList = q('solar-map-city-list');
  const location = q('solar-map-location');
  const locationPhases = q('eclipse-map-phases');
  const zoomIn = q('solar-map-in');
  const zoomOut = q('solar-map-out');
  const timelinePanel = q('solar-map-timeline');
  const slider = q('solar-map-time');
  const now = q('solar-map-now');
  const play = q('solar-map-play');
  const overview = q('solar-map-overview');
  const jump = q('solar-map-jump');
  const cityTick = q('solar-map-city-tick');
  const lunarDiagram = q('lunar-map-diagram');
  const lunarCanvas = q('lunar-map-moon');
  const diagramPhase = q('lunar-map-phase');
  const diagramClock = q('lunar-map-time');
  const lunarKeyLabel = q('lunar-map-key-label');
  const cityFigure = q('eclipse-city-view');
  const cityPlay = q('eclipse-city-play');
  const citySlider = q('eclipse-city-time');
  const cityView = createLocalEclipseView(q('eclipse-city-canvas'), q('eclipse-city-readout'));
  const upcoming = mountUpcomingEclipses(q('eclipse-map-upcoming'));
  let worker, view, land, cities, point, pendingDrag;
  let pins = [];
  let eventId = 0, pointId = 0;
  let zoom = 1, centerLongitude = 0, centerLatitude = 0;
  let baseDirty = true;
  let activeTime = null;
  let animation;
  let lastUpdate;
  let localWindow, localPhase;
  let lunar = false;
  let lunarTrack = [];
  let diagramTime;
  let cityReference;

  function xy(relativeLongitude, latitude) {
    const scale = width / 360 * zoom;
    return [width / 2 + relativeLongitude * scale, height / 2 - (latitude - centerLatitude) * scale];
  }

  function projected(site) {
    return xy(wrapLongitude(site.longitude - centerLongitude), site.latitude);
  }

  function drawPin(site, color, radius) {
    ctx.beginPath();
    ctx.arc(...projected(site), radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#0d1525';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function polygon(context, points) {
    let previous = wrapLongitude(points[0][0] - centerLongitude);
    const adjusted = points.map(([lon, lat]) => {
      previous += wrapLongitude(lon - centerLongitude - previous);
      return [previous, lat];
    });
    for (const turn of [-360, 0, 360]) {
      adjusted.forEach(([lon, lat], index) => {
        const position = xy(lon + turn, lat);
        if (index === 0) context.moveTo(...position);
        else context.lineTo(...position);
      });
      context.closePath();
    }
  }

  function drawRegion(context, from, to, lat) {
    const cell = width / 360 * zoom;
    const relative = wrapLongitude(from - centerLongitude);
    for (const turn of [-360, 0, 360]) {
      context.fillRect(...xy(relative + turn, lat + 1), (to - from) * cell, cell + .1);
    }
  }

  function drawBase(ctx) {
    ctx.fillStyle = '#0d1525';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#253248';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let longitude = -180; longitude < 180; longitude += 30) {
      const x = xy(wrapLongitude(longitude - centerLongitude), 0)[0];
      ctx.moveTo(x, 0); ctx.lineTo(x, height);
    }
    for (let latitude = -60; latitude <= 60; latitude += 30) {
      const y = xy(0, latitude)[1];
      ctx.moveTo(0, y); ctx.lineTo(width, y);
    }
    ctx.stroke();

    if (land) {
      ctx.fillStyle = '#27354b';
      ctx.strokeStyle = '#42526c';
      for (const rings of land) {
        ctx.beginPath();
        rings.forEach(ring => polygon(ctx, ring));
        ctx.fill('evenodd');
        ctx.stroke();
      }
    }
    if (!view || (lunar && activeTime !== null)) return;

    ctx.globalAlpha = activeTime === null ? 1 : .28;
    ctx.fillStyle = lunar ? '#62cfba65' : '#a383e45c';
    for (const [from, to, lat] of view.region) {
      drawRegion(ctx, from, to, lat);
    }
    if (lunar) {
      ctx.globalAlpha = 1;
      return;
    }

    for (const kind of ['total', 'annular']) {
      ctx.fillStyle = palette[kind];
      ctx.beginPath();
      view.track.forEach((footprint, index) => {
        if (footprint?.kind !== kind) return;
        const ring = footprint.ring;
        if (ring.every(Boolean)) polygon(ctx, ring);
        const prior = view.track[index - 1];
        if (prior?.kind !== kind) return;
        for (let i = 0; i < ring.length; i++) {
          const j = (i + 1) % ring.length;
          const strip = [prior.ring[i], prior.ring[j], ring[j], ring[i]];
          if (strip.every(Boolean)) polygon(ctx, strip);
        }
      });
      ctx.fill();

      ctx.strokeStyle = kind === 'total' ? '#fff0c9' : '#c4fff4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 1; i < view.track.length; i++) {
        const a = view.track[i - 1], b = view.track[i];
        if (!a?.center || !b?.center || b.kind !== kind) continue;
        const from = wrapLongitude(a.center[0] - centerLongitude);
        const to = from + wrapLongitude(b.center[0] - a.center[0]);
        for (const turn of [-360, 0, 360]) {
          ctx.moveTo(...xy(from + turn, a.center[1]));
          ctx.lineTo(...xy(to + turn, b.center[1]));
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawShadow() {
    const {start, step, penumbraStride, central, partial, firstContact, lastContact} = view.timeline;
    if (lunar && (activeTime < firstContact || activeTime > lastContact)) return;
    // At contact use a sample inside the eclipse so an exact local-start jump lights the map.
    const position = (activeTime - start) / step;
    const frameIndex = lunar
      ? Math.max(Math.ceil((firstContact - start) / step), Math.min(Math.floor((lastContact - start) / step), position))
      : position;
    const region = partial[Math.round(frameIndex / penumbraStride)];
    ctx.fillStyle = lunar ? '#62cfba9c' : '#a78af2a6';
    for (let i = 0; i < region.length; i += 3) {
      drawRegion(ctx, region[i], region[i + 1], region[i + 2]);
    }
    const core = central?.[Math.round(frameIndex)];
    if (!core) return;
    if (core.ring.every(Boolean)) {
      ctx.beginPath();
      polygon(ctx, core.ring);
      ctx.fillStyle = palette[core.kind];
      ctx.fill();
    }
    // A halo keeps the narrow moving shadow visible at world scale.
    if (core.center) {
      const [longitude, latitude] = core.center;
      ctx.beginPath();
      ctx.arc(...projected({longitude, latitude}), 9, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette[core.kind];
      ctx.stroke();
    }
  }

  function drawMoon() {
    if (!lunar || !lunarTrack.length) return;
    const time = activeTime ?? cityReference ?? Date.parse(view.time);
    if (diagramTime === time) return;
    diagramTime = time;
    const phase = drawLunarShadow(lunarCanvas, lunarShadow(MakeTime(new Date(time))), lunarTrack);
    diagramClock.dateTime = new Date(time).toISOString();
    const stamp = clock(time);
    if (diagramClock.textContent !== stamp) diagramClock.textContent = stamp;
    if (diagramPhase.dataset.phase === phase) return;
    diagramPhase.dataset.phase = phase;
    diagramPhase.textContent = {
      outside: tr('Outside Earth’s shadow', 'पृथ्वी की छाया से बाहर'),
      penumbral: tr('Penumbral phase', 'उपच्छायात्मक चरण'),
      partial: tr('Partial phase', 'आंशिक चरण'),
      total: tr('Total phase', 'पूर्ण चरण')
    }[phase];
  }

  function draw() {
    if (baseDirty) {
      drawBase(baseContext);
      baseDirty = false;
    }
    ctx.drawImage(base, 0, 0);
    if (!view) return;
    if (activeTime !== null) drawShadow();
    else {
      const reference = cityReference ?? Date.parse(view.time);
      slider.value = (reference - view.timeline.start) / 1000;
      slider.setAttribute('aria-valuetext', clock(reference));
    }
    drawMoon();
    if (cityReference !== undefined) {
      const time = activeTime ?? cityReference;
      cityView.draw(time);
      citySlider.value = (time - view.timeline.start) / 1000;
      const localTime = clock(time, point.zone, true);
      if (citySlider.getAttribute('aria-valuetext') !== localTime) citySlider.setAttribute('aria-valuetext', localTime);
    }
    for (const pin of pins) drawPin(pin.site, palette[pin.kind], 4);
    if (point) drawPin(point, '#fff4e7', 7);
  }

  function setZoom(value) {
    zoom = Math.max(1, Math.min(16, value));
    const latitudeLimit = 90 - 90 / zoom;
    centerLatitude = Math.max(-latitudeLimit, Math.min(latitudeLimit, centerLatitude));
    zoomOut.disabled = zoom === 1;
    zoomIn.disabled = zoom === 16;
    canvas.classList.toggle('is-zoomed', zoom > 1);
    baseDirty = true;
    draw();
  }

  function reset() {
    centerLongitude = view ? Math.round(view.longitude / 15) * 15 : 0;
    centerLatitude = 0;
    setZoom(1);
  }

  function updateLocalPhase() {
    if (!localPhase || !localWindow) return;
    localPhase.hidden = activeTime === null;
    if (activeTime === null) return;
    const state = activeTime < localWindow.start ? 'before' : activeTime > localWindow.end ? 'after'
      : localWindow.intervals.some(([from, to]) => activeTime >= from && activeTime <= to) ? 'active' : 'below';
    if (localPhase.dataset.state === state) return;
    localPhase.dataset.state = state;
    localPhase.textContent = {
      before: tr('Eclipse has not started here', 'यहाँ ग्रहण अभी शुरू नहीं हुआ'),
      active: tr('Eclipse visible here at this time', 'इस समय यहाँ ग्रहण दिख रहा है'),
      below: tr('Below the horizon at this time', 'इस समय क्षितिज से नीचे'),
      after: tr('Eclipse has ended here', 'यहाँ ग्रहण समाप्त हो चुका है')
    }[state];
  }

  function markLocalStart() {
    const timeline = view?.timeline;
    const visible = timeline && localWindow && localWindow.start >= timeline.start && localWindow.start <= timeline.end;
    jump.hidden = cityTick.hidden = !visible;
    if (visible) {
      cityTick.style.left = `${100 * (localWindow.start - timeline.start) / (timeline.end - timeline.start)}%`;
      jump.textContent = `${tr('Jump to local start', 'स्थानीय शुरुआत पर जाएँ')} · ${clock(localWindow.start, point.zone)}`;
    }
  }

  function setTime(time) {
    const {start, end} = view.timeline;
    if (activeTime === null) {
      baseDirty = true;
      overview.setAttribute('aria-pressed', 'false');
      if (lunar) lunarKeyLabel.textContent = tr('Eclipse visible at this time', 'इस समय ग्रहण दिखेगा');
    }
    activeTime = Math.max(start, Math.min(end, time));
    const stamp = clock(activeTime);
    if (now.value !== stamp) {
      now.value = stamp;
      slider.setAttribute('aria-valuetext', stamp);
    }
    slider.value = (activeTime - start) / 1000;
    updateLocalPhase();
    draw();
  }

  function pause() {
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = lastUpdate = undefined;
    play.textContent = tr('Play', 'चलाएँ');
    cityPlay.textContent = play.textContent;
    cityPlay.setAttribute('aria-label', tr('Play local view', 'स्थानीय दृश्य चलाएँ'));
  }

  function fullPath() {
    pause();
    if (activeTime !== null) baseDirty = true;
    activeTime = null;
    overview.setAttribute('aria-pressed', 'true');
    now.value = tr('Full eclipse view', 'ग्रहण का पूरा दृश्य');
    if (lunar) lunarKeyLabel.textContent = tr('Eclipse visible at some point', 'ग्रहण किसी समय दिखेगा');
    updateLocalPhase();
    draw();
  }

  function configureTimeline() {
    const {start, end} = view.timeline;
    slider.max = (end - start) / 1000;
    citySlider.max = slider.max;
    slider.value = 0;
    slider.setAttribute('aria-valuetext', clock(start));
    for (const [element, time] of [[q('solar-map-start'), start], [q('solar-map-end'), end]]) {
      element.dateTime = new Date(time).toISOString();
      element.textContent = clock(time).slice(11);
    }
    timelinePanel.hidden = false;
    fullPath();
  }

  function advance(timestamp) {
    const {start, end} = view.timeline;
    const elapsed = lastUpdate === undefined ? 0 : Math.min(timestamp - lastUpdate, 100);
    lastUpdate = timestamp;
    setTime(activeTime + elapsed * (end - start) / playbackDuration);
    if (activeTime < end) animation = requestAnimationFrame(advance);
    else pause();
  }

  function togglePlayback() {
    if (!view?.timeline) return;
    if (animation !== undefined) {
      pause();
      return;
    }
    const {start, end} = view.timeline;
    const time = activeTime ?? start;
    setTime(time >= end ? start : time);
    play.textContent = tr('Pause', 'रोकें');
    cityPlay.textContent = play.textContent;
    cityPlay.setAttribute('aria-label', tr('Pause local view', 'स्थानीय दृश्य रोकें'));
    animation = requestAnimationFrame(advance);
  }
  play.addEventListener('click', togglePlayback);
  cityPlay.addEventListener('click', () => {
    if (activeTime === null && localWindow) setTime(localWindow.start);
    togglePlayback();
  });
  for (const control of [slider, citySlider]) {
    control.addEventListener('input', () => {
      pause();
      setTime(view.timeline.start + control.valueAsNumber * 1000);
    });
  }
  overview.addEventListener('click', fullPath);
  jump.addEventListener('click', () => {
    if (!localWindow) return;
    pause();
    setTime(localWindow.start);
  });

  function renderLocation(local) {
    location.replaceChildren();
    cityView.setLocation(lunar ? 'lunar' : 'solar', point, local);
    cityReference = Date.parse(local?.time ?? view.time);
    if (local && !local.peakVisible) {
      const window = local.visible.find(([start, end]) => local.time >= start && local.time <= end);
      if (window) {
        const [from, to] = window.map(value => Date.parse(value));
        const offset = Math.min(180000, (to - from) / 4);
        // Start the preview just inside the visible window when the maximum is on the horizon.
        if (cityReference === from) cityReference += offset;
        else if (cityReference === to) cityReference -= offset;
      }
    }
    cityFigure.hidden = false;
    draw();
    renderEclipsePhases(locationPhases, local, point.zone, 'h5');
    const title = document.createElement('h5');
    title.textContent = point.name;
    const phase = document.createElement('p');
    phase.className = 'solar-local-kind';
    phase.style.color = palette[local?.kind] ?? '';
    phase.textContent = label(local?.kind ?? 'none');
    location.append(title, phase);
    if (!local) return;
    localWindow = {
      start: Date.parse(local.start), end: Date.parse(local.end),
      intervals: local.visible.map(interval => interval.map(value => Date.parse(value)))
    };
    const times = document.createElement('dl');
    for (const [name, date] of [
      [tr('Visible from', 'दृश्यता शुरू'), local.start],
      [local.peakVisible ? tr('Peak', 'अधिकतम') : tr('Maximum above horizon', 'क्षितिज के ऊपर अधिकतम'), local.time],
      [tr('Visible until', 'दृश्यता समाप्त'), local.end]
    ]) {
      const dt = document.createElement('dt');
      dt.textContent = name;
      const dd = document.createElement('dd');
      const time = document.createElement('time');
      time.dateTime = date;
      time.textContent = clock(date, point.zone);
      dd.append(time);
      times.append(dt, dd);
    }
    const summary = document.createElement('div');
    summary.className = 'eclipse-city-summary';
    const timing = document.createElement('div');
    timing.append(times);
    localPhase = document.createElement('p');
    localPhase.className = 'solar-map-local-phase';
    timing.append(localPhase);
    const coverage = document.createElement('div');
    renderEclipseCoverage(coverage, local);
    summary.append(timing, coverage);
    location.append(summary);
    markLocalStart();
    updateLocalPhase();
  }

  function pick(site, recenter = false) {
    if (!view || !worker) return;
    point = site;
    upcoming.setLocation(site);
    cityReference = undefined;
    cityView.clear();
    cityFigure.hidden = true;
    localWindow = localPhase = undefined;
    locationPhases.hidden = true;
    markLocalStart();
    selection.preferred = site;
    if (recenter && zoom > 1) {
      centerLongitude = site.longitude;
      centerLatitude = site.latitude;
      setZoom(zoom);
    } else {
      draw();
    }
    location.hidden = false;
    location.textContent = tr('Calculating local visibility…', 'स्थानीय दृश्यता की गणना…');
    worker.postMessage({
      action: 'point', id: ++pointId, time: view.time,
      latitude: site.latitude, longitude: site.longitude
    });
  }

  function makeCityButton(city, kind, start) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = cityName(city);
    if (kind) {
      const badge = document.createElement('small');
      badge.textContent = label(kind);
      badge.style.color = palette[kind];
      if (start) {
        const time = document.createElement('time');
        time.dateTime = start;
        time.textContent = `${tr('Starts', 'शुरू')} ${clock(start, city[5]).slice(11)}`;
        badge.append(time);
      }
      button.append(badge);
    }
    button.addEventListener('click', () => {
      input.value = '';
      suggestions.hidden = true;
      pick(fromCity(city), true);
    });
    li.append(button);
    return li;
  }

  function search() {
    const terms = normalize(input.value.trim()).split(/\s+/).filter(Boolean);
    suggestions.hidden = !terms.length;
    if (!terms.length) return;
    const matches = [];
    for (const city of cities ?? []) {
      const words = normalize(`${city[0]} ${city[1]} ${countryName(city[2])}`);
      if (terms.every(word => words.includes(word))) matches.push(city);
      if (matches.length === 8) break;
    }
    suggestions.replaceChildren(...matches.map(city => makeCityButton(city)));
    if (!matches.length) {
      const empty = document.createElement('li');
      empty.textContent = tr('No cities found. You can select coordinates on the map.', 'कोई शहर नहीं मिला। मानचित्र पर निर्देशांक चुन सकते हैं।');
      suggestions.append(empty);
    }
  }

  function load(type, time, preferred, scroll) {
    pause();
    preferred = localizedSite(preferred);
    selection = {type, time, preferred};
    upcoming.setLocation(preferred ?? null);
    worker?.terminate();
    const id = ++eventId;
    lunar = type === 'lunar';
    view = point = undefined;
    activeTime = null;
    lunarTrack = [];
    diagramTime = undefined;
    localWindow = localPhase = undefined;
    cityReference = undefined;
    cityView.clear();
    cityFigure.hidden = true;
    timelinePanel.hidden = cityTick.hidden = jump.hidden = true;
    pins = [];
    panel.hidden = false;
    lunarDiagram.hidden = true;
    q('solar-map-key').hidden = lunar;
    q('lunar-map-key').hidden = !lunar;
    overview.textContent = lunar ? tr('Full visibility', 'पूरी दृश्यता') : tr('Full path', 'पूरा पथ');
    q('lab-eclipse-map-title').textContent = lunar
      ? tr('Lunar eclipse visibility', 'चंद्र ग्रहण की दृश्यता')
      : tr('Solar eclipse path', 'सूर्य ग्रहण का पथ');
    canvas.setAttribute('aria-label', lunar
      ? tr('World map of lunar eclipse visibility. Use the city search to check a location by keyboard.', 'चंद्र ग्रहण की दृश्यता का विश्व मानचित्र। कीबोर्ड से कोई स्थान जाँचने के लिए शहर खोजें।')
      : tr('Interactive world map of the selected solar eclipse. Use the city search to check a location by keyboard.', 'चुने हुए सूर्य ग्रहण का विश्व मानचित्र। स्थान जाँचने के लिए शहर की खोज का उपयोग करें।'));
    location.hidden = featured.hidden = suggestions.hidden = locationPhases.hidden = true;
    input.disabled = true;
    input.value = '';
    eventLabel.textContent = '';
    status.textContent = lunar
      ? tr('Calculating where the eclipse is visible…', 'ग्रहण कहाँ दिखेगा इसकी गणना…')
      : tr('Calculating the shadow path…', 'छाया के पथ की गणना…');
    reset();
    if (scroll) {
      panel.scrollIntoView({block: 'start'});
      q('lab-eclipse-map-title').focus({preventScroll: true});
    }
    function fail() {
      status.textContent = tr('Could not load the map. Try selecting the eclipse again.', 'मानचित्र लोड नहीं हुआ। फिर से ग्रहण चुनें।');
    }
    try {
      const source = lunar ? './lunar-eclipse-map-worker.js' : './solar-eclipse-map-worker.js';
      worker = new Worker(new URL(source, import.meta.url), {type: 'module'});
      worker.onerror = fail;
    } catch {
      fail();
      return;
    }
    worker.onmessage = ({data}) => {
      if (id !== eventId) return;
      if (data.action === 'point') {
        if (data.id !== pointId) return;
        if (data.error) location.textContent = tr('Local visibility could not be calculated.', 'स्थानीय दृश्यता की गणना नहीं हो सकी।');
        else renderLocation(data.local);
        return;
      }
      if (data.id !== eventId) return;
      if (data.action === 'cities') {
        if (!data.cities?.length) return;
        pins = data.cities.map(({city, kind}) => ({site: fromCity(city), kind}));
        featuredList.replaceChildren(...data.cities.map(item => makeCityButton(item.city, item.kind, item.start)));
        featured.hidden = false;
        draw();
        return;
      }
      if (data.error) { fail(); return; }
      view = data;
      eventLabel.textContent = `${tr('Global peak', 'वैश्विक अधिकतम')} · ${clock(data.time)} · ${label(data.kind)}`;
      status.textContent = !lunar && !data.track.length
        ? tr('This event has a partial visibility area only.', 'इस ग्रहण में केवल आंशिक दृश्यता क्षेत्र है।') : '';
      input.disabled = !cities;
      if (lunar) {
        const {start, end} = data.timeline;
        lunarTrack = Array.from({length: 65}, (_, index) =>
          lunarShadow(MakeTime(new Date(start + (end - start) * index / 64))));
        lunarDiagram.hidden = false;
      }
      reset();
      configureTimeline();
      if (preferred) pick(preferred);
    };
    worker.postMessage({action: 'path', id, time});
    landRequest ??= getAsset('land');
    landRequest.then(data => { if (id === eventId) { land = data; baseDirty = true; draw(); } })
      .catch(() => { landRequest = undefined; fail(); });
    citiesRequest ??= getAsset('cities');
    citiesRequest.then(data => { if (id === eventId) { cities = data; input.disabled = !view; } })
      .catch(() => { citiesRequest = undefined; });
  }

  input.addEventListener('input', search);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') suggestions.hidden = true;
    if (event.key === 'Enter') {
      event.preventDefault();
      suggestions.querySelector('button')?.click();
    }
  });
  zoomIn.addEventListener('click', () => {
    if (point && zoom === 1) {
      centerLongitude = point.longitude;
      centerLatitude = point.latitude;
    }
    setZoom(zoom * 2);
  });
  zoomOut.addEventListener('click', () => setZoom(zoom / 2));
  q('solar-map-reset').addEventListener('click', reset);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !view) return;
    pendingDrag = {x: event.clientX, y: event.clientY, moved: false};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pendingDrag || zoom === 1) return;
    const dx = event.clientX - pendingDrag.x;
    const dy = event.clientY - pendingDrag.y;
    if (!pendingDrag.moved && Math.hypot(dx, dy) < 5) return;
    pendingDrag = {x: event.clientX, y: event.clientY, moved: true};
    const scale = 360 / canvas.clientWidth / zoom;
    centerLongitude = wrapLongitude(centerLongitude - dx * scale);
    centerLatitude += dy * scale;
    setZoom(zoom);
  });
  canvas.addEventListener('pointerup', event => {
    const drag = pendingDrag;
    pendingDrag = undefined;
    if (!drag || drag.moved) return;
    const bounds = canvas.getBoundingClientRect();
    const u = (event.clientX - bounds.left) / bounds.width;
    const v = (event.clientY - bounds.top) / bounds.height;
    let nearest;
    let distance = 9;
    for (const {site} of pins) {
      const [x, y] = projected(site);
      const offset = Math.hypot((x / width - u) * bounds.width, (y / height - v) * bounds.height);
      if (offset < distance) {
        nearest = site;
        distance = offset;
      }
    }
    const longitude = wrapLongitude(centerLongitude + (u - .5) * 360 / zoom);
    const latitude = Math.max(-90, Math.min(90, centerLatitude - (v - .5) * 180 / zoom));
    pick(nearest ?? {name: `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`, latitude, longitude, zone: 'UTC'});
  });
  canvas.addEventListener('pointercancel', () => { pendingDrag = undefined; });
  dispose = () => { pause(); ++eventId; worker?.terminate(); upcoming.dispose(); };
  if (selection) load(selection.type, selection.time, selection.preferred, false);
  return (type, time, preferred) => load(type, time, preferred, true);
}
