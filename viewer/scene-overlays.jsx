import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { AstroTime, MakeTime, Rotation_EQJ_ECL, RotateVector, Vector } from 'astronomy-engine';
import horizonsSpacecraft from './horizons-spacecraft.json';
import { additionalJourneys } from '../ORBIT/lab-missions.js';
import { au, bodies, day, ephemerisAt, julianDate, positionOf } from './ephemeris.mjs';

const nameById = Object.fromEntries(bodies.map(body => [body.id.toLowerCase(), body.id]));
const historical = additionalJourneys.map(mission => ({
  ...mission,
  waypoints: mission.stops.filter(stop => nameById[stop[5]])
    .map(stop => ({ time: Date.parse(stop[0]), body: nameById[stop[5]] })),
})).filter(mission => mission.waypoints.length > 1);

// JPL Horizons spacecraft state vectors, heliocentric J2000 ecliptic AU and AU/day.
export const missions = [...horizonsSpacecraft.map(mission => ({
  ...mission,
  waypoints: mission.samples.map(([jd, ...state]) => ({
    time: +AstroTime.FromTerrestrialTime(jd - 2451545).date,
    point: state.slice(0, 3),
    velocity: state.slice(3),
  })),
})), ...historical];

const skyRotation = Rotation_EQJ_ECL();
const skyRadius = 136;
// J2000 right ascension (hours) and declination (degrees).
const constellations = [
  { name: 'Orion', stars: [[5.9195,7.4071],[5.6036,-1.2019],[5.6793,-1.9426],[5.5334,-0.2991],[5.4189,6.3497],[5.2423,-8.2016],[5.7959,-9.6696]],
    edges: [[0,1],[1,2],[1,3],[3,4],[3,5],[2,6],[5,6]], label: [5.52,8.9] },
  { name: 'Monoceros', stars: [[6.4803,-7.0323],[6.2476,-6.2748],[6.3961,4.5929],[6.5484,7.3329],[7.6875,-9.5511],[7.1977,-0.4928]],
    edges: [[0,1],[0,2],[2,3],[2,5],[5,4]], label: [6.97,5.0] },
  { name: 'Lepus', stars: [[5.5455,-17.8223],[5.4708,-20.7592],[5.2155,-16.2055],[5.0910,-22.3710],[5.7411,-22.4484],[5.9401,-14.1677],[5.7826,-14.8219],[5.8554,-20.8791],[5.2041,-11.8691],[5.2205,-12.9413]],
    edges: [[0,1],[0,2],[2,3],[3,1],[1,4],[4,7],[7,5],[5,6],[6,0],[2,9],[9,8]], label: [5.49,-25.0] },
  { name: 'Canis Major', stars: [[6.7525,-16.7161],[6.3783,-17.9559],[7.0626,-15.6333],[6.9771,-28.9721],[7.1399,-26.3932],[7.4016,-29.3031],[6.3386,-30.0634],[6.9032,-12.0386]],
    edges: [[1,0],[0,2],[2,7],[7,0],[0,4],[4,5],[4,3],[3,6]], label: [6.85,-23.0] },
  { name: 'Ursa Major', stars: [[11.0621,61.751],[11.0307,56.382],[11.8972,53.695],[12.257,57.033],[12.9005,55.960],[13.3987,54.925],[13.7923,49.313]],
    edges: [[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6]], label: [12.15,48.0] },
  { name: 'Cassiopeia', stars: [[0.1529,59.1498],[0.6751,56.5373],[0.9451,60.7167],[1.4303,60.2353],[1.9066,63.6701]],
    edges: [[0,1],[1,2],[2,3],[3,4]], label: [0.92,54.5] },
  { name: 'Cygnus', stars: [[20.6905,45.2803],[20.3705,40.2567],[19.512,27.9597],[19.7496,45.1308],[20.7702,33.9703]],
    edges: [[0,1],[1,2],[1,3],[1,4]], label: [20.53,31.6] },
];

function toSkyPoint([hours, degrees]) {
  const ra = hours * Math.PI / 12, dec = degrees * Math.PI / 180;
  const { x, y, z } = RotateVector(skyRotation, new Vector(Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra), Math.sin(dec), MakeTime(0)));
  return new THREE.Vector3(x, z, -y).multiplyScalar(skyRadius);
}

export function ConstellationLabels({ labels }) {
  return <div className="fly-constellation-labels" aria-hidden="true">
    {constellations.map(({ name }) => <span key={name} hidden ref={node => { labels.current[name] = node; }}>{name}</span>)}
  </div>;
}

export function Constellations({ labels }) {
  const sky = useRef();
  const { lines, stars, anchors, projected, ahead } = useMemo(() => {
    const groups = constellations.map(group => ({ ...group, positions: group.stars.map(toSkyPoint) }));
    const segments = groups.flatMap(group => group.edges.flatMap(edge => edge.flatMap(index => group.positions[index].toArray())));
    const geometry = new LineSegmentsGeometry().setPositions(segments);
    const material = new LineMaterial({ color: '#588ed1', linewidth: 1.65, opacity: 0.7, transparent: true, depthWrite: false });
    const lines = new LineSegments2(geometry, material);
    lines.frustumCulled = false;
    lines.raycast = () => null;
    return {
      lines,
      stars: new THREE.BufferGeometry().setFromPoints(groups.flatMap(group => group.positions)),
      anchors: groups.map(({ name, label }) => [name, toSkyPoint(label)]),
      projected: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
    };
  }, []);
  useEffect(() => () => {
    lines.geometry.dispose();
    lines.material.dispose();
    stars.dispose();
  }, [lines, stars]);
  useFrame(({ camera, size }) => {
    if (!sky.current) return;
    sky.current.position.copy(camera.position);
    camera.getWorldDirection(ahead);
    for (const [name, anchor] of anchors) {
      const label = labels.current[name];
      if (!label) continue;
      projected.copy(anchor).add(camera.position).project(camera);
      label.hidden = ahead.dot(anchor) <= 0 || Math.abs(projected.x) > 0.89 || Math.abs(projected.y) > 0.92;
      if (!label.hidden) {
        label.style.transform = `translate3d(${(projected.x + 1) * size.width / 2}px,${(1 - projected.y) * size.height / 2}px,0) translate(-50%,-50%)`;
      }
    }
  });
  return <group ref={sky}>
    <primitive object={lines} />
    <points geometry={stars} frustumCulled={false} raycast={() => null}>
      <shaderMaterial depthWrite={false} transparent
        vertexShader={`#include <common>
          #include <logdepthbuf_pars_vertex>
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = 4.0;
            #include <logdepthbuf_vertex>
          }`}
        fragmentShader={`#include <logdepthbuf_pars_fragment>
          void main() {
            float alpha = 1.0 - smoothstep(0.1, 0.49, length(gl_PointCoord - 0.5));
            if (alpha < 0.02) discard;
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(0.60, 0.79, 1.0, alpha);
          }`} />
    </points>
  </group>;
}

export function OrbitTrails({ trueScale, trailEpoch, toSpace, toMoon, relativeRef, visible }) {
  const trails = useMemo(() => bodies.filter(body => body.period).map(body => ({
    body,
    geometry: new THREE.BufferGeometry().setFromPoints(Array.from({ length: 28 }, (_, index) => {
      const t = MakeTime(trailEpoch - 2451545 - body.period * 0.16 * (1 - index / 27));
      const offset = positionOf(body, t);
      return body.parent ? toMoon(body, offset, trueScale) : toSpace(offset, trueScale);
    })),
  })), [trueScale, trailEpoch, toSpace, toMoon]);
  const nodes = useRef({});
  useEffect(() => () => trails.forEach(trail => trail.geometry.dispose()), [trails]);
  useFrame(() => {
    const frame = relativeRef.current;
    if (!frame) return;
    for (const { body } of trails) {
      const node = nodes.current[body.id];
      if (node) {
        node.position.copy(body.parent ? frame.relative[body.parent] : frame.sun);
        node.visible = visible(body);
      }
    }
  });
  return trails.map(({ body, geometry }) => <line key={body.id} geometry={geometry} raycast={() => null}
    ref={node => { nodes.current[body.id] = node; }}>
    <lineBasicMaterial color={body.color} transparent opacity={0.64} depthWrite={false} />
  </line>);
}

const orbitalExamples = [
  { name: 'ISS-type', altitude: 420, period: 92.7, inclination: 51.64, color: '#82dcff' },
  { name: 'Polar', altitude: 710, period: 99, inclination: 98.2, color: '#ffbd80' },
];
export function EarthOrbiters({ stateRef, relativeRef, trueScale, earthRadius, orbits }) {
  const group = useRef();
  const dots = useRef({});
  const tracks = useMemo(() => orbitalExamples.map((orbit, index) => {
    const radius = trueScale ? (6371 + orbit.altitude) / au : earthRadius * (1.5 + index * 0.4);
    const tilt = THREE.MathUtils.degToRad(orbit.inclination);
    const at = angle => new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle) * Math.sin(tilt),
      radius * Math.sin(angle) * Math.cos(tilt));
    return { ...orbit, at, geometry: new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 96 }, (_, step) => at(step / 96 * Math.PI * 2)),
    ) };
  }), [earthRadius, trueScale]);
  useEffect(() => () => tracks.forEach(track => track.geometry.dispose()), [tracks]);
  useFrame(({ camera }) => {
    const earth = relativeRef.current?.relative.Earth;
    if (!earth) return;
    group.current.position.copy(earth);
    group.current.visible = camera.position.distanceTo(earth) < earthRadius * 30;
    for (const track of tracks) {
      const minutes = (julianDate(stateRef.current.date.current) - 2451545) * 1440;
      dots.current[track.name]?.position.copy(track.at(minutes / track.period % 1 * Math.PI * 2));
    }
  });
  return <group ref={group} visible={false}>
    {tracks.map(track => <group key={track.name}>
      {orbits && <lineLoop geometry={track.geometry} raycast={() => null}>
        <lineBasicMaterial color={track.color} transparent opacity={0.52} depthWrite={false} />
      </lineLoop>}
      <mesh ref={node => { dots.current[track.name] = node; }} raycast={() => null}>
        <octahedronGeometry args={[earthRadius * 0.065]} />
        <meshBasicMaterial color={track.color} />
      </mesh>
    </group>)}
  </group>;
}

function spacecraftVector(a, b, progress) {
  if (a.velocity.length !== 3 || b.velocity.length !== 3) {
    return a.point.map((value, index) => THREE.MathUtils.lerp(value, b.point[index], progress));
  }
  const span = (b.time - a.time) / day;
  const squared = progress * progress, cubed = squared * progress;
  return a.point.map((value, index) =>
    (2 * cubed - 3 * squared + 1) * value + (cubed - 2 * squared + progress) * span * a.velocity[index] +
    (-2 * cubed + 3 * squared) * b.point[index] + (cubed - squared) * span * b.velocity[index]);
}

const spacecraftTrailPoints = 25;
const waypointCache = new Map();
function resolveWaypoint(waypoint) {
  if (waypoint.point) return waypoint;
  if (!waypointCache.has(waypoint)) {
    const point = ephemerisAt(julianDate(new Date(waypoint.time))).vectors[waypoint.body];
    waypointCache.set(waypoint, { ...waypoint, point, velocity: [] });
  }
  return waypointCache.get(waypoint);
}
function positionOnMission(route, time) {
  const index = route.waypoints.findIndex((stop, i) => i > 0 && time <= stop.time);
  if (index < 1 || time < route.waypoints[0].time) return null;
  const a = resolveWaypoint(route.waypoints[index - 1]);
  const b = resolveWaypoint(route.waypoints[index]);
  return spacecraftVector(a, b, (time - a.time) / (b.time - a.time));
}
function SpacecraftPath({ register }) {
  const colors = useMemo(() => Float32Array.from(Array.from({ length: spacecraftTrailPoints }, (_, i) => {
    const k = 0.13 + 0.87 * i / (spacecraftTrailPoints - 1);
    return [0.24 * k, 0.68 * k, 0.75 * k];
  }).flat()), []);
  const positions = useMemo(() => new Float32Array(spacecraftTrailPoints * 3), []);
  return <line ref={register} frustumCulled={false} visible={false} raycast={() => null}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      <bufferAttribute attach="attributes-color" args={[colors, 3]} />
    </bufferGeometry>
    <lineBasicMaterial vertexColors transparent opacity={0.68} depthWrite={false} />
  </line>;
}

export function Spacecraft({ stateRef, relativeRef, trueScale, toSpace, icons, trails, activeMission, selectMission, badge }) {
  const nodes = useRef({});
  const paths = useRef({});
  const lastDrawn = useRef({});
  const projected = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const frame = relativeRef.current;
    if (!frame) return;
    const label = badge.current;
    if (label) label.hidden = true;
    const time = +stateRef.current.date.current;
    for (const route of missions) {
      const marker = nodes.current[route.name];
      if (!marker) continue;
      const line = paths.current[route.name];
      const point = positionOnMission(route, time);
      marker.visible = icons && Boolean(point);
      if (line) line.visible = Boolean(point);
      if (!point) continue;
      marker.position.copy(toSpace(point, trueScale)).add(frame.sun);
      marker.scale.setScalar(Math.max(0.000001, camera.position.distanceTo(marker.position) * 0.007));
      if (line) {
        line.position.copy(frame.sun);
        const attribute = line.geometry.attributes.position;
        const earliest = route.waypoints[0].time;
        const latest = route.waypoints.at(-1).time;
        const start = Math.max(earliest, time - Math.min(365 * day, (latest - earliest) * 0.24));
        const key = Math.floor(time / 60000) + ':' + trueScale;
        if (lastDrawn.current[route.name]?.key !== key || lastDrawn.current[route.name]?.line !== line) {
          lastDrawn.current[route.name] = { key, line };
          for (let i = 0; i < spacecraftTrailPoints - 1; i++) {
            const sample = positionOnMission(route, start + (time - start) * i / (spacecraftTrailPoints - 1));
            const { x, y, z } = toSpace(sample, trueScale);
            attribute.setXYZ(i, x, y, z);
          }
        }
        const end = toSpace(point, trueScale);
        attribute.setXYZ(spacecraftTrailPoints - 1, end.x, end.y, end.z);
        attribute.needsUpdate = true;
      }
      if (label && marker.visible && activeMission === route.name) {
        projected.copy(marker.position).project(camera);
        label.hidden = projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 0.98 || Math.abs(projected.y) > 0.94;
        label.style.transform = `translate3d(${(projected.x + 1) * size.width / 2}px,${(1 - projected.y) * size.height / 2}px,0) translate(-50%,calc(-100% - 7px))`;
      }
    }
  });
  return missions.map(route => <group key={route.name}>
    {trails && <SpacecraftPath register={node => { paths.current[route.name] = node; }} />}
    <mesh ref={node => { nodes.current[route.name] = node; }} visible={false}
      onClick={event => { if (event.object.visible) { event.stopPropagation(); selectMission(route); } }}>
      <octahedronGeometry args={[1]} />
      <meshBasicMaterial color={activeMission === route.name ? '#ffe2a9' : '#85e4e6'} />
    </mesh>
  </group>);
}

export function trailDate(date) {
  return julianDate(new Date(Math.floor(+date / day) * day));
}
