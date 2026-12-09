import {
  AstroTime, Body, GeoMoonState, HelioState, JupiterMoons, MakeTime, RotateState, Rotation_EQJ_ECL
} from './vendor/astronomy.js';
import {smallBodyEpochs} from './ephemeris-elements.js';

export const kmPerAu = 149597870.7;
const secondsPerDay = 86400;
const deg = Math.PI / 180;
const eqjToEcliptic = Rotation_EQJ_ECL();
const planetaryBodies = {
  mercury: Body.Mercury, venus: Body.Venus, earth: Body.Earth, mars: Body.Mars,
  jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto
};
const jovianNames = {Io: 'io', Europa: 'europa', Ganymede: 'ganymede', Callisto: 'callisto'};
const gravity = {
  sun: 132712440041.9, earth: 398600.435, mars: 42828.375, jupiter: 126686534,
  saturn: 37931207.8, uranus: 5793939, neptune: 6836527, pluto: 975.5
};
const sampleCache = new Map();
const timelineCache = new Map();

const scale = (v, n) => v.map(x => x * n);
const add = (a, b) => a.map((x, i) => x + b[i]);
const cross = ([x, y, z], [a, b, c]) => [y*c - z*b, z*a - x*c, x*b - y*a];
const length = v => Math.hypot(...v);
const unit = v => scale(v, 1 / length(v));

function fromEquator(state) {
  const {x, y, z, vx, vy, vz} = RotateState(eqjToEcliptic, state);
  return {
    position: scale([x, y, z], kmPerAu),
    velocity: scale([vx, vy, vz], kmPerAu / secondsPerDay),
    status: 'computed'
  };
}

function smallBodyState(elements, julianDay) {
  const [epoch, axis, eccentricity, inclination, node, perihelion, anomaly, meanMotion] = elements;
  const mean = ((anomaly + (julianDay - epoch) * meanMotion) % 360) * deg;
  let eccentric = mean;
  for (let i = 0; i < 18; i++) {
    const correction = (eccentric - eccentricity * Math.sin(eccentric) - mean) / (1 - eccentricity * Math.cos(eccentric));
    eccentric -= correction;
    if (Math.abs(correction) < 1e-10) break;
  }
  const ci = Math.cos(inclination * deg), si = Math.sin(inclination * deg);
  const cn = Math.cos(node * deg), sn = Math.sin(node * deg);
  const cp = Math.cos(perihelion * deg), sp = Math.sin(perihelion * deg);
  const forward = [cn*cp - sn*sp*ci, sn*cp + cn*sp*ci, sp*si];
  const sideways = [-cn*sp - sn*cp*ci, -sn*sp + cn*cp*ci, cp*si];
  const a = axis * kmPerAu;
  const b = a * Math.sqrt(1 - eccentricity * eccentricity);
  const rate = meanMotion * deg / secondsPerDay / (1 - eccentricity * Math.cos(eccentric));
  return {
    position: add(scale(forward, a * (Math.cos(eccentric) - eccentricity)), scale(sideways, b * Math.sin(eccentric))),
    velocity: add(scale(forward, -a * Math.sin(eccentric) * rate), scale(sideways, b * Math.cos(eccentric) * rate)),
    status: 'estimate'
  };
}

export function positionsAt(date) {
  const time = MakeTime(date);
  // TT is within about two milliseconds of the TDB timescale used by Horizons.
  const julianDay = 2451545 + time.tt;
  let jupiterSystem;
  return {
    julianDay,
    state(body) {
      if (planetaryBodies[body.id]) return fromEquator(HelioState(planetaryBodies[body.id], time));
      if (body.parent === 'earth') return fromEquator(GeoMoonState(time));
      if (body.parent === 'jupiter' && jovianNames[body.name]) {
        jupiterSystem ??= JupiterMoons(time);
        return fromEquator(jupiterSystem[jovianNames[body.name]]);
      }
      if (smallBodyEpochs[body.id]) return smallBodyState(smallBodyEpochs[body.id], julianDay);
      return null;
    }
  };
}

export function orbitFromState(state, center, samples) {
  const {position, velocity} = state;
  const mu = gravity[center];
  const radius = length(position);
  const normal = unit(cross(position, velocity));
  const eccentricityVector = add(scale(cross(velocity, cross(position, velocity)), 1 / mu), scale(unit(position), -1));
  const e = length(eccentricityVector);
  const axis = 1 / (2 / radius - length(velocity) ** 2 / mu);
  if (!Number.isFinite(axis) || axis <= 0 || !(e < 1)) return [];
  const major = e > 1e-8 ? unit(eccentricityVector) : unit(position);
  const minor = cross(normal, major);
  const b = axis * Math.sqrt(1 - e * e);
  return Array.from({length: samples + 1}, (_, i) => {
    const angle = i / samples * 2 * Math.PI;
    return add(scale(major, axis * (Math.cos(angle) - e)), scale(minor, b * Math.sin(angle)));
  });
}

export const moonInterval = julianDay => Math.floor(julianDay * 144);

async function fetchMoonData(body, endpoint, fields, cache, limit, signal) {
  const parent = body.parent ?? 'pluto';
  const index = body.moonIndex ?? 0;
  const params = new URLSearchParams({parent, index, ...fields});
  const key = params.toString();
  if (cache.has(key)) return cache.get(key);
  const response = await fetch(`api/${endpoint}?${key}`, {signal});
  if (!response.ok) return {status: 'retry'};
  const result = await response.json();
  if (cache.size >= limit) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

export function moonSamples(body, interval, signal) {
  return fetchMoonData(body, 'moon-state', {interval}, sampleCache, 512, signal);
}

export function timelineSchedule(start, end, intervals) {
  const first = MakeTime(new Date(start)).tt;
  const last = MakeTime(new Date(end)).tt;
  // Horizons divides the TDB range evenly. Translate those same epochs back
  // to UTC for the slider and for the locally calculated planet positions.
  const frames = Array.from({length: intervals + 1}, (_, i) =>
    AstroTime.FromTerrestrialTime(first + (last - first) * i / intervals).date.getTime()
  );
  frames[0] = start;
  frames[intervals] = end;
  return {frames, parameters: {start: first + 2451545, end: last + 2451545, intervals}};
}

export function moonTimelineSamples(body, parameters, signal) {
  return fetchMoonData(body, 'moon-timeline', parameters, timelineCache, 64, signal);
}

export function timelineState(row) {
  return row ? {position: row.slice(1, 4), velocity: row.slice(4, 7), status: 'horizons'} : null;
}

export function interpolateMoon(result, julianDay) {
  if (result.status !== 'ready') return null;
  const [first, last] = result.samples;
  const step = (last[0] - first[0]) * secondsPerDay;
  const t = Math.max(0, Math.min(1, (julianDay - first[0]) * secondsPerDay / step));
  const position = [], velocity = [];
  for (let i = 1; i <= 3; i++) {
    const p = first[i], q = last[i], m = first[i+3] * step, n = last[i+3] * step;
    const a = 2*p - 2*q + m + n, b = -3*p + 3*q - 2*m - n;
    position.push(((a*t + b)*t + m)*t + p);
    velocity.push(((3*a*t + 2*b)*t + m) / step);
  }
  return {position, velocity, status: 'horizons'};
}
