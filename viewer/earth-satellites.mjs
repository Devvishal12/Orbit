import { MakeTime, RotateVector, Rotation_EQD_ECL, Vector } from 'astronomy-engine';
import { eciToGeodetic, gstime, propagate, twoline2satrec } from 'satellite.js';
import catalog from '../ORBIT/earth-satellite-catalog.json' with { type: 'json' };

const day = 86400000;
const maxAge = 7 * day;
export const earthSatellites = catalog.map(([id, name, description]) => ({ id, name, description, earthSatellite: true }));

export function readTle(payload) {
  const { a, b, source } = payload;
  if (typeof a !== 'string' || typeof b !== 'string' || a.length < 69 || b.length < 69) return null;
  const record = twoline2satrec(a, b);
  const epoch = (record.jdsatepoch - 2440587.5) * day;
  return Number.isFinite(epoch) && Number.isFinite(record.no) && record.no > 0
    ? { record, epoch, source, period: 2 * Math.PI / record.no } : null;
}

export function satellitePosition(elements, date, withEcliptic = true) {
  if (!elements || Math.abs(+date - elements.epoch) > maxAge) return null;
  const state = propagate(elements.record, date);
  if (!state?.position || !state.velocity) return null;
  const { x, y, z } = state.position;
  const { latitude, longitude, height } = eciToGeodetic(state.position, gstime(date));
  const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
  if (![x, y, z, latitude, longitude, height, speed].every(Number.isFinite)) return null;
  let ecliptic;
  if (withEcliptic) {
    // SGP4 returns TEME. Use the equator-of-date orientation for the display frame.
    // Longitude and latitude above are calculated directly from TEME and GMST.
    const time = MakeTime(date);
    const rotated = RotateVector(Rotation_EQD_ECL(time), new Vector(x, y, z, time));
    ecliptic = [rotated.x, rotated.y, rotated.z];
  }
  return { ecliptic, latitude, longitude, height, speed };
}

let snapshotRequest;
export async function loadEarthSatellite(id, signal) {
  let data;
  try {
    const response = await fetch('./api/orbit-elements?id=' + encodeURIComponent(id), { signal });
    if (response.ok) data = await response.json();
  } catch {
    if (signal?.aborted) return null;
  }
  const parse = payload => {
    if (!payload?.a?.startsWith('1 ' + id) || !payload?.b?.startsWith('2 ' + id)) return null;
    const elements = readTle(payload);
    return elements && Math.abs(Date.now() - elements.epoch) <= maxAge ? elements : null;
  };
  const recent = parse(data);
  if (recent) return recent;

  snapshotRequest ??= fetch('./assets/earth-orbit-snapshot.json')
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  const snapshot = (await snapshotRequest)?.elements[id];
  return snapshot && !signal?.aborted
    ? parse({ ...snapshot, source: snapshot.source + ' · bundled snapshot' }) : null;
}
