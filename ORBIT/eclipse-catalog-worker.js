import {
  Observer,
  SearchGlobalSolarEclipse, NextGlobalSolarEclipse, SearchLocalSolarEclipse, NextLocalSolarEclipse,
  SearchLunarEclipse, NextLunarEclipse
} from './vendor/astronomy.js';
import {localEclipseEntry} from './eclipse-visibility.js';
import {indiaYear} from './eclipse-locations.js';

const dayMs = 86400000;
const iso = time => time.date.toISOString();

self.onmessage = ({data: {firstYear, lastYear, location}}) => {
  try {
    const observer = location ? new Observer(location.latitude, location.longitude, 0) : null;
    const padding = observer ? dayMs : 0;
    const start = new Date(Date.UTC(firstYear, 0, 1) - padding);
    const end = Date.UTC(lastYear + 1, 0, 1) + padding;
    const events = [];

    const solarEvents = observer ? [
      date => SearchLocalSolarEclipse(date, observer), time => NextLocalSolarEclipse(time, observer)
    ] : [SearchGlobalSolarEclipse, NextGlobalSolarEclipse];

    for (const [type, search, next] of [
      ['solar', ...solarEvents], ['lunar', SearchLunarEclipse, NextLunarEclipse]
    ]) {
      const peakOf = event => event.peak.time ?? event.peak;
      for (let event = search(start); peakOf(event).date < end; event = next(peakOf(event))) {
        if (!observer) {
          events.push({type, kind: event.kind, time: iso(peakOf(event))});
          continue;
        }
        const entry = localEclipseEntry(type, event, observer);
        if (!entry) continue;
        const year = Number(indiaYear.format(new Date(entry.time)));
        if (year >= firstYear && year <= lastYear) events.push(entry);
      }
    }
    events.sort((a, b) => a.time.localeCompare(b.time));
    self.postMessage({events});
  } catch {
    self.postMessage({failed: true});
  }
};
