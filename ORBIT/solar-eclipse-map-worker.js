import {Observer, MakeTime, SearchGlobalSolarEclipse} from './vendor/astronomy.js';
import {solarEclipseAt} from './eclipse-visibility.js';
import {shadowFrame, earthPoint, centralFootprint, shadowAt, visibilityAt} from './solar-eclipse-geometry.js';
import {mapGrid, rowRuns} from './eclipse-map-grid.js';

const day = 86400000;
const kinds = ['total', 'annular', 'partial'];
const frameMs = 30000;
const penumbraStride = 2;
const paddingFrames = 4;

function forLocation(peak, latitude, longitude, includeDetails = false) {
  return solarEclipseAt(peak, new Observer(latitude, longitude, 0), includeDetails);
}

function calculatePath(peak) {
  const time = MakeTime(new Date(peak));
  const halfFrames = 540;
  const start = peak - halfFrames * frameMs;
  const frames = Array.from({length: 2 * halfFrames + 1}, (_, index) =>
    shadowFrame(time.AddDays((index - halfFrames) * frameMs / day)));
  const central = frames.map(centralFootprint);
  const cells = mapGrid();
  const seen = new Uint8Array(cells.length);
  const partial = [];
  for (let frameIndex = 0; frameIndex < frames.length; frameIndex += penumbraStride) {
    const frame = frames[frameIndex];
    const runs = [];
    rowRuns(index => {
      const visible = shadowAt(cells[index], frame, false) === 'partial';
      if (visible) seen[index] = 1;
      return visible;
    }, (from, to, lat) => runs.push(from, to, lat));
    partial.push(Int16Array.from(runs));
  }
  const region = [];
  rowRuns(index => seen[index], (from, to, lat) => region.push([from, to, lat]));

  const first = central.findIndex(Boolean);
  const last = central.findLastIndex(Boolean);
  const firstPartial = partial.findIndex(frame => frame.length);
  const lastPartial = partial.findLastIndex(frame => frame.length);
  const firstVisible = Math.min(first < 0 ? frames.length : first,
    firstPartial < 0 ? frames.length : firstPartial * penumbraStride);
  const lastVisible = Math.max(last, lastPartial * penumbraStride);
  if (firstVisible > lastVisible) throw new Error('No eclipse footprint found');

  // Keep a small buffer at both ends and align the start with a penumbra sample.
  const begin = Math.max(0, Math.floor((firstVisible - paddingFrames) / penumbraStride) * penumbraStride);
  const end = Math.min(frames.length - 1, Math.ceil((lastVisible + paddingFrames) / penumbraStride) * penumbraStride);
  const timeline = {
    start: start + begin * frameMs, end: start + end * frameMs, step: frameMs, penumbraStride,
    central: central.slice(begin, end + 1),
    partial: partial.slice(begin / penumbraStride, end / penumbraStride + 1)
  };
  return {region, track: first < 0 ? [] : central.slice(first, last + 1), frames, timeline};
}

async function featuredCities(peak, frames) {
  const response = await fetch('./assets/eclipse-cities.json');
  if (!response.ok) return [];
  const cities = await response.json();
  const featured = [];
  const sampled = frames.filter((_, index) => index % 2 === 0);
  for (const city of cities) {
    const [, , country, latitude, longitude] = city;
    const estimate = visibilityAt(earthPoint(latitude, longitude), sampled);
    if (estimate === 'none' || featured.filter(item => item.kind === estimate).length >= 3) continue;
    if (featured.some(item => item.city[2] === country &&
      Math.hypot(item.city[3]-latitude, item.city[4]-longitude) < .7)) continue;
    const local = forLocation(peak, latitude, longitude);
    if (!local || featured.filter(item => item.kind === local.kind).length >= 3) continue;
    featured.push({city, kind: local.kind, start: local.start});
    if (kinds.every(kind => featured.filter(item => item.kind === kind).length >= 3)) break;
  }
  return featured.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

self.onmessage = async ({data: {action, id, time, latitude, longitude}}) => {
  try {
    const peak = Date.parse(time);
    if (action === 'point') {
      self.postMessage({action, id, local: forLocation(peak, latitude, longitude, true)});
      return;
    }
    const event = SearchGlobalSolarEclipse(new Date(peak - day));
    const {region, track, frames, timeline} = calculatePath(event.peak.date.getTime());
    self.postMessage({
      action, id, region, track, timeline, time: event.peak.date.toISOString(), kind: event.kind,
      longitude: Number.isFinite(event.longitude) ? event.longitude : region[Math.floor(region.length / 2)]?.[0] ?? 0
    }, timeline.partial.map(frame => frame.buffer));
    self.postMessage({action: 'cities', id, cities: await featuredCities(event.peak.date.getTime(), frames)});
  } catch {
    self.postMessage({action, id, error: true});
  }
};
