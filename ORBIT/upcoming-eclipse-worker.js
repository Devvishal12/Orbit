import {
  Observer, SearchLocalSolarEclipse, NextLocalSolarEclipse, SearchLunarEclipse, NextLunarEclipse
} from './vendor/astronomy.js';
import {localEclipseEntry} from './eclipse-visibility.js';

const day = 86400000;
const searchYears = 25;

function nextVisible(type, observer, now) {
  const solar = type === 'solar';
  const from = new Date(now - day);
  const limit = now + searchYears * 365.25 * day;
  const peak = event => solar ? event.peak.time : event.peak;
  const next = event => solar ? NextLocalSolarEclipse(peak(event), observer) : NextLunarEclipse(peak(event));
  let event = solar ? SearchLocalSolarEclipse(from, observer) : SearchLunarEclipse(from);
  while (peak(event).date.getTime() <= limit + day) {
    // Check visibility intervals, including eclipses that first become visible after moonrise or sunrise.
    const local = localEclipseEntry(type, event, observer, true);
    if (local) {
      const start = Date.parse(local.start);
      if (start > now && start <= limit) {
        return {type, kind: local.kind, start: local.start, peak: local.time, end: local.end};
      }
    }
    event = next(event);
  }
  return null;
}

self.onmessage = ({data: {id, latitude, longitude, now}}) => {
  const observer = new Observer(latitude, longitude, 0);
  const events = Object.fromEntries(['solar', 'lunar'].map(type => {
    try {
      return [type, {event: nextVisible(type, observer, now)}];
    } catch {
      return [type, {error: true}];
    }
  }));
  self.postMessage({id, events});
};
