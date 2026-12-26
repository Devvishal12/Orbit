import { moonFacts } from '../ORBIT/moon-facts.js';
import { au } from './ephemeris.mjs';
import { interpolateMoon, moonInterval, moonSamples, moonTimelineSamples, orbitFromState, positionsAt, timelineSchedule } from '../ORBIT/ephemeris.js';

export function catalogMoon(row) {
  const facts = moonFacts[row.parent]?.[row.name];
  return {
    ...row, id: row.name, parent: row.parent[0].toUpperCase() + row.parent.slice(1),
    radius: facts?.physical?.[0] ?? (row.name === 'Charon' ? 606 : 1),
    period: facts?.orbit?.[1] ?? (row.name === 'Charon' ? 6.387 : 0),
    color: '#b4aabf', layer: 'Major Moons', catalog: true,
    request: { parent: row.parent, moonIndex: row.index },
  };
}

export function catalogEpoch(date) {
  return positionsAt(date).julianDay;
}

export const catalogWindow = date => moonInterval(catalogEpoch(date));

export async function loadCatalogOrbit(body, interval, timeline, signal) {
  if (timeline) {
    const schedule = timelineSchedule(timeline.start, timeline.end, 160);
    return moonTimelineSamples(body.request, schedule.parameters, signal);
  }
  return moonSamples(body.request, interval, signal);
}

export function catalogState(result, epoch) {
  if (!result?.samples) return null;
  const samples = result.samples;
  if (samples.length === 2 && result.status === 'ready') return interpolateMoon(result, epoch);
  let low = samples.findIndex(Boolean), high = samples.findLastIndex(Boolean);
  if (low < 0 || high <= low) return null;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (samples[middle]?.[0] <= epoch) low = middle;
    else high = middle;
  }
  if (!samples[low] || !samples[high]) return null;
  if (epoch < samples[low][0] || epoch > samples[high][0]) return null;
  return interpolateMoon({ status: 'ready', samples: [samples[low], samples[high]] }, epoch);
}

export function catalogOrbitPath(state, parent) {
  return state ? orbitFromState(state, parent.toLowerCase(), 180).map(point => point.map(value => value / au)) : [];
}

export function catalogVector(state) {
  return state?.position.map(value => value / au) ?? null;
}
