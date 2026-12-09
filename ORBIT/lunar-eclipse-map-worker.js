import {GeoMoon, MakeTime, Observer, SearchLunarEclipse} from './vendor/astronomy.js';
import {localEclipseEntry} from './eclipse-visibility.js';
import {earthFixedRotation, earthPoint} from './solar-eclipse-geometry.js';
import {mapGrid, rowRuns} from './eclipse-map-grid.js';

const day = 86400000;
const minute = 60000;
const frameMs = minute;
const buffer = 10 * minute;
const kinds = ['total', 'partial', 'penumbral'];
let currentEvent;

function frameAt(ms) {
  const time = MakeTime(new Date(ms));
  const vector = earthFixedRotation(time)(GeoMoon(time));
  const refraction = Math.hypot(...vector) * Math.sin(34 / 60 * Math.PI / 180);
  // Sea-level upper limb and standard refraction, consistent with the contact lookup.
  return {vector, lift: refraction + 1738.1};
}

function moonAbove({position: [x, y, z], normal: [nx, ny, nz]}, {vector: [mx, my, mz], lift}) {
  return nx * (mx - x) + ny * (my - y) + nz * (mz - z) + lift >= 0;
}

function calculateVisibility(event) {
  const peak = event.peak.date.getTime();
  const first = event.peak.AddDays(-event.sd_penum / 1440).date.getTime();
  const last = event.peak.AddDays(event.sd_penum / 1440).date.getTime();
  const halfSpan = Math.ceil((last - peak + buffer) / frameMs) * frameMs;
  const start = peak - halfSpan;
  const end = peak + halfSpan;
  const cells = mapGrid();
  const seen = new Uint8Array(cells.length);
  const partial = [];
  const frames = [];

  for (let time = start; time <= end; time += frameMs) {
    const runs = [];
    if (time >= first && time <= last) {
      const frame = frameAt(time);
      frames.push({...frame, time});
      rowRuns(index => {
        const visible = moonAbove(cells[index], frame);
        if (visible) seen[index] = 1;
        return visible;
      }, (from, to, lat) => runs.push(from, to, lat));
    }
    partial.push(Int16Array.from(runs));
  }
  const region = [];
  rowRuns(index => seen[index], (from, to, lat) => region.push([from, to, lat]));
  const {vector: [x, y]} = frameAt(peak);
  return {
    region, longitude: Math.atan2(y, x) * 180 / Math.PI, frames,
    timeline: {start, end, step: frameMs, penumbraStride: 1, partial, firstContact: first, lastContact: last}
  };
}

function forLocation(event, latitude, longitude, includeDetails = false) {
  return localEclipseEntry('lunar', event, new Observer(latitude, longitude, 0), includeDetails);
}

async function featuredCities(event, frames) {
  const response = await fetch('./assets/eclipse-cities.json');
  if (!response.ok) return [];
  const cities = await response.json();
  const featured = [];
  const counts = new Map();
  const sampled = frames.filter((_, index) => index % 6 === 0);
  const targetKinds = event.kind === 'total' ? kinds : kinds.slice(event.kind === 'partial' ? 1 : 2);
  const peak = event.peak.date.getTime();
  const byPhase = [
    ['total', event.sd_total], ['partial', event.sd_partial], ['penumbral', event.sd_penum]
  ].filter(([, duration]) => duration > 0).map(([kind, duration]) =>
    [kind, sampled.filter(frame => Math.abs(frame.time - peak) <= duration * minute)]);
  for (const city of cities) {
    const [, , country, latitude, longitude] = city;
    const point = earthPoint(latitude, longitude);
    const estimate = byPhase.find(([, source]) => source.some(frame => moonAbove(point, frame)))?.[0];
    if (!estimate || counts.get(estimate) === 3) continue;
    if (featured.some(item => item.city[2] === country &&
      Math.hypot(item.city[3] - latitude, item.city[4] - longitude) < .7)) continue;
    const local = forLocation(event, latitude, longitude);
    if (!local || (counts.get(local.kind) ?? 0) >= 3) continue;
    counts.set(local.kind, (counts.get(local.kind) ?? 0) + 1);
    featured.push({city, kind: local.kind, start: local.start});
    if (targetKinds.every(kind => counts.get(kind) === 3)) break;
  }
  return featured.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

self.onmessage = async ({data: {action, id, time, latitude, longitude}}) => {
  try {
    if (action === 'point') {
      const local = currentEvent ? forLocation(currentEvent, latitude, longitude, true) : null;
      self.postMessage({action, id, local});
      return;
    }
    const event = SearchLunarEclipse(new Date(Date.parse(time) - day));
    currentEvent = event;
    const {region, longitude: mapLongitude, frames, timeline} = calculateVisibility(event);
    self.postMessage({action, id, region, longitude: mapLongitude, timeline, time: event.peak.date.toISOString(),
      kind: event.kind}, timeline.partial.map(frame => frame.buffer));
    self.postMessage({action: 'cities', id, cities: await featuredCities(event, frames)});
  } catch {
    self.postMessage({action, id, error: true});
  }
};
