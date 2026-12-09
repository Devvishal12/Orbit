import {tr} from './lab-language.js';
import {eclipseClock} from './eclipse-phase-details.js';

const types = ['solar', 'lunar'];
const eventTitle = type => type === 'solar' ? tr('Next solar eclipse', 'अगला सूर्य ग्रहण') : tr('Next lunar eclipse', 'अगला चंद्र ग्रहण');

const eclipseKind = kind => ({
  total: tr('Total', 'पूर्ण'),
  annular: tr('Annular', 'वलयाकार'),
  partial: tr('Partial', 'आंशिक'),
  penumbral: tr('Penumbral', 'उपच्छायात्मक')
})[kind];

function countdown(delta) {
  const seconds = Math.ceil(delta / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  return [
    days && `${days.toLocaleString()} ${tr('d', 'दि')}`,
    `${String(hours).padStart(2, '0')} ${tr('h', 'घं')}`,
    `${String(minutes).padStart(2, '0')} ${tr('m', 'मि')}`,
    `${String(seconds % 60).padStart(2, '0')} ${tr('s', 'से')}`
  ].filter(Boolean).join(' ');
}

const encoder = new TextEncoder();
function foldCalendarLine(line) {
  const chunks = [];
  let chunk = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      chunks.push(chunk);
      chunk = ' ';
      bytes = 1;
    }
    chunk += character;
    bytes += size;
  }
  chunks.push(chunk);
  return chunks.join('\r\n');
}

const calendarText = text => text.replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');
const calendarTime = date => new Date(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

export function eclipseCalendar(event, site, stamp = Date.now()) {
  const title = event.type === 'solar' ? tr('Solar eclipse', 'सूर्य ग्रहण') : tr('Lunar eclipse', 'चंद्र ग्रहण');
  const description = [
    eclipseKind(event.kind),
    `${tr('Visible start', 'दृश्यता शुरू')} ${eclipseClock(event.start, site.zone)}`,
    `${tr('Visible maximum', 'दृश्य अधिकतम')} ${eclipseClock(event.peak, site.zone)}`,
    `${tr('Visible end', 'दृश्यता समाप्त')} ${eclipseClock(event.end, site.zone)}`,
    tr('Predicted times assume an open horizon.', 'अनुमानित समय खुले क्षितिज के लिए हैं।')
  ].join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ORBIT//Visible Eclipses//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.type}-${calendarTime(event.start)}-${site.latitude.toFixed(4)}-${site.longitude.toFixed(4)}@orbit.local`,
    `DTSTAMP:${calendarTime(stamp)}`,
    `DTSTART:${calendarTime(event.start)}`,
    `DTEND:${calendarTime(event.end)}`,
    `SUMMARY:${calendarText(`${title} · ${site.name}`)}`,
    `LOCATION:${calendarText(site.name)}`,
    `DESCRIPTION:${calendarText(description)}`,
    'END:VEVENT', 'END:VCALENDAR', ''
  ].map(foldCalendarLine).join('\r\n');
}

export function mountUpcomingEclipses(container) {
  let worker;
  let interval;
  let site;
  let requestId = 0;
  let cards = [];

  function clearTimer() {
    clearInterval(interval);
    interval = undefined;
  }

  function update() {
    const now = Date.now();
    let expired = false;
    for (const {event, clock} of cards) {
      const wait = Date.parse(event.start) - now;
      if (wait > 0) clock.textContent = countdown(wait);
      else if (now < Date.parse(event.end)) clock.textContent = tr('Eclipse in progress', 'ग्रहण चल रहा है');
      else expired = true;
    }
    if (expired) load();
  }

  function render(results) {
    container.replaceChildren();
    const title = document.createElement('h5');
    title.textContent = `${tr('Upcoming eclipses', 'आने वाले ग्रहण')} · ${site.name}`;
    const grid = document.createElement('div');
    grid.className = 'eclipse-upcoming-grid';
    cards = [];
    for (const type of types) {
      const card = document.createElement('div');
      card.className = 'eclipse-upcoming-card';
      card.dataset.eclipse = type;
      const heading = document.createElement('strong');
      heading.textContent = eventTitle(type);
      card.append(heading);
      const {event, error} = results[type];
      if (event) {
        const clock = document.createElement('p');
        clock.className = 'eclipse-countdown';
        clock.setAttribute('role', 'timer');
        const date = document.createElement('time');
        date.dateTime = event.start;
        date.textContent = eclipseClock(event.start, site.zone);
        const label = document.createElement('p');
        label.textContent = `${tr('Visible start', 'दृश्यता शुरू')} · ${eclipseKind(event.kind)}`;
        const save = document.createElement('a');
        save.className = 'filter eclipse-save';
        save.textContent = tr('Save to calendar', 'कैलेंडर में सहेजें');
        save.setAttribute('aria-label', `${save.textContent} · ${heading.textContent}`);
        save.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(eclipseCalendar(event, site))}`;
        save.download = `orbit-${type}-eclipse-${event.start.slice(0, 10)}.ics`;
        card.append(clock, label, date, save);
        cards.push({event, clock});
      } else {
        const status = document.createElement('p');
        status.className = 'lab-note';
        status.textContent = error
          ? tr('Could not calculate upcoming eclipses.', 'आने वाले ग्रहणों की गणना नहीं हो सकी।')
          : tr('No visible eclipse found in the next 25 years.', 'अगले 25 वर्षों में कोई दृश्य ग्रहण नहीं मिला।');
        card.append(status);
      }
      grid.append(card);
    }
    container.append(title, grid);
    clearTimer();
    if (cards.length) {
      interval = setInterval(update, 1000);
      update();
    }
  }

  function load() {
    clearTimer();
    container.hidden = false;
    const loading = document.createElement('p');
    loading.className = 'lab-note';
    loading.setAttribute('role', 'status');
    loading.textContent = tr('Finding upcoming eclipses…', 'आने वाले ग्रहण खोज रहे हैं…');
    container.replaceChildren(loading);
    try {
      if (!worker) {
        worker = new Worker(new URL('./upcoming-eclipse-worker.js', import.meta.url), {type: 'module'});
        worker.onmessage = ({data}) => { if (data.id === requestId && site) render(data.events); };
        worker.onerror = () => {
          worker?.terminate();
          worker = undefined;
          if (site) render({solar: {error: true}, lunar: {error: true}});
        };
      }
      worker.postMessage({id: ++requestId, latitude: site.latitude, longitude: site.longitude, now: Date.now()});
    } catch {
      if (site) render({solar: {error: true}, lunar: {error: true}});
    }
  }

  function setLocation(location) {
    if (location && site && location.latitude === site.latitude && location.longitude === site.longitude
      && location.name === site.name && location.zone === site.zone) return;
    ++requestId;
    clearTimer();
    site = location;
    if (site) load();
    else {
      container.hidden = true;
      container.replaceChildren();
    }
  }

  return {
    setLocation,
    dispose() {
      setLocation(null);
      worker?.terminate();
      worker = undefined;
    }
  };
}
