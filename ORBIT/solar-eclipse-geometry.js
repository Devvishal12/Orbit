import {Body, GeoMoon, GeoVector, KM_PER_AU, RotateVector, Rotation_EQJ_EQD, SiderealTime} from './vendor/astronomy.js';

const earthRadius = 6378.1366;
const flattening = 0.996647180302104;
const sunRadius = 695700;
const moonRadius = 1737.4;
const toRadians = Math.PI / 180;
const toDegrees = 1 / toRadians;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => v.map(x => x / Math.hypot(...v));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const wrapLongitude = x => ((x + 180) % 360 + 360) % 360 - 180;

export function earthFixedRotation(time) {
  const rotation = Rotation_EQJ_EQD(time);
  const turn = SiderealTime(time) * 15 * toRadians;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return vector => {
    const {x, y, z} = RotateVector(rotation, vector);
    return [(cos*x + sin*y)*KM_PER_AU, (cos*y - sin*x)*KM_PER_AU, z*KM_PER_AU];
  };
}

export function shadowFrame(time) {
  const fixed = earthFixedRotation(time);
  const moon = fixed(GeoMoon(time));
  const sun = fixed(GeoVector(Body.Sun, time, true));
  const axis = moon.map((value, index) => value - sun[index]);
  const separation = Math.hypot(...axis);
  return {
    moon, direction: unit(axis), sunDirection: unit(sun),
    innerSlope: (sunRadius - moonRadius) / separation,
    outerSlope: (sunRadius + moonRadius) / separation
  };
}

export function earthPoint(latitude, longitude) {
  const lat = latitude * toRadians, lon = longitude * toRadians;
  const normal = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const scale = earthRadius / Math.sqrt(1 - (1 - flattening ** 2) * normal[2] ** 2);
  return {normal, position: [normal[0] * scale, normal[1] * scale, normal[2] * scale * flattening ** 2]};
}

export function shadowAt(point, frame, includeCentral = true) {
  const {position: [px, py, pz], normal: [nx, ny, nz]} = point;
  const [sx, sy, sz] = frame.sunDirection;
  if (sx*nx + sy*ny + sz*nz < -.0145) return 'none';
  const [mx, my, mz] = frame.moon;
  const [dx, dy, dz] = frame.direction;
  const x = px-mx, y = py-my, z = pz-mz;
  const depth = x*dx + y*dy + z*dz;
  const offsetSquared = x*x + y*y + z*z - depth*depth;
  const core = moonRadius - depth * frame.innerSlope;
  if (includeCentral && offsetSquared < core*core) return core > 0 ? 'total' : 'annular';
  const edge = moonRadius + depth * frame.outerSlope;
  return offsetSquared < edge*edge ? 'partial' : 'none';
}

export function visibilityAt(point, frames) {
  let result = 'none';
  for (const frame of frames) {
    const kind = shadowAt(point, frame);
    if (kind === 'total' || kind === 'annular') return kind;
    if (kind === 'partial') result = kind;
  }
  return result;
}

function intersect(origin, direction) {
  const [x, y, z] = origin;
  const [dx, dy, dz] = direction;
  const f2 = flattening ** 2;
  const a = dx*dx + dy*dy + dz*dz / f2;
  const b = x*dx + y*dy + z*dz / f2;
  const c = x*x + y*y + z*z / f2 - earthRadius ** 2;
  const discriminant = b*b - a*c;
  if (discriminant < 0) return null;
  const distance = (-b - Math.sqrt(discriminant)) / a;
  if (distance < 0) return null;
  const px = x + distance*dx, py = y + distance*dy, pz = z + distance*dz;
  return {
    distance,
    point: [Math.atan2(py, px) * toDegrees, Math.atan2(pz, f2 * Math.hypot(px, py)) * toDegrees]
  };
}

export function centralFootprint(frame) {
  const {moon, direction, innerSlope} = frame;
  const center = intersect(moon, direction);
  const right = unit(cross(direction, [0, 0, 1]));
  const up = cross(direction, right);
  // Trace tangent rays from the Moon's rim. Their radius changes sign beyond the apex.
  const hits = Array.from({length: 20}, (_, index) => {
    const angle = index * Math.PI * 2 / 20;
    const offset = right.map((value, i) => value*Math.cos(angle) + up[i]*Math.sin(angle));
    const origin = moon.map((value, i) => value + moonRadius*offset[i]);
    const ray = direction.map((value, i) => value - innerSlope*offset[i]);
    return intersect(origin, ray);
  });
  const sample = center ?? hits.find(Boolean);
  if (!sample) return null;
  return {
    center: center?.point ?? null,
    kind: moonRadius - sample.distance * innerSlope < 0 ? 'annular' : 'total',
    ring: hits.map(hit => hit?.point ?? null)
  };
}
