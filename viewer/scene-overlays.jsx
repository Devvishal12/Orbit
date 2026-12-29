import { SceneSourceModel } from './scene-models.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { AstroTime, MakeTime, Rotation_EQJ_ECL, RotateVector, Vector } from 'astronomy-engine';
import constellationCatalog from './constellation-catalog.json';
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
// For modern Horizons samples TT-UTC is 37 leap seconds + 32.184 s.
// TDB-TT is below 2 ms. Preserve the legacy conversion for older archives.
function waypoints(samples) {
  return samples.map(([jd, x,y,z, vx,vy,vz]) => ({
    time: jd >= 2457754.501 ? Math.round((jd - 2440587.5)*day - 69184)
      : +AstroTime.FromTerrestrialTime(jd - 2451545).date,
    point:[x,y,z], velocity:[vx,vy,vz]
  }));
}
export const missions = [...horizonsSpacecraft.map(mission => ({
  ...mission,
  // Do not overwrite asteroid 16 Psyche's position or geometry with the probe.
  name: mission.name==='Psyche' ? 'Psyche spacecraft' : mission.name,
  waypoints: waypoints(mission.samples),
  transfer: historical.find(route => route.name === mission.name)?.waypoints,
  reference: mission.reference && {
    body: bodies.find(body => body.id === mission.reference.name),
    waypoints: waypoints(mission.reference.samples)
  }
})), ...historical.filter(route => !horizonsSpacecraft.some(item => item.name === route.name))];

// Keep the launch illustration available without interpolating across years
// with no samples, or overwriting a JPL vector with an illustrative position.
export function missionTrack(route, time) {
  const transfer = route.transfer;
  if (transfer && time < route.waypoints[0].time &&
      time >= transfer[0].time && time <= transfer.at(-1).time) return transfer;
  return route.waypoints;
}

const skyRotation = Rotation_EQJ_ECL();
const skyRadius = 136;
// D3-Celestial figure lines and label anchors in J2000 RA/Dec degrees.
// Serpens has two disjoint sets of paths and one catalog ID.
const skyFigures = new Map();
for (const [id, name, rank, label, paths] of constellationCatalog) {
  if (skyFigures.has(id)) skyFigures.get(id).paths.push(...paths);
  else skyFigures.set(id, { id, name, rank, label, paths: [...paths] });
}
export const constellations = [...skyFigures.values()];

function toSkyPoint([rightAscension, declination]) {
  const ra = rightAscension * Math.PI / 180, dec = declination * Math.PI / 180;
  const { x, y, z } = RotateVector(skyRotation, new Vector(Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra), Math.sin(dec), MakeTime(0)));
  return new THREE.Vector3(x, z, -y).multiplyScalar(skyRadius);
}

const notableStars = {
  Ori: ['Betelgeuse', 'Rigel', 'Bellatrix', 'Saiph', 'Alnitak', 'Alnilam', 'Mintaka'],
  CMa: ['Sirius', 'Adhara', 'Wezen', 'Mirzam'],
  UMa: ['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Mizar', 'Alkaid'],
  UMi: ['Polaris', 'Kochab', 'Pherkad'],
  Cas: ['Schedar', 'Caph', 'Ruchbah', 'Segin'],
  Tau: ['Aldebaran', 'Elnath'],
  Cyg: ['Deneb', 'Sadr', 'Albireo'],
  Lyr: ['Vega', 'Sheliak', 'Sulafat'],
  Aql: ['Altair', 'Tarazed', 'Alshain'],
  Boo: ['Arcturus', 'Izar'],
  Leo: ['Regulus', 'Denebola', 'Algieba'],
  Sco: ['Antares', 'Shaula', 'Sargas'],
  Crux: ['Acrux', 'Mimosa', 'Gacrux'],
  Car: ['Canopus', 'Miaplacidus'],
  Cen: ['Alpha Centauri', 'Hadar', 'Menkent'],
  Gem: ['Castor', 'Pollux', 'Alhena'],
  Aur: ['Capella', 'Menkalinan'],
  Vir: ['Spica', 'Porrima'],
  PsA: ['Fomalhaut'],
};

export function constellationAim(constellation) {
  return toSkyPoint(constellation.label).normalize();
}

export function constellationInfo(constellation) {
  const points = constellation.paths.flat().map(coordinate => toSkyPoint(coordinate).normalize());
  let diameter = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) diameter = Math.max(diameter, points[i].angleTo(points[j]));
  }
  return {
    stars: notableStars[constellation.id] ?? [],
    angularSpan: THREE.MathUtils.radToDeg(diameter),
    directions: new Set(constellation.paths.flat().map(pair => pair.join(','))).size,
  };
}

export function ConstellationBoundaries({ visibility, tracking }) {
  const [edges, setEdges] = useState(null);
  const shape = useRef();
  useEffect(() => {
    const controller = new AbortController();
    fetch('./assets/constellation-boundaries.json', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setEdges(data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const geometry = useMemo(() => edges ? new THREE.BufferGeometry().setFromPoints(edges.flatMap(edge => edge.map(toSkyPoint))) : null, [edges]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  useFrame(({ camera }) => {
    if (!shape.current) return;
    shape.current.position.copy(camera.position);
    shape.current.quaternion.copy(tracking.sky);
    shape.current.material.opacity = 0.22 * visibility.current;
    shape.current.visible = visibility.current > 0.01;
  });
  return geometry && <lineSegments ref={shape} geometry={geometry} frustumCulled={false} raycast={() => null}>
    <lineBasicMaterial color="#7791b5" opacity={0.22} transparent depthWrite={false} />
  </lineSegments>;
}

export function ConstellationLabels({ labels }) {
  return <div className="fly-constellation-labels" aria-hidden="true">
    {constellations.map(({ id, name }) => <span key={id} hidden ref={node => { labels.current[id] = node; }}>{name}</span>)}
  </div>;
}

export function Constellations({ labels, visibility, tracking, relativeRef }) {
  const sky = useRef();
  const { lines, stars, anchors, projected, ahead } = useMemo(() => {
    const points = new Map();
    const segments = [];
    for (const { paths } of constellations) {
      for (const path of paths) {
        const directions = path.map(coordinate => {
          const key = coordinate.join(',');
          if (!points.has(key)) points.set(key, toSkyPoint(coordinate));
          return points.get(key);
        });
        for (let index = 1; index < directions.length; index++) {
          segments.push(...directions[index - 1].toArray(), ...directions[index].toArray());
        }
      }
    }
    const geometry = new LineSegmentsGeometry().setPositions(segments);
    const material = new LineMaterial({ color: '#588ed1', linewidth: 1.65, opacity: 0.7, transparent: true, depthWrite: false });
    const lines = new LineSegments2(geometry, material);
    lines.frustumCulled = false;
    lines.raycast = () => null;
    return {
      lines,
      stars: new THREE.BufferGeometry().setFromPoints(Array.from(points.values())),
      anchors: constellations.map(({ id, name, label }) => [id, name, toSkyPoint(label)]),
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
    sky.current.quaternion.copy(tracking.sky);
    const opacity = visibility.current;
    lines.visible = opacity > 0.01;
    lines.material.opacity = 0.7 * opacity;
    camera.getWorldDirection(ahead);
    const occupied = [];
    for (const [id, name, anchor] of anchors) {
      const label = labels.current[id];
      if (!label) continue;
      projected.copy(anchor).applyQuaternion(tracking.sky);
      const horizon = relativeRef.current?.horizon;
      const facing = ahead.dot(projected) > 0 && (!horizon || horizon.dot(projected) >= 0);
      projected.add(camera.position).project(camera);
      const x = (projected.x + 1) * size.width / 2;
      const y = (1 - projected.y) * size.height / 2;
      const halfWidth = name.length * Math.min(6, Math.max(3.5, size.height * 0.007));
      label.hidden = opacity < 0.01 || !facing || x < halfWidth || x > size.width - halfWidth
        || y < 12 || y > size.height - 12
        || occupied.some(place => Math.abs(place.y - y) < 21 && Math.abs(place.x - x) < place.halfWidth + halfWidth + 8);
      if (!label.hidden) {
        occupied.push({ x, y, halfWidth });
        label.style.opacity = opacity;
        label.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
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

export function OrbitTrails({ trueScale, trailEpoch, toSpace, toMoon, relativeRef, visible, radiusFor }) {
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
  useFrame(({ camera }) => {
    const frame = relativeRef.current;
    if (!frame) return;
    for (const { body } of trails) {
      const node = nodes.current[body.id];
      if (node) {
        node.position.copy(body.parent ? frame.relative[body.parent] : frame.sun);
        const localFade = body.parent ? 1 - THREE.MathUtils.smoothstep(
          camera.position.distanceTo(node.position), radiusFor(body.parent) * 9, radiusFor(body.parent) * 25) : 1;
        const opacity = 0.12 * frame.orbitOpacity * localFade;
        node.visible = visible(body) && opacity > 0;
        node.material.opacity = opacity;
      }
    }
  });
  return trails.map(({ body, geometry }) => <line key={body.id} geometry={geometry} raycast={() => null}
    ref={node => { nodes.current[body.id] = node; }}>
    <lineBasicMaterial color={body.color} transparent opacity={0.12} depthWrite={false} />
  </line>);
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

import { craftTrailOpacity, syncTrail } from './orbit-track.mjs';
const spacecraftTrailPoints = 48;
export function trailVertexColors(count) {
  return Float32Array.from({ length: count * 4 }, (_, index) =>
    index % 4 === 3 ? (Math.floor(index / 4) / (count - 1)) ** .82 : 1);
}
// A local trail must subtract the parent's position at *each* sample.
function relativeMissionSample(route, time) {
  const p = interpolateState(route.waypoints,time);
  const origin = interpolateState(route.reference.waypoints,time);
  return p && origin && p.map((v,i)=>v-origin[i]);
}

function trailWindow(route,track,time) {
  if (track===route.waypoints && route.reference) {
    const p=relativeMissionSample(route,time);
    const km=p && Math.hypot(...p)*au;
    // Match the fully parent-relative region of positionOnMission.
    if (km && km<6000000) {
      const mu={Mars:42828.375, Jupiter:126686534, Mercury:22031.87}[route.reference.body.id];
      // A local dynamical timescale, not an assumed circular trajectory.
      if(mu) return {local:true,span:Math.min(5*day, 1250*Math.sqrt(km**3/mu))};
    }
  }
  const outbound = ['Voyager 1','Voyager 2','Pioneer 10','Pioneer 11','New Horizons'].includes(route.name);
  const cap = outbound ? 510 : route.name==='Parker Solar Probe' ? 16 : 58;
  return {local:false,span:Math.min(cap*day, (track.at(-1).time-track[0].time)*(outbound ? .55 : .24))};
}
const waypointCache = new Map();
function resolveWaypoint(waypoint) {
  if (waypoint.point) return waypoint;
  if (!waypointCache.has(waypoint)) {
    const point = ephemerisAt(julianDate(new Date(waypoint.time))).vectors[waypoint.body];
    waypointCache.set(waypoint, { ...waypoint, point, velocity: [] });
  }
  return waypointCache.get(waypoint);
}
function interpolateState(stops, time) {
  if (stops.length < 2 || !Number.isFinite(time) || time < stops[0].time || time > stops.at(-1).time) return null;
  let low = 0, high = stops.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if (stops[mid].time < time) low = mid;
    else high = mid;
  }
  const a = resolveWaypoint(stops[low]), b = resolveWaypoint(stops[high]);
  return spacecraftVector(a, b, (time - a.time) / (b.time - a.time));
}

export function positionOnMission(route, time) {
  const track = missionTrack(route, time);
  if (track !== route.waypoints) return interpolateState(track, time);
  const point = interpolateState(track, time);
  if (!point || !route.reference) return point;
  // Preserve the JPL planet-relative displacement even when the viewer's
  // planetary ephemeris differs from DE441 by more than the orbital altitude.
  const origin = interpolateState(route.reference.waypoints, time);
  if (!origin) return point;
  const local = point.map((x,i) => x - origin[i]);
  const km = Math.hypot(...local) * au;
  if (km > 10000000) return point;
  const weight = 1 - THREE.MathUtils.smoothstep(km, 6000000, 10000000);
  const parent = positionOf(route.reference.body, MakeTime(new Date(time)));
  return point.map((x,i) => x + weight * (parent[i] - origin[i]));
}
function SpacecraftPath({ register, color, opacity, raycast, onSelect }) {
  const positions = useMemo(() => new Float32Array(spacecraftTrailPoints * 3), []);
  const colors = useMemo(() => trailVertexColors(spacecraftTrailPoints), []);
  return <line ref={register} frustumCulled={false} visible={false} raycast={raycast}
    onClick={event => { event.stopPropagation(); onSelect(); }}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[positions, 3]} usage={THREE.DynamicDrawUsage} />
      <bufferAttribute attach="attributes-color" args={[colors, 4]} />
    </bufferGeometry>
    <lineBasicMaterial color={color} transparent vertexColors opacity={opacity} depthWrite={false} />
  </line>;
}

export function Spacecraft({ routes = missions, trailFor, hovered, onHover, stateRef, relativeRef, trueScale, toSpace, icons, trails, activeMission, selectMission, labels, modelId, orbitRaycast, sourceFor, modelRadius }) {
  const nodes = useRef({});
  const modelNodes = useRef({});
  const modelsReady = useRef({});
  const paths = useRef({});
  const lastDrawn = useRef({});
  const projected = useMemo(() => new THREE.Vector3(), []);
  const trailEnd = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const frame = relativeRef.current;
    if (!frame) return;
    const occupied = [];
    const time = +stateRef.current.date.current;
    for (const route of routes) {
      const marker = nodes.current[route.name];
      if (!marker) continue;
      const label = labels.current[route.name];
      if (label) label.hidden = true;
      const line = paths.current[route.name];
      const point = frame.vectors[route.name];
      const position = frame.relative[route.name];
      const aboveHorizon = !frame.horizon || (position && projected.copy(position).sub(camera.position).dot(frame.horizon) >= 0);
      const model = modelNodes.current[route.name];
      if (model) {
        model.visible = Boolean(position) && Boolean(aboveHorizon) && modelId !== route.name;
        if (position) model.position.copy(position);
      }
      marker.visible = icons && Boolean(position) && aboveHorizon && modelId !== route.name
        && !(model?.visible && modelsReady.current[route.name]);
      if (line) line.visible = false;
      if (!point || !position) continue;
      const emphasized = activeMission === route.name || hovered === route.name;
      if (line) {
        projected.copy(position).applyMatrix4(camera.matrixWorldInverse);
        const fade = projected.z < -camera.near && aboveHorizon
          ? craftTrailOpacity(route.name, projected.length(), modelRadius(route.name), frame.measured) : 0;
        line.material.opacity = fade * frame.orbitOpacity * (emphasized ? .98 : .68);
      }
      // Keep the mesh, but clear unrelated text and markers off a globe's face.
      let overDisc = false;
      if (frame.discs && activeMission !== route.name && hovered !== route.name) {
        projected.copy(position).project(camera);
        const sx = (projected.x + 1) * size.width / 2;
        const sy = (1 - projected.y) * size.height / 2;
        overDisc = frame.discs.some(d => Math.hypot(sx - d.x, sy - d.y) < d.r + 7);
        if (overDisc) marker.visible = false;
      }
      marker.position.copy(position);
      marker.quaternion.copy(camera.quaternion);
      marker.scale.setScalar(Math.max(0.000000003,
        camera.position.distanceTo(marker.position) * (activeMission === route.name ? 0.04 : 0.007)));
      if (line && line.material.opacity > .003) {
        // Compute differences before uploading float32 vertices so nearby
        // portions of the trail stay attached to the probe at high zoom.
        line.position.copy(position);
        const geometry = line.geometry;
        const attribute = geometry.attributes.position;
        const track = missionTrack(route, time);
        if (!track?.length) continue;
        const earliest = track[0].time;
        const {local,span} = trailWindow(route,track,time);
        const refresh=local ? 5000 : 60000;
        const key = Math.floor((time-earliest) / refresh);
        let cached = lastDrawn.current[route.name];
        if (cached?.key !== key || cached.track !== track || cached.local !== local ||
            cached.geometry !== geometry || cached.trueScale !== trueScale) {
          const end = earliest + key*refresh;
          const start = Math.max(earliest, end-span);
          const points = [];
          for (let i = 0; i < spacecraftTrailPoints - 1; i++) {
            const remaining = 1 - i/(spacecraftTrailPoints-1);
            const epoch = end - (end-start)*remaining**1.35;
            const sample = local ? relativeMissionSample(route,epoch) : positionOnMission(route,epoch);
            if (!sample?.every(Number.isFinite)) {
              points.length = 0;
              break;
            }
            points.push(toSpace(sample, trueScale));
          }
          cached = { key, track, local, geometry, trueScale, points };
          lastDrawn.current[route.name] = cached;
        }
        if (cached.points.length && point.every(Number.isFinite)) {
          const head = local ? relativeMissionSample(route,time) : point;
          if (!head) continue;
          trailEnd.copy(toSpace(head, trueScale));
          if (cached.drawnTime !== time) {
            cached.drawnTime = time;
            cached.points.forEach((sample, i) => {
              attribute.setXYZ(i, sample.x - trailEnd.x, sample.y - trailEnd.y, sample.z - trailEnd.z);
            });
            attribute.setXYZ(spacecraftTrailPoints - 1, 0, 0, 0);
            attribute.needsUpdate = true;
          }
          line.visible = true;
          syncTrail(line, emphasized ? 13 : 10, frame.wakeTime);
        }
      }
      if (label && !overDisc && (marker.visible || (model?.visible && modelsReady.current[route.name]))) {
        projected.copy(marker.position).project(camera);
        const x = (projected.x + 1) * size.width / 2;
        const y = (1 - projected.y) * size.height / 2;
        const acrossGlobe = frame.discs?.some(d => d.foreground &&
          Math.hypot(THREE.MathUtils.clamp(d.x, x+6, x+6+route.name.length*7)-d.x, y-12-d.y) < d.r+10);
        label.hidden = acrossGlobe || projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 0.94
          || Math.abs(projected.y) > 0.92
          || (activeMission !== route.name && occupied.some(label => Math.abs(label.x - x) < 85 && Math.abs(label.y - y) < 16));
        if (!label.hidden) {
          occupied.push({ x, y });
          label.style.transform = `translate3d(${x}px,${y}px,0) translate(6px,calc(-100% - 5px))`;
        }
      }
    }
  });
  return routes.map(route => {
    const source = sourceFor?.(route.name);
    const radius = source ? modelRadius(route.name) : null;
    return <group key={route.name}>
    {source && modelId !== route.name && <group visible={false} scale={radius}
      ref={node => { modelNodes.current[route.name] = node; }}
      onClick={event => {
        if (modelNodes.current[route.name]?.visible) { event.stopPropagation(); selectMission(route); }
      }}>
      <SceneSourceModel entry={source} radius={radius} fit="sphere"
        onReady={ready => { modelsReady.current[route.name] = ready; }} />
    </group>}
    {trails && route.waypoints && <SpacecraftPath color={trailFor(route.name)} raycast={orbitRaycast} onSelect={() => selectMission(route)}
      opacity={activeMission === route.name || hovered === route.name ? .98 : .68} register={node => { paths.current[route.name] = node; }} />}
    <mesh ref={node => { nodes.current[route.name] = node; }} visible={false}
      onPointerOver={event => { if (event.object.visible) onHover(route.name); }}
      onPointerOut={() => onHover(null)}
      onClick={event => { if (event.object.visible) { event.stopPropagation(); selectMission(route); } }}>
      <circleGeometry args={[1, 12]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} />
      <mesh raycast={() => null}>
        <ringGeometry args={[0.70, 1, 6]} />
        <meshBasicMaterial color={activeMission === route.name ? '#ffe2a9' : '#85e4e6'} />
      </mesh>
    </mesh>
  </group>;
  });
}

export function trailDate(date) {
  return julianDate(new Date(Math.floor(+date / day) * day));
}
