import { positionsAt } from '../ORBIT/ephemeris.js';
import { smallBodyEpochs } from '../ORBIT/ephemeris-elements.js';
import { Body, GeoMoonState, HelioState, JupiterMoons, MakeTime, RotateState, RotateVector, RotationAxis, Rotation_EQJ_ECL } from 'astronomy-engine';

export const day = 86400000;
export const au = 149597870.7;
export const j2000 = 2451545;
export const julianDate = date => date.getTime() / day + 2440587.5;
const radians = Math.PI / 180;
const tau = 2 * Math.PI;

const spins = {
  Mercury: [0.03, 1407.6], Venus: [177.36, -5832.5], Earth: [23.44, 23.9345],
  Mars: [25.19, 24.6229], Jupiter: [3.13, 9.925], Saturn: [26.73, 10.656],
  Uranus: [97.77, -17.24], Neptune: [28.32, 16.11], Pluto: [122.53, -153.29],
};

// JPL Horizons Saturn-centered state vectors at J2000 UTC (targets 606, 602, 605, 604),
// expressed as fixed Keplerian elements in the rendered Saturn equator.
// Entries contain semimajor axis (km), eccentricity, inclination, ascending node,
// longitude of periapsis, and mean anomaly. All angles are in degrees.
const saturnMoons = {
  Titan: [1222208.6, 0.0283796, 0.9971, 352.26945, 164.28153, 163.32409],
  Enceladus: [238419.9, 0.0063511, 1.32206, 359.57372, 135.51302, 7.1],
  Rhea: [527227.3, 0.0007969, 1.53206, 350.33882, 165.15109, 207.11002],
  Dione: [377652.9, 0.0029306, 1.31166, 358.8229, 164.88562, 332.15317],
};

export const bodies = [
  ['Sun', 695700, 0, '#fff2be'],
  ['Mercury', 2439.7, 87.97, '#ac9c90'],
  ['Venus', 6051.8, 224.7, '#ecc896'],
  ['Earth', 6371, 365.256, '#73b9ff'],
  ['Mars', 3389.5, 686.98, '#e99167'],
  ['Jupiter', 69911, 4332.59, '#e6c6a8'],
  ['Saturn', 58232, 10759.22, '#f5d5a1'],
  ['Uranus', 25362, 30688.5, '#a6e5ef'],
  ['Neptune', 24622, 60182, '#7a9eff'],
  ['Pluto', 1188.3, 90560, '#dbbeb1'],
  ['Moon', 1737.4, 27.322, '#d7d7d9', 'Earth'],
  ['Io', 1821.6, 1.769, '#f2cb76', 'Jupiter'],
  ['Europa', 1560.8, 3.551, '#d9c19e', 'Jupiter'],
  ['Ganymede', 2634.1, 7.155, '#b6a39a', 'Jupiter'],
  ['Callisto', 2410.3, 16.689, '#948788', 'Jupiter'],
  ['Titan', 2574.7, 15.945, '#dfb47f', 'Saturn'],
  ['Enceladus', 252.1, 1.370, '#e0edf4', 'Saturn'],
  ['Rhea', 763.8, 4.518, '#bcb6b2', 'Saturn'],
  ['Dione', 561.4, 2.737, '#c6c4c0', 'Saturn'],
  ['Ceres', 469.7, 0, '#b6ada2', null, 'Dwarf Planets'],
  ['Haumea', 780, 0, '#ccc5bb', null, 'Dwarf Planets'],
  ['Makemake', 715, 0, '#d2a790', null, 'Dwarf Planets'],
  ['Eris', 1163, 0, '#e5e2dd', null, 'Dwarf Planets'],
  ['Vesta', 262.7, 0, '#a49684', null, 'Asteroids'],
  ['Bennu', 0.246, 0, '#80726b', null, 'Asteroids'],
  ['Ryugu', 0.448, 0, '#89807d', null, 'Asteroids'],
  ['Psyche', 111.5, 0, '#a89887', null, 'Asteroids'],
  ['Halley', 5.5, 0, '#a9a8a6', null, 'Comets'],
  ['67P', 2, 0, '#ada69c', null, 'Comets'],
].map(([id, radius, period, color, parent, layer]) => ({
  id, radius, period: period || (layer ? 360 / smallBodyEpochs[id.toLowerCase()][7] : 0), color, parent, smallBody: Boolean(layer),
  layer: layer ?? (parent ? 'Major Moons' : id === 'Pluto' ? 'Dwarf Planets' : 'Planets'),
}));

const rotation = Rotation_EQJ_ECL();

export function axialOrientation(id) {
  const spin = spins[id];
  if (!spin) return null;
  const [tilt, hours] = spin;
  const { north, spin: primeMeridian } = RotationAxis(Body[id], MakeTime(0));
  const { x, y } = RotateVector(rotation, north);
  // Astronomy Engine reports the IAU north pole. Reverse it for retrograde angular momentum.
  const longitude = Math.atan2(y, x) + (hours < 0 ? Math.PI : 0);
  const angle = tilt * radians;
  const pole = [Math.sin(angle) * Math.cos(longitude), Math.sin(angle) * Math.sin(longitude), Math.cos(angle)];
  return { pole, hours, phase: primeMeridian * radians };
}

export const orientations = Object.fromEntries(Object.keys(spins).map(id => [id, axialOrientation(id)]));

function saturnMoonPosition(body, time) {
  const [axisKm, eccentricity, inclination, node, periapsis, epochAnomaly] = saturnMoons[body.id];
  const mean = epochAnomaly * radians + tau * (time.ut % body.period) / body.period;
  let eccentric = mean;
  for (let i = 0; i < 5; i++) {
    eccentric -= (eccentric - eccentricity * Math.sin(eccentric) - mean) / (1 - eccentricity * Math.cos(eccentric));
  }
  const axis = axisKm / au;
  const x = axis * (Math.cos(eccentric) - eccentricity);
  const y = axis * Math.sqrt(1 - eccentricity ** 2) * Math.sin(eccentric);
  const argument = (periapsis - node) * radians;
  const along = x * Math.cos(argument) - y * Math.sin(argument);
  const across = x * Math.sin(argument) + y * Math.cos(argument);
  const ascending = node * radians;
  const inc = inclination * radians;
  const u = along * Math.cos(ascending) - across * Math.cos(inc) * Math.sin(ascending);
  const v = along * Math.sin(ascending) + across * Math.cos(inc) * Math.cos(ascending);
  const w = across * Math.sin(inc);
  const [px, py, pz] = orientations.Saturn.pole;
  const horizontal = Math.hypot(px, py);
  const a = -py / horizontal;
  const b = px / horizontal;
  return [a * u - pz * b * v + px * w, b * u + pz * a * v + py * w, horizontal * v + pz * w];
}
function ecliptic(state) {
  const { x, y, z } = RotateState(rotation, state);
  return [x, y, z];
}

export function positionOf(body, time, jovian, smallBodies) {
  if (body.smallBody) return (smallBodies ?? positionsAt(time.date)).state({ id: body.id.toLowerCase() }).position.map(value => value / au);
  if (body.id === 'Sun') return [0, 0, 0];
  if (body.id === 'Moon') return ecliptic(GeoMoonState(time));
  if (body.parent === 'Saturn') return saturnMoonPosition(body, time);
  // JupiterMoons already includes the orientation of Jupiter's equator in EQJ.
  if (body.parent === 'Jupiter') return ecliptic((jovian ?? JupiterMoons(time))[body.id.toLowerCase()]);
  return ecliptic(HelioState(Body[body.id], time));
}

export function ephemerisAt(jd) {
  const time = MakeTime(jd - j2000);
  const jovian = JupiterMoons(time);
  const smallBodies = positionsAt(time.date);
  const vectors = {};
  const offsets = {};
  for (const body of bodies) {
    const local = positionOf(body, time, jovian, smallBodies);
    offsets[body.id] = local;
    vectors[body.id] = body.parent
      ? local.map((coordinate, index) => coordinate + vectors[body.parent][index])
      : local;
  }
  return { vectors, offsets };
}

export function distancesAt(date) {
  return ephemerisAt(julianDate(date)).vectors;
}

export function measureDistance(vectors, a, b) {
  const distanceAU = Math.hypot(...vectors[a].map((coordinate, index) => coordinate - vectors[b][index]));
  const distanceKm = distanceAU * au;
  return { distanceAU, distanceKm, distanceMiles: distanceKm * 0.621371, lightTimeSeconds: distanceKm / 299792.458 };
}

export function orbitSamples(body, date) {
  return Array.from({ length: 180 }, (_, index) =>
    positionOf(body, MakeTime(new Date(+date + index * body.period * day / 180))));
}
