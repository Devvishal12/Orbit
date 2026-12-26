import { CosmicLabels, CosmicScene, OutlookCard, outlookSteps } from './cosmic-outlook.jsx';
import { constellationAim, ConstellationBoundaries, ConstellationLabels, Constellations, missions, OrbitTrails, positionOnMission, Spacecraft, trailDate } from './scene-overlays.jsx';
import { EarthOrbiters } from './earth-orbiters.jsx';
import { earthSatellites, loadEarthSatellite } from './earth-satellites.mjs';
import { ConstellationDetails, ExploreCatalog, lightingModes, SatelliteDetails, SizeComparison, SpacecraftDetails, SurfaceSettings } from './viewer-tools.jsx';
import { useEarthImagery } from './surface-map.jsx';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { catalogMoon, catalogEpoch, catalogWindow, loadCatalogOrbit, catalogState, catalogVector, catalogOrbitPath } from './catalog-moon.mjs';
import { bodies as atlasBodies } from '../ORBIT/data.js';
import { MapTimeOptions, ObjectBrowser, tourPlanets } from './map-controls.jsx';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { au, bodies, day, distancesAt, ephemerisAt, j2000, julianDate, measureDistance, orbitSamples, orientations } from './ephemeris.mjs';

const atlasIds = new Set(atlasBodies.map(body => body.id));
const layersDefault = { Planets: true, 'Dwarf Planets': true, 'Major Moons': true, Asteroids: true, Comets: true, Constellations: true, 'Constellation boundaries': false, Spacecraft: true, Trails: true, Orbits: true, Labels: true, Icons: true, 'Earth Orbiters': true };
const rates = [1, 60, 3600, day / 1000, 7 * day / 1000, 30 * day / 1000, 365.25 * day / 1000, 3 * 365.25 * day / 1000];
const rateNames = ['Real rate', '1 min/s', '1 hr/s', '1 day/s', '1 week/s', '30 days/s', '1 year/s', '3 years/s'];
const startDate = Date.UTC(1900, 0, 1);
const endDate = Date.UTC(2100, 11, 31, 23, 59, 59);
const clampDate = time => Math.min(endDate, Math.max(startDate, time));
const overview = new THREE.Vector3(2, 22, 35);
const skyOverview = overview.clone().multiplyScalar(2.25);
const zero = new THREE.Vector3();
const inspectionTurnSeconds = 48;
function siderealAngle(id, jd) {
  const { hours, phase } = orientations[id];
  // Retrograde poles already point in the opposite direction.
  return phase + ((jd - j2000) * 24 / Math.abs(hours) % 1) * Math.PI * 2;
}
const globeDetails = { Earth: { atmosphere: '#6eb4ff' }, Venus: { atmosphere: '#edbb76' }, Mars: { atmosphere: '#d88363' }, Uranus: { atmosphere: '#75dbe8' }, Neptune: { atmosphere: '#5979ff' } };
const textureNames = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const textureIds = new Set(textureNames);
const overviewSphere = new THREE.SphereGeometry(1, 12, 8);
const detailSphere = new THREE.SphereGeometry(1, 48, 32);
const surfaceTextures = new Map();
const fallbackTextures = new Map();
let atlasRequest;

function fallbackSurface(color) {
  if (!fallbackTextures.has(color)) {
    const rgb = new THREE.Color(color).getRGB({}, THREE.SRGBColorSpace);
    const pixel = Uint8Array.from([rgb.r, rgb.g, rgb.b, 1], channel => Math.round(channel * 255));
    const texture = new THREE.DataTexture(pixel, 1, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    fallbackTextures.set(color, texture);
  }
  return fallbackTextures.get(color);
}

function requestSurfacePreviews() {
  atlasRequest ??= new THREE.ImageLoader().loadAsync('./assets/planet-textures/preview-atlas.webp').then(image => {
    const width = image.width / 3;
    const height = image.height / 3;
    return Object.fromEntries(textureNames.map((name, index) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, index % 3 * width, Math.floor(index / 3) * height, width, height, 0, 0, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return [name, texture];
    }));
  }).catch(() => {
    atlasRequest = null;
    return {};
  });
  return atlasRequest;
}

function usePlanetSurfaces(id, highDefinition) {
  const { gl } = useThree();
  const [previews, setPreviews] = useState({});
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let active = true;
    requestSurfacePreviews().then(textures => {
      if (active) setPreviews(textures);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!highDefinition || !textureIds.has(id)) return;
    let active = true;
    let cancelUpload;
    const launch = setTimeout(() => {
      let task = surfaceTextures.get(id);
      if (!task) {
        task = new THREE.TextureLoader().loadAsync('./assets/planet-textures/' + id.toLowerCase() + '.webp').then(texture => {
          texture.colorSpace = THREE.SRGBColorSpace;
          return texture;
        }).catch(() => {
          surfaceTextures.delete(id);
          return null;
        });
        surfaceTextures.set(id, task);
      }
      task.then(texture => {
        if (!active || !texture) return;
        const apply = () => {
          if (!active) return;
          gl.initTexture(texture);
          setLoaded({ id, texture });
        };
        if (typeof requestIdleCallback === 'function') {
          const request = requestIdleCallback(apply, { timeout: 900 });
          cancelUpload = () => cancelIdleCallback(request);
        } else {
          const request = setTimeout(apply, 0);
          cancelUpload = () => clearTimeout(request);
        }
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(launch);
      cancelUpload?.();
    };
  }, [id, highDefinition, gl]);
  return {
    previews,
    detail: highDefinition && loaded?.id === id ? loaded.texture : null,
  };
}

function spaceVector([x, y, z], trueScale, moon = false) {
  const distance = Math.hypot(x, y, z);
  const factor = trueScale ? 1 : moon ? 115 : 6 / (1 + distance) ** 0.64;
  return new THREE.Vector3(x * factor, z * factor, -y * factor);
}

function visualRadius(body, trueScale) {
  if (trueScale) return body.radius / au;
  if (body.id === 'Sun') return 0.29;
  return Math.max(body.smallBody ? 0.016 : 0, (body.parent ? 0.012 : 0.045) * (body.radius / (body.parent ? 1700 : 2400)) ** 0.42);
}

const bodiesById = Object.fromEntries(bodies.map(body => [body.id, body]));
const up = new THREE.Vector3(0, 1, 0);
const tilts = Object.fromEntries(Object.entries(orientations).map(([id, { pole }]) =>
  [id, new THREE.Quaternion().setFromUnitVectors(up, spaceVector(pole, true).normalize())]));
const ringSizes = { Saturn: [1.32, 2.22], Uranus: [1.61, 2.0] };

function toMoonVector(body, point, trueScale) {
  const vector = spaceVector(point, trueScale, true);
  if (!trueScale) {
    const parentRadius = visualRadius(bodiesById[body.parent], false);
    const multiplier = Math.max(1.45, ringSizes[body.parent]?.[1] ?? 0);
    const minimum = parentRadius * multiplier + visualRadius(body, false);
    vector.setLength(Math.max(vector.length(), minimum));
  }
  return vector;
}

function interpolateMoon(from, to, progress) {
  const fromDirection = from.clone().normalize();
  const toDirection = to.clone().normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(fromDirection, toDirection);
  rotation.slerp(new THREE.Quaternion(), 1 - progress);
  return fromDirection.applyQuaternion(rotation).multiplyScalar(THREE.MathUtils.lerp(from.length(), to.length(), progress));
}

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function Background({ trueScale }) {
  const stars = useRef();
  const belt = useRef();
  const { scene } = useThree();
  const points = useMemo(() => {
    const random = randomGenerator(19);
    return Float32Array.from(Array.from({ length: 4200 }, () => {
      const y = random() * 2 - 1;
      const angle = random() * Math.PI * 2;
      const plane = Math.sqrt(1 - y * y);
      return [140 * plane * Math.cos(angle), 140 * y, 140 * plane * Math.sin(angle)];
    }).flat());
  }, []);

  useEffect(() => {
    if (!belt.current) return;
    const random = randomGenerator(38);
    const matrix = new THREE.Object3D();
    for (let i = 0; i < belt.current.count; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 2.15 + random() * 1.15;
      matrix.position.copy(spaceVector([Math.cos(angle) * radius, Math.sin(angle) * radius, (random() - 0.5) * 0.35], trueScale));
      matrix.scale.setScalar((trueScale ? 0.003 : 0.009) * (0.4 + random()));
      matrix.updateMatrix();
      belt.current.setMatrixAt(i, matrix.matrix);
    }
    belt.current.instanceMatrix.needsUpdate = true;
    belt.current.computeBoundingSphere();
  }, [scene, trueScale]);

  useFrame(({ camera }) => stars.current.position.copy(camera.position).sub(stars.current.parent.position));
  return <>
    <points ref={stars} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry>
      <pointsMaterial color="#b7c8ed" size={1.25} sizeAttenuation={false} transparent opacity={0.59} depthWrite={false} />
    </points>
    <group name="asteroids">
      <instancedMesh ref={belt} args={[undefined, undefined, 1800]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#766b64" />
      </instancedMesh>
    </group>
  </>;
}

const coronaVertex = 'varying vec2 uvPoint; void main(){ uvPoint=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const coronaFragment = `
  varying vec2 uvPoint;
  void main(){
    vec2 p=uvPoint*2.-1.;
    float r=length(p);
    float a=atan(p.y,p.x);
    float rays=.82+.15*sin(19.*a)+.09*sin(31.*a);
    float fade=exp(-6.*max(r-.30,0.))*(1.-smoothstep(.58,1.,r));
    gl_FragColor=vec4(vec3(1.,.43,.09),fade*rays*.75);
  }`;

function ReferenceMeridian({ size }) {
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 49 }, (_, index) => {
      const angle = index * Math.PI / 48;
      return new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0).multiplyScalar(size * 1.005);
    }),
  ), [size]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <line name="referenceMeridian" geometry={geometry} visible={false} raycast={() => null}>
    <lineBasicMaterial color="#d9b693" transparent opacity={0.6} />
  </line>;
}

function Bodies({ register, radius, select, hover, show, lighting, trueScale, sceneBodies, earthTexture, highDefinition, detailId }) {
  const { previews, detail } = usePlanetSurfaces(detailId, highDefinition);
  const corona = useRef();
  useFrame(({ camera }) => {
    if (corona.current) corona.current.quaternion.copy(camera.quaternion);
  });
  return sceneBodies.map(body => {
    const rings = ringSizes[body.id];
    const atmosphere = globeDetails[body.id]?.atmosphere;
    const size = radius(body);
    const detailed = detailId === body.id;
    const texture = (detailed ? detail : null) ?? previews[body.id] ?? fallbackSurface(body.color);
    return <group key={body.id} ref={object => register(body.id, object)} visible={show(body)}>
      <group name="axialTiltGroup" quaternion={tilts[body.id]}>
      <group name="siderealSpin">
      <mesh geometry={detailed ? detailSphere : overviewSphere} scale={size}
        onClick={event => { event.stopPropagation(); select(body.id); }}
        onPointerOver={event => { event.stopPropagation(); hover(body.id); }}
        onPointerOut={() => hover(null)}
      >
        {body.id === 'Sun' || lighting === 'Flood'
          ? <meshBasicMaterial map={texture} />
          : <meshStandardMaterial map={texture} roughness={1} />}
      </mesh>
      {detailed && body.id === 'Earth' && earthTexture && <mesh raycast={() => null}>
        <sphereGeometry args={[size * 1.001, 48, 32]} />
        {lighting === 'Flood' ? <meshBasicMaterial map={earthTexture} transparent alphaTest={0.05} />
          : <meshStandardMaterial map={earthTexture} transparent alphaTest={0.05} roughness={1} />}
      </mesh>}
      {body.id === 'Pluto'  && <ReferenceMeridian size={size} />}
      {detailed && atmosphere && <mesh raycast={() => null}>
        <sphereGeometry args={[size * 1.025, 40, 28]} />
        <meshBasicMaterial side={THREE.BackSide} color={atmosphere} transparent opacity={0.24} depthWrite={false} />
      </mesh>}
      </group>
      {body.id === 'Sun' && <mesh ref={corona} raycast={() => null}>
        <planeGeometry args={[size * 6.5, size * 6.5]} />
        <shaderMaterial vertexShader={coronaVertex} fragmentShader={coronaFragment} depthWrite={false} transparent blending={THREE.AdditiveBlending} />
      </mesh>}
      {rings && <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[size * rings[0], size * rings[1], detailed ? 96 : 28]} />
        <meshBasicMaterial color={body.id === 'Saturn' ? '#c9ab80' : '#8db1b8'} side={THREE.DoubleSide} transparent opacity={body.id === 'Saturn' ? (trueScale ? 0.58 : 0.72) : 0.27} depthWrite={false} />
      </mesh>}
      </group>
    </group>;
  });
}

function Tracks({ orbitDate, trueScale, selected, hovered, show, register }) {
  const tracks = useMemo(() => bodies.filter(body => body.period).map(body => {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      orbitSamples(body, orbitDate).map(point => body.parent ? toMoonVector(body, point, trueScale) : spaceVector(point, trueScale)),
    );
    return { body, geometry };
  }), [orbitDate, trueScale]);

  useEffect(() => () => tracks.forEach(({ geometry }) => geometry.dispose()), [tracks]);
  return tracks.map(({ body, geometry }) => {
    const highlight = body.id === selected || body.id === hovered;
    return <lineLoop key={body.id} ref={object => register(body.id, object)}
      geometry={geometry} visible={show(body)} raycast={() => null}>
      <lineBasicMaterial color={body.color} transparent opacity={highlight ? 0.89 : body.smallBody ? 0.3 : 0.51} depthWrite={false} />
    </lineLoop>;
  });
}

const midpoint = new THREE.Vector3();
const tickDirection = new THREE.Vector3();
const connectorDirection = new THREE.Vector3();

function drawMeasurement(pair, relative, camera, size, line, ticks, badge) {
  const a = relative[pair[0]];
  const b = relative[pair[1]];
  const visible = Boolean(a && b && pair[0] !== pair[1]);
  line.visible = ticks.visible = visible;
  if (!visible) {
    if (badge) badge.hidden = true;
    return;
  }

  const length = a.distanceTo(b);
  const positions = line.geometry.attributes.position;
  positions.setXYZ(0, a.x, a.y, a.z);
  positions.setXYZ(1, b.x, b.y, b.z);
  positions.needsUpdate = true;
  const distance = line.geometry.attributes.lineDistance;
  distance.setX(1, length);
  distance.needsUpdate = true;
  midpoint.copy(a).lerp(b, 0.5);
  const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) *
    Math.max(camera.near, camera.position.distanceTo(midpoint)) / Math.max(1, size.height);
  line.material.dashSize = Math.max(length / 150, Math.min(pixel * 8, length / 4));
  line.material.gapSize = line.material.dashSize * 0.55;

  connectorDirection.copy(b).sub(a);
  tickDirection.setFromMatrixColumn(camera.matrixWorld, 2).cross(connectorDirection);
  if (tickDirection.lengthSq() < 1e-20) tickDirection.setFromMatrixColumn(camera.matrixWorld, 1);
  tickDirection.setLength(Math.min(pixel * 5, length * 0.15));
  const endpoints = ticks.geometry.attributes.position;
  [a, b].forEach((point, i) => {
    endpoints.setXYZ(i * 2, point.x - tickDirection.x, point.y - tickDirection.y, point.z - tickDirection.z);
    endpoints.setXYZ(i * 2 + 1, point.x + tickDirection.x, point.y + tickDirection.y, point.z + tickDirection.z);
  });
  endpoints.needsUpdate = true;

  if (badge) {
    midpoint.project(camera);
    badge.hidden = midpoint.z < -1 || midpoint.z > 1 || Math.abs(midpoint.x) > 0.92 || Math.abs(midpoint.y) > 0.88;
    if (!badge.hidden) {
      badge.style.transform = `translate3d(${(midpoint.x + 1) * size.width / 2}px,${(1 - midpoint.y) * size.height / 2}px,0) translate(-50%,calc(-100% - 8px))`;
    }
  }
}

function Scene({ stateRef, trueScale, selected, hovered, select, hover, layers, lighting, labels, orbitDate, pair, badge, category, zoomReadout, extra, earthTexture, highDefinition, trailEpoch, telescope, magnification, missionNote, selectMission, spacecraftLabels, constellationLabels, earthElements, activeSatellite, selectSatellite }) {
  const { camera, gl, scene } = useThree();
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const nodes = useRef({});
  const relativeRef = useRef();
  const catalogPath = useRef();
  const sceneBodies = useMemo(() => extra ? [...bodies, extra.body] : bodies, [extra?.body]);
  const extraGeometry = useMemo(() => {
    const points = extra?.path ?? [];
    return new THREE.BufferGeometry().setFromPoints(points.map(point => toMoonVector(extra.body, point, trueScale)));
  }, [extra?.path, extra?.body, trueScale]);
  useEffect(() => () => extraGeometry.dispose(), [extraGeometry]);
  const paths = useRef({});
  const light = useRef();
  const solarObjects = useRef();
  const connector = useRef();
  const ticks = useRef();
  const moonMotion = useRef({ revision: 0, elapsed: 1, last: {}, from: {} });
  const basis = useRef({ origin: new THREE.Vector3(), previousId: null, previousScale: trueScale, previousFocus: false, flight: null });
  const zoom = useRef(new Set());
  const inspection = useRef({ body: null, angle: 0 });
  const show = body => body.id === selected || body.id === 'Sun' || (layers[body.layer] &&
    (category === 'All objects' || (body.parent ? category === 'Moons' : body.layer.toLowerCase() === category.toLowerCase())));
  const lastCameraCommand = useRef(null);
  const enteredOutlook = useRef(false);
  const radius = body => visualRadius(body, trueScale);

  useEffect(() => {
    camera.position.copy(skyOverview);
    camera.far = 300;
    camera.updateProjectionMatrix();
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.zoomSpeed = 0.85;
    controls.maxDistance = 140;
    controls.update();
    const element = gl.domElement;
    element.tabIndex = 0;
    element.setAttribute('aria-label', '3D camera. Drag to rotate, scroll or press W and S to zoom.');
    const focus = () => element.focus({ preventScroll: true });
    const clear = () => zoom.current.clear();
    const keyDown = event => {
      const key = event.key.toLowerCase();
      if (['w', 's'].includes(key)) {
        zoom.current.add(key);
        if (event.shiftKey) zoom.current.add('shift');
        event.preventDefault();
      }
      if (key === 'shift') zoom.current.add(key);
      const direction = { ArrowLeft: ['rotateLeft', 0.1], ArrowRight: ['rotateLeft', -0.1],
        ArrowUp: ['rotateUp', 0.1], ArrowDown: ['rotateUp', -0.1],
        '+': ['dollyIn', 1 / 1.22], '=': ['dollyIn', 1 / 1.22], '-': ['dollyOut', 1 / 1.22] }[event.key];
      if (direction) {
        basis.current.flight = null;
        controls[direction[0]](direction[1]);
        event.preventDefault();
      }
    };
    const keyUp = event => zoom.current.delete(event.key.toLowerCase());
    const interrupt = () => { basis.current.flight = null; };
    controls.addEventListener('start', interrupt);
    element.addEventListener('pointerdown', focus);
    element.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    element.addEventListener('blur', clear);
    return () => {
      controls.removeEventListener('start', interrupt);
      controls.dispose();
      element.removeEventListener('pointerdown', focus);
      element.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      element.removeEventListener('blur', clear);
    };
  }, [camera, controls, gl]);

  const projection = useMemo(() => new THREE.Vector3(), []);
  const labelPosition = useMemo(() => new THREE.Vector3(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ size }, delta) => {
    const { date, focused, seekRevision, spinPreview } = stateRef.current;
    const jd = julianDate(date.current);
    const { offsets } = ephemerisAt(jd);
    if (extra) {
      offsets[extra.body.id] = catalogVector(catalogState(extra.result, catalogEpoch(date.current))) ?? extra.vector;
    }
    const motion = moonMotion.current;
    const frame = basis.current;
    if (motion.revision !== seekRevision) {
      motion.revision = seekRevision;
      motion.from = motion.last;
      motion.elapsed = frame.previousScale === trueScale ? 0 : 1;
    }
    if (frame.previousScale !== trueScale) motion.elapsed = 1;
    motion.elapsed = Math.min(1, motion.elapsed + delta / 0.24);
    const progress = THREE.MathUtils.smoothstep(motion.elapsed, 0, 1);
    const positions = {};
    const locals = {};
    for (const body of sceneBodies) {
      if (body.parent) {
        const next = toMoonVector(body, offsets[body.id], trueScale);
        locals[body.id] = progress < 1 && motion.from[body.id]
          ? interpolateMoon(motion.from[body.id], next, progress) : next;
      } else {
        positions[body.id] = spaceVector(offsets[body.id], trueScale);
      }
    }
    motion.last = locals;
    const selectedBody = selected === extra?.body.id ? extra?.body : bodiesById[selected];
    const selectedParent = selectedBody?.parent;
    const baseOrigin = positions[selectedParent ?? selected] ?? zero;
    const localOrigin = locals[selected] ?? zero;
    const origin = baseOrigin.clone().add(localOrigin);
    const relative = {};
    for (const body of sceneBodies) {
      relative[body.id] = (positions[body.parent ?? body.id] ?? zero).clone()
        .sub(baseOrigin).sub(localOrigin);
      if (body.parent) relative[body.id].add(locals[body.id]);
    }
    relativeRef.current = { relative, sun: relative.Sun, date: date.current };
    controls.enablePan = !telescope && stateRef.current.cameraView === 'Nearby';
    const fov = telescope ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(48) / 2) / magnification)) : 48;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const scaleChanged = frame.previousScale !== trueScale;
    const selectionChanged = frame.previousId !== selected;
    if (selectionChanged || (!focused && !scaleChanged)) {
      offset.copy(frame.origin).sub(origin);
      camera.position.add(offset);
      controls.target.add(offset);
    }
    if (scaleChanged && !selected) {
      camera.position.copy(stateRef.current.cameraView === 'Sky' ? skyOverview : overview);
      controls.target.set(0, 0, 0);
    }
    if (focused && selected && (selectionChanged || scaleChanged || !frame.previousFocus)) {
      const bodySize = radius(selectedBody);
      const direction = camera.position.clone().sub(controls.target).normalize();
      // Approach at a shallow elevation so the globe and its equator are readable.
      direction.y = 0;
      if (direction.lengthSq() < 1e-8) direction.set(0, 0, 1);
      direction.normalize();
      direction.y = 0.22;
      frame.flight = { target: controls.target.clone(), from: camera.position.clone(),
        to: direction.normalize().multiplyScalar(bodySize * 7), time: 0, arc: 0 };
      if (selected !== 'Sun') {
        const { from, to } = frame.flight;
        const path = to.clone().sub(from);
        const nearestAt = THREE.MathUtils.clamp(relative.Sun.clone().sub(from).dot(path) / Math.max(path.lengthSq(), 1e-12), 0, 1);
        const clearance = radius(bodiesById.Sun) * 3.8;
        const separation = path.multiplyScalar(nearestAt).add(from).distanceTo(relative.Sun);
        if (separation < clearance && nearestAt > 0.02 && nearestAt < 0.98) {
          frame.flight.arc = (clearance - separation) / Math.max(0.2, Math.sin(Math.PI * nearestAt));
        }
      }
    } else if (!focused) {
      frame.flight = null;
    }
    if (frame.flight) {
      const flight = frame.flight;
      flight.time = Math.min(1, flight.time + delta / 1.15);
      const t = THREE.MathUtils.smootherstep(flight.time, 0, 1);
      controls.target.lerpVectors(flight.target, zero, t);
      camera.position.lerpVectors(flight.from, flight.to, t);
      camera.position.y += Math.sin(Math.PI * t) * flight.arc;
      if (flight.time === 1) frame.flight = null;
    }
    frame.origin.copy(origin);
    frame.previousFocus = focused;
    frame.previousScale = trueScale;
    frame.previousId = selected;

    const selectedRadius = radius(selectedBody ?? bodies[0]);
    controls.minDistance = focused && selected ? selectedRadius * Math.max(1.65, (ringSizes[selected]?.[1] ?? 0) * 1.05) : 0.06;
    if (zoom.current.has('w') || zoom.current.has('s')) {
      frame.flight = null;
      const direction = Number(zoom.current.has('s')) - Number(zoom.current.has('w'));
      const speed = zoom.current.has('shift') ? 4.6 : 1.8;
      offset.copy(camera.position).sub(controls.target);
      offset.setLength(THREE.MathUtils.clamp(offset.length() * Math.exp(direction * speed * delta), controls.minDistance, controls.maxDistance));
      camera.position.copy(controls.target).add(offset);
    }
    const command = stateRef.current.cameraCommand;
    if (command !== lastCameraCommand.current) {
      lastCameraCommand.current = command;
      if (command) {
        frame.flight = null;
        if (command.type === 'center') {
          camera.position.sub(controls.target);
          controls.target.set(0, 0, 0);
        } else if (command.type === 'reset' || command.type === 'sky') {
          camera.position.copy(command.type === 'sky' ? skyOverview : overview);
          controls.target.set(0, 0, 0);
        } else if (command.type === 'constellation') {
          camera.position.copy(constellationAim(command.constellation)).multiplyScalar(-skyOverview.length());
          controls.target.set(0, 0, 0);
        } else if (command.type === 'spacecraft') {
          const target = positionOnMission(command.mission, +date.current);
          if (target) {
            controls.target.copy(spaceVector(target, trueScale)).add(relative.Sun);
            camera.position.copy(controls.target).addScaledVector(overview, 0.32);
          }
        } else if (command.type !== 'center') {
          controls[command.type](1 / 1.22);
        }
      }
    }
    controls.update();
    if (!enteredOutlook.current && camera.position.distanceTo(controls.target) >= controls.maxDistance * 0.999) {
      enteredOutlook.current = true;
      stateRef.current.enterOutlook?.('oort');
    }
    if (zoomReadout.current) {
      const reference = focused && selected ? selectedRadius * 7 : overview.length();
      const percent = Math.round(reference / camera.position.distanceTo(controls.target) * 100) + '%';
      if (zoomReadout.current.textContent !== percent) zoomReadout.current.textContent = percent;
    }
    const near = Math.max(0.00000001, Math.min(0.4, camera.position.distanceTo(controls.target) / 160));
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    solarObjects.current.position.copy(origin).negate();
    light.current.position.copy(origin).negate();
    scene.getObjectByName('asteroids').visible = layers.Asteroids && ['All objects', 'Planets', 'Asteroids'].includes(category);

    const spin = inspection.current;
    const inspectionBody = !activeSatellite && focused && orientations[selected] ? selected : null;
    if (spin.body !== inspectionBody) {
      spin.body = inspectionBody;
      spin.angle = inspectionBody ? siderealAngle(inspectionBody, jd) : 0;
    }
    if (spinPreview && inspectionBody && !frame.flight &&
        camera.position.distanceTo(relative[inspectionBody]) < selectedRadius * 18) {
      // Inspection uses its own clock so accelerated orbital playback cannot speed up the close-up.
      spin.angle = (spin.angle + Math.min(delta, 0.05) * Math.PI * 2 / inspectionTurnSeconds) % (Math.PI * 2);
    }

    drawMeasurement(pair, relative, camera, size, connector.current, ticks.current, badge.current);

    for (const body of sceneBodies) {
      const position = relative[body.id];
      const node = nodes.current[body.id];
      if (node) {
        node.position.copy(position);
        const orientation = orientations[body.id];
        if (orientation) {
          const globe = node.children[0].children[0];
          const inspecting = spin.body === body.id;
          globe.rotation.y = inspecting ? spin.angle : siderealAngle(body.id, jd);
          if (body.id === 'Earth') relativeRef.current.globe = { spin: globe.quaternion, tilt: globe.parent.quaternion };
          const meridian = globe.getObjectByName('referenceMeridian');
          if (meridian) meridian.visible = inspecting;
        }
      }
      const path = body.catalog ? catalogPath.current : paths.current[body.id];
      if (path) {
        path.position.copy(relative[body.parent] ?? offset.copy(origin).negate());
        if (body.parent) {
          const distance = camera.position.distanceTo(path.position);
          const fadeDistance = Math.max(radius(bodiesById[body.parent]) * 25, locals[body.id].length() * 4);
          const fade = 1 - THREE.MathUtils.smoothstep(distance, fadeDistance * 0.35, fadeDistance);
          path.material.opacity = fade * (selected === body.id || hovered === body.id ? 0.63 : 0.24);
        }
      }

      const label = labels.current[body.id];
      if (!label) continue;
      labelPosition.copy(position);
      const localMoon = !body.parent || body.id === selected ||
        camera.position.distanceTo(labelPosition) < (trueScale ? 0.03 : 2.4);
      const bodySize = radius(body);
      labelPosition.addScaledVector(offset.setFromMatrixColumn(camera.matrixWorld, 1), bodySize * 1.4);
      projection.copy(labelPosition).project(camera);
      const visible = (layers.Labels || layers.Icons) && !telescope && show(body) && localMoon && projection.z > -1 && projection.z < 1
        && Math.abs(projection.x) < 0.98 && Math.abs(projection.y) < 0.94;
      label.hidden = !visible;
      if (visible) {
        const x = (projection.x + 1) * size.width / 2;
        const y = (1 - projection.y) * size.height / 2;
        label.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
      }
    }
  }, -2);

  return <>
    <color attach="background" args={['#050711']} />
    <ambientLight intensity={lighting === 'Shadow' ? 0 : 0.11} />
    <pointLight ref={light} intensity={3.5} decay={0} />
    <group ref={solarObjects}><Background trueScale={trueScale} /></group>
    {layers.Constellations && <Constellations labels={constellationLabels} />}
    {layers['Constellation boundaries'] && <ConstellationBoundaries />}
    {layers.Trails && <OrbitTrails trueScale={trueScale} trailEpoch={trailEpoch}
      toSpace={spaceVector} toMoon={toMoonVector} relativeRef={relativeRef} visible={show} />}
    {layers.Spacecraft && <Spacecraft stateRef={stateRef} relativeRef={relativeRef}
      trueScale={trueScale} toSpace={spaceVector} icons={layers.Icons} trails={layers.Trails} activeMission={missionNote?.name}
      selectMission={selectMission} labels={spacecraftLabels} />}
    {layers['Earth Orbiters'] && <EarthOrbiters relativeRef={relativeRef} elements={earthElements}
      trueScale={trueScale} earthRadius={radius(bodiesById.Earth)} orbits={layers.Orbits} active={activeSatellite}
      onSelect={selectSatellite} />}
    <line ref={connector} visible={false} frustumCulled={false} raycast={() => null} renderOrder={4}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[new Float32Array(6), 3]} />
        <bufferAttribute attach="attributes-lineDistance" args={[new Float32Array(2), 1]} />
      </bufferGeometry>
      <lineDashedMaterial color="#a4eaff" transparent opacity={0.85} depthTest={false} depthWrite={false} />
    </line>
    <lineSegments ref={ticks} visible={false} frustumCulled={false} raycast={() => null} renderOrder={4}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(12), 3]} /></bufferGeometry>
      <lineBasicMaterial color="#d9f5ff" transparent opacity={0.75} depthTest={false} depthWrite={false} />
    </lineSegments>
    <Tracks orbitDate={orbitDate} trueScale={trueScale} selected={selected} hovered={hovered}
      show={body => layers.Orbits && show(body)} register={(id, node) => { paths.current[id] = node; }} />
    {extra && <lineLoop ref={catalogPath} geometry={extraGeometry}
      visible={layers.Orbits && show(extra.body) && extra.path.length > 0} raycast={() => null}>
      <lineBasicMaterial color="#b4aabf" transparent opacity={0.24} depthWrite={false} />
    </lineLoop>}
    <Suspense fallback={null}>
      <Bodies sceneBodies={sceneBodies} register={(id, node) => { nodes.current[id] = node; }} radius={radius}
        select={select} hover={hover} show={show} lighting={lighting} trueScale={trueScale} earthTexture={earthTexture} highDefinition={highDefinition} detailId={selected} />
    </Suspense>
  </>;
}

class ViewerBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <p className="fly-message" role="alert">The 3D viewer could not start. Reload the page or browse the <a href="#catalog">Solar System atlas</a>.</p>
      : this.props.children;
  }
}

const utc = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC',
});
const formatAu = value => value.toLocaleString('en', { maximumSignificantDigits: 5 });
const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
function lightTime(seconds) {
  if (seconds >= 3600) return (seconds / 3600).toFixed(2) + ' hr';
  const rounded = Math.round(seconds);
  return Math.floor(rounded / 60) + ' min ' + rounded % 60 + ' sec';
}

const parameters = new URLSearchParams(location.search);
const deepMode = parameters.get('mode') ?? (location.hash === '#map-timeline' ? 'timeline' : '');
const initialMode = ['timeline', 'date', 'demo'].includes(deepMode) ? deepMode : '';
const defaultRange = date => ({ start: +date, end: clampDate(+date + day * 365) });

function Viewer() {
  const [outlookScale, setOutlookScale] = useState('system');
  const cosmicLabels = useRef({});
  const cosmicCommand = useRef(null);
  const localView = outlookScale === 'system';
  const [simDate, setSimDate] = useState(() => new Date());
  const [playing, setPlaying] = useState(!initialMode || initialMode === 'demo');
  const [rate, setRate] = useState(initialMode === 'demo' ? 4 : 0);
  const [live, setLive] = useState(!initialMode);
  const [mode, setMode] = useState(initialMode);
  const [timeOptions, setTimeOptions] = useState(Boolean(initialMode));
  const [timeline, setTimeline] = useState(() => initialMode === 'timeline' ? defaultRange(simDate) : null);
  const [speed, setSpeed] = useState(1);
  const [category, setCategory] = useState('All objects');
  const [requestedMoon, setRequestedMoon] = useState(null);
  const [extra, setExtra] = useState(null);
  const [moonStatus, setMoonStatus] = useState('');
  const pendingFocus = useRef(null);
  const [tour, setTour] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const zoomReadout = useRef();
  const [selectedBodyId, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(false);
  const [spinPreview, setSpinPreview] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [trueScale, setTrueScale] = useState(false);
  const [lighting, setLighting] = useState('Natural');
  const [interfaceVisible, setInterfaceVisible] = useState(true);
  const [instrument, setInstrument] = useState(null);
  const [compare, setCompare] = useState(false);
  const [telescope, setTelescope] = useState(false);
  const [magnification, setMagnification] = useState(3);
  const [cameraView, setCameraView] = useState('Sky');
  const [mapVisible, setMapVisible] = useState(true);
  const mapCanvas = useRef();
  const timeBar = useRef();
  useEffect(() => {
    const bar = timeBar.current;
    if (!bar) return;
    const hud = bar.closest('.fly-hud-root');
    const watch = new ResizeObserver(() => {
      if (bar.offsetHeight) hud?.style.setProperty('--hud-time-height', bar.offsetHeight + 'px');
    });
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);
  const [surface, setSurface] = useState('default');
  const [surfaceStatus, setSurfaceStatus] = useState('');
  const [highDefinition, setHighDefinition] = useState(true);
  const [missionNote, setMissionNote] = useState(null);
  const [skyNote, setSkyNote] = useState(null);
  const spacecraftLabels = useRef({});
  const [activeSatellite, setActiveSatellite] = useState(null);
  const [earthElements, setEarthElements] = useState({});
  const [orbitLoading, setOrbitLoading] = useState(false);
  const constellationLabels = useRef({});
  const earthTexture = useEarthImagery(surface, highDefinition, setSurfaceStatus);
  useEffect(() => {
    let inView = true;
    const update = () => setMapVisible(inView && !document.hidden);
    const watch = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    if (mapCanvas.current) watch.observe(mapCanvas.current);
    document.addEventListener('visibilitychange', update);
    return () => { watch.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);
  const [layers, setLayers] = useState(layersDefault);
  const wantsEarthOrbits = mapVisible && selectedBodyId === 'Earth' && layers['Earth Orbiters'];
  useEffect(() => {
    if (!wantsEarthOrbits) return;
    const controller = new AbortController();
    let active = true;
    async function refresh() {
      setOrbitLoading(true);
      // A small pool prevents a close-up from starting nine upstream requests at once.
      const queue = [...earthSatellites];
      await Promise.all(Array.from({ length: 3 }, async () => {
        while (queue.length && active) {
          const { id } = queue.shift();
          try {
            const data = await loadEarthSatellite(id, controller.signal);
            if (data && active) {
              setEarthElements(previous => ({ ...previous, [id]: data }));
            }
          } catch {
            // Feed failures leave the available satellites intact.
          }
        }
      }));
      if (active) setOrbitLoading(false);
    }
    void refresh();
    const timer = setInterval(refresh, 30 * 60000);
    return () => { active = false; clearInterval(timer); controller.abort(); };
  }, [wantsEarthOrbits]);
  const [measuring, setMeasuring] = useState(false);
  const [pair, setPair] = useState(['', '']);
  const [unit, setUnit] = useState('AU');
  const badge = useRef();
  const date = useRef(simDate);
  const stateRef = useRef({ date, focused, seekRevision: 0 });
  stateRef.current.focused = focused;
  stateRef.current.enterOutlook = switchOutlook;
  stateRef.current.cameraView = cameraView;
  stateRef.current.spinPreview = spinPreview;
  const labels = useRef({});
  const sceneBodies = extra ? [...bodies, extra.body] : bodies;
  const selected = sceneBodies.find(body => body.id === selectedBodyId);
  useEffect(() => {
    function escape(event) {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (!interfaceVisible) setInterfaceVisible(true);
      else if (instrument) setInstrument(null);
      else if (telescope) setTelescope(false);
      else if (!localView) switchOutlook('system');
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [interfaceVisible, instrument, telescope, localView]);
  const moonRange = mode === 'timeline' ? timeline : null;
  const moonInterval = requestedMoon && !moonRange ? catalogWindow(simDate) : null;
  useEffect(() => {
    if (!requestedMoon) return;
    const controller = new AbortController();
    let active = true;
    if (pendingFocus.current === requestedMoon.id) setMoonStatus('Loading ' + requestedMoon.id + ' position…');
    loadCatalogOrbit(requestedMoon, moonInterval, moonRange, controller.signal).then(result => {
      if (!active) return;
      const state = catalogState(result, catalogEpoch(date.current));
      if (!state) {
        setMoonStatus(requestedMoon.id + ' position unavailable at this time.');
        return;
      }
      setSelected(previous => previous === extra?.body.id && previous !== requestedMoon.id ? null : previous);
      setExtra({ body: requestedMoon, result, vector: catalogVector(state), path: catalogOrbitPath(state, requestedMoon.parent) });
      setMoonStatus('Position from JPL Horizons');
      if (pendingFocus.current === requestedMoon.id) {
        pendingFocus.current = null;
        setSelected(requestedMoon.id);
        setFocused(true);
        setCameraView('Nearby');
      }
    }).catch(() => {
      if (active) setMoonStatus(requestedMoon.id + ' position unavailable. Select it again to retry.');
    });
    return () => { active = false; controller.abort(); };
  }, [requestedMoon, moonInterval, moonRange]);
  const catalogCurrent = !extra || Boolean(catalogState(extra.result, catalogEpoch(simDate)));
  const orbitYear = Math.floor(simDate.getUTCFullYear() / 5) * 5;
  const orbitDate = useMemo(() => new Date(Date.UTC(orbitYear, 0, 1)), [orbitYear]);
  const measureActive = measuring && pair.every(Boolean) && pair[0] !== pair[1];
  const vector = useMemo(() => {
    if (!selected && !measureActive) return null;
    const positions = distancesAt(simDate);
    if (extra) {
      const local = catalogVector(catalogState(extra.result, catalogEpoch(simDate))) ?? extra.vector;
      positions[extra.body.id] = local.map((value, index) => value + positions[extra.body.parent][index]);
    }
    return positions;
  }, [simDate, selected, measureActive, extra]);
  const waitingForMeasurement = measureActive && !catalogCurrent && pair.includes(extra?.body.id);
  const measurement = measureActive && !waitingForMeasurement ? measureDistance(vector, ...pair) : null;
  const distanceText = measurement && (unit === 'AU' ? formatAu(measurement.distanceAU) + ' AU' : whole.format(measurement.distanceKm) + ' km');
  const travelText = measurement && lightTime(measurement.lightTimeSeconds);

  useEffect(() => {
    if (!playing) return;
    const range = mode === 'timeline' ? timeline : null;
    const signedRate = range ? (range.end - range.start) / 20000 * speed
      : (Math.sign(rate) || 1) * rates[Math.abs(rate)] * (mode === 'demo' ? speed : 1);
    const start = performance.now();
    const initial = +date.current;
    let lastReadout = start;
    let animation;
    function tick(now) {
      const next = live ? Date.now() : initial + (now - start) * signedRate;
      const bounded = range ? Math.min(range.end, Math.max(range.start, next)) : clampDate(next);
      date.current = new Date(bounded);
      if (now - lastReadout >= 100 || next !== bounded) {
        setSimDate(date.current);
        lastReadout = now;
      }
      if (next !== bounded) {
        setPlaying(false);
        return;
      }
      animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, rate, live, timeline, mode, speed]);

  useEffect(() => {
    if (!tour || !selectedBodyId) return;
    const timer = setTimeout(() => stepTour(1), 7500);
    return () => clearTimeout(timer);
  }, [tour, selectedBodyId]);

  useEffect(() => {
    if (initialMode === 'date') document.querySelector('#map-date')?.focus({ preventScroll: true });
    if (initialMode === 'timeline' || location.hash === '#orbit-map') {
      document.querySelector('#system')?.scrollIntoView();
    }
    function followHash() {
      if (location.hash !== '#map-timeline') return;
      setTimeOptions(true);
      configureRange(defaultRange(date.current));
      document.querySelector('#system')?.scrollIntoView();
    }
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, []);

  useEffect(() => {
    const clearFullscreen = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    const escape = event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) clearFullscreen();
    };
    document.body.classList.toggle('immersive', fullscreen);
    document.addEventListener('fullscreenchange', clearFullscreen);
    document.addEventListener('keydown', escape);
    return () => {
      document.body.classList.remove('immersive');
      document.removeEventListener('fullscreenchange', clearFullscreen);
      document.removeEventListener('keydown', escape);
    };
  }, [fullscreen]);

  async function toggleFullscreen() {
    setFullscreen(!fullscreen);
    try {
      if (fullscreen && document.fullscreenElement) await document.exitFullscreen();
      else if (!fullscreen) await document.documentElement.requestFullscreen?.();
    } catch {
      // The full-window layout also works when browser fullscreen is unavailable.
    }
  }

  function stepTour(direction) {
    const index = tourPlanets.findIndex(body => body.id === selectedBodyId);
    const next = index < 0 ? (direction < 0 ? tourPlanets.length - 1 : 0)
      : (index + direction + tourPlanets.length) % tourPlanets.length;
    choose(tourPlanets[next].id, true);
  }

  function seek(time) {
    if (!Number.isFinite(time)) return;
    stateRef.current.seekRevision++;
    date.current = new Date(clampDate(time));
    setSimDate(date.current);
    setLive(false);
    setPlaying(false);
  }

  function showDate(time) {
    seek(time);
    setMode('date');
  }

  function configureRange(range) {
    setTimeline(range);
    seek(range.start);
    setMode('timeline');
  }

  function scrub(fraction) {
    seek(timeline.start + (timeline.end - timeline.start) * fraction);
    setMode('timeline');
  }

  function demo() {
    if (mode === 'demo') {
      setMode('date');
      setPlaying(false);
    } else {
      setMode('demo');
      setLive(false);
      setRate(4);
      setPlaying(true);
    }
  }

  function changeCategory(value) {
    setCategory(value);
    choose('');
  }

  function switchOutlook(target) {
    cosmicCommand.current = null;
    stateRef.current.cameraCommand = null;
    setOutlookScale(target);
    setInstrument(null);
    setTelescope(false);
    choose('');
    setCameraView('Sky');
  }

  function cameraCommand(type) {
    if (!localView && (type === 'dollyIn' || type === 'dollyOut')) {
      cosmicCommand.current = { direction: type === 'dollyIn' ? 'in' : 'out' };
      return;
    }
    if (type === 'reset' || type === 'sky') {
      choose('');
      if (type === 'sky') setCameraView('Sky');
      setTelescope(false);
    }
    stateRef.current.cameraCommand = { type };
  }

  function choose(id, tourStep = false) {
    pendingFocus.current = null;
    setMissionNote(null);
    setSkyNote(null);
    setActiveSatellite(null);
    if (!tourStep) setTour(false);
    setSelected(id || null);
    setFocused(Boolean(id));
    setCameraView(id ? 'Nearby' : 'System');
  }

  function locateMoon(row) {
    setTour(false);
    if (mode === 'demo' || (mode !== 'timeline' && rate !== 0)) seek(+date.current);
    const target = catalogMoon(row);
    pendingFocus.current = target.id;
    if (extra && extra.body.id !== target.id) {
      setPair(previous => previous.map(id => id === extra.body.id ? '' : id));
    }
    setRequestedMoon(target);
  }

  function toggleInstrument(name) {
    setInstrument(previous => previous === name ? null : name);
  }

  function switchCamera(view) {
    if (view === 'System' || view === 'Sky') {
      cameraCommand(view === 'Sky' ? 'sky' : 'reset');
      return;
    }
    if (!selectedBodyId) choose('Earth');
    setFocused(true);
    setCameraView(view);
    if (view === 'Follow' && selectedBodyId) {
      stateRef.current.cameraCommand = { type: 'center' };
    }
  }

  function toggleLayer(name, enabled) {
    setLayers(previous => ({ ...previous, [name]: enabled }));
    if (!enabled && selected?.layer === name && selected.id !== 'Sun') choose('');
  }

  function showMission(mission) {
    const stops = mission.waypoints;
    const first = stops[0].time, last = stops[stops.length - 1].time;
    const current = +date.current;
    if (current < first || current > last) showDate((first + last) / 2);
    setLayers(previous => ({ ...previous, Spacecraft: true, Icons: true }));
    setCategory('All objects');
    cameraCommand('reset');
    stateRef.current.cameraCommand = { type: 'spacecraft', mission };
    setMissionNote(mission);
    setInstrument('Info');
  }

  function showSatellite(satellite) {
    if (selectedBodyId !== 'Earth') choose('Earth');
    setMissionNote(null);
    setSkyNote(null);
    setActiveSatellite(satellite);
    setLayers(previous => ({ ...previous, 'Earth Orbiters': true }));
    setInstrument('Info');
  }

  function showConstellation(constellation) {
    cameraCommand('sky');
    stateRef.current.cameraCommand = { type: 'constellation', constellation };
    setLayers(previous => ({ ...previous, Constellations: true, Labels: true }));
    setSkyNote(constellation);
    setInstrument('Info');
  }

  function pick(id) {
    if (!measuring) {
      choose(id);
      return;
    }
    setPair(([a, b]) => {
      if (!a) return [id, b === id ? '' : b];
      if (a === id || b === id) return [a, b];
      return [a, id];
    });
  }

  function setEndpoint(index, value) {
    setPair(previous => {
      const next = [...previous];
      next[index] = value;
      if (value && next[1 - index] === value) next[1 - index] = '';
      return next;
    });
  }

  function setRateControl(value) {
    setMode('');
    setLive(false);
    setRate(value);
  }

  function goLive() {
    setMode('');
    stateRef.current.seekRevision++;
    date.current = new Date();
    setSimDate(date.current);
    setRate(0);
    setLive(true);
    setPlaying(true);
  }

  function step(direction) {
    const next = +date.current + direction * day;
    seek(mode === 'timeline' && timeline ? Math.min(timeline.end, Math.max(timeline.start, next)) : next);
  }

  return <div className="fly-hud-root" data-ui-hidden={!interfaceVisible} data-outlook={outlookScale}>
    <div id="orbit-map" className="fly-canvas" ref={mapCanvas}>
    <ViewerBoundary>
      <Canvas frameloop={mapVisible && instrument !== 'Explore' ? "always" : "never"} dpr={highDefinition ? [1, 1.4] : 1} gl={{ antialias: true, logarithmicDepthBuffer: true }}
        camera={{ fov: 48, near: 0.05, far: localView ? 300 : 700, position: skyOverview.toArray() }}
        fallback={<p className="fly-message">WebGL is unavailable. Browse the <a href="#catalog">Solar System atlas</a>.</p>}>
        {localView ? <Scene stateRef={stateRef} trueScale={trueScale} selected={selectedBodyId} hovered={hovered}
          select={pick} hover={setHovered} layers={layers} lighting={lighting} labels={labels} orbitDate={orbitDate}
          pair={measurement ? pair : []} badge={badge} category={category} zoomReadout={zoomReadout} extra={extra} telescope={telescope} magnification={magnification}
          earthTexture={earthTexture} highDefinition={highDefinition} trailEpoch={trailDate(simDate)}
          missionNote={missionNote} selectMission={showMission} spacecraftLabels={spacecraftLabels} constellationLabels={constellationLabels}
          earthElements={earthElements} activeSatellite={activeSatellite} selectSatellite={showSatellite} />
          : <CosmicScene key={outlookScale} scale={outlookScale} command={cosmicCommand}
            onScale={switchOutlook} labels={cosmicLabels} />}
      </Canvas>
    </ViewerBoundary>
    </div>
    <nav className="fly-scale-nav" aria-label="Distance scales">
      {outlookSteps.map(step => <button key={step.id} type="button" aria-current={step.id === outlookScale ? 'true' : undefined}
        onClick={() => switchOutlook(step.id)}>{step.name}</button>)}
    </nav>
    {!localView && <><CosmicLabels scale={outlookScale} labels={cosmicLabels} />
      <OutlookCard scale={outlookScale} onScale={switchOutlook} /></>}
    {layers.Constellations && layers.Labels && !telescope && <ConstellationLabels labels={constellationLabels} />}
    <div className="fly-labels" aria-hidden="true">
      {sceneBodies.map(body => <button key={body.id} type="button" tabIndex={-1} className="fly-label"
        ref={node => { labels.current[body.id] = node; }} hidden
        data-selected={body.id === selectedBodyId} aria-label={body.id} onClick={() => pick(body.id)}
        onPointerEnter={() => setHovered(body.id)} onPointerLeave={() => setHovered(null)}>{body.id}</button>)}
    </div>
    {layers.Spacecraft && layers.Labels && layers.Icons && !telescope &&
      <div className="fly-labels fly-spacecraft-labels">{missions.map(mission => <button key={mission.name}
        type="button" className="fly-label" hidden onClick={() => showMission(mission)}
        ref={node => { spacecraftLabels.current[mission.name] = node; }}>{mission.name}</button>)}</div>}
    {measurement && <div className="fly-measure-badge" ref={badge} hidden aria-hidden="true">
      <strong>{distanceText}</strong><span> · {travelText} light time</span>
    </div>}
    {!interfaceVisible && <button type="button" className="fly-restore" onClick={() => setInterfaceVisible(true)}>Show interface</button>}
    {telescope && <div className="fly-reticle" aria-hidden="true" />}
    <nav className="fly-rail" aria-label="Map tools">
      <button type="button" data-local-only title="Explore" aria-label="Explore" aria-expanded={instrument === 'Explore'} onClick={() => toggleInstrument('Explore')}>⌕</button>
      <button type="button" data-local-only title="Info" aria-label="Info" aria-expanded={instrument === 'Info'} onClick={() => toggleInstrument('Info')}>ⓘ</button>
      <button type="button" data-local-only title="Layers" aria-label="Layers" aria-expanded={instrument === 'Layers'} onClick={() => toggleInstrument('Layers')}>▱</button>
      <button type="button" title="Zoom in" aria-label="Quick zoom in" onClick={() => cameraCommand('dollyIn')}>+</button>
      <button type="button" title="Zoom out" aria-label="Quick zoom out" onClick={() => cameraCommand('dollyOut')}>−</button>
      <button type="button" data-local-only title="Lighting" aria-label="Lighting options" aria-expanded={instrument === 'Lighting'} onClick={() => toggleInstrument('Lighting')}>◐</button>
      <button type="button" title={fullscreen ? 'Exit full screen' : 'Full screen'}
        aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} aria-pressed={fullscreen} onClick={toggleFullscreen}>⤢</button>
      <button type="button" data-local-only title="Toolbox and view options" aria-label="Toolbox and view options"
        aria-expanded={['Toolbox', 'View Options'].includes(instrument)} onClick={() => toggleInstrument('Toolbox')}>☷</button>
    </nav>
    {instrument === 'Explore' && <ExploreCatalog choose={id => { choose(id); setInstrument(null); }}
      showMission={showMission} showSatellite={showSatellite} showConstellation={showConstellation} close={() => setInstrument(null)} />}
    {instrument && instrument !== 'Explore' && <aside className="fly-instruments fly-controls" aria-label={instrument}>
      <header>
        <h2>{instrument}</h2><button type="button" aria-label="Close tool panel" onClick={() => setInstrument(null)}>×</button>
      </header>
      {['Info', 'Toolbox', 'View Options'].includes(instrument) && <div className="fly-instrument-tabs" role="group" aria-label="Inspection panels">
        {['Info', 'Toolbox', 'View Options'].map(name => <button type="button" key={name} aria-pressed={name === instrument}
          onClick={() => setInstrument(name)}>{name}</button>)}
      </div>}
      {instrument === 'Layers' && <>
        <label><input type="checkbox" checked={interfaceVisible} onChange={event => setInterfaceVisible(event.target.checked)} /> User Interface</label>
        {Object.entries(layers).map(([name, enabled]) => <label key={name}>
          <input type="checkbox" checked={enabled} onChange={event => toggleLayer(name, event.target.checked)} /> {name}
        </label>)}
        {(layers.Spacecraft || layers['Earth Orbiters']) && <p>Earth satellites use recent orbital elements. Selected spacecraft use JPL Horizons trajectories. Historical transfers are marked as illustrations.</p>}
      </>}
      {instrument === 'Lighting' && <fieldset>
        <legend>Illumination</legend>
        {lightingModes.map(([mode, name, description]) => <label key={mode} title={description}>
          <input type="radio" name="map-lighting" checked={lighting === mode} onChange={() => setLighting(mode)} /> {name}
        </label>)}
      </fieldset>}
      {instrument === 'Toolbox' && <>
        <div className="fly-tool-actions">
          <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare Size</button>
          <button type="button" aria-pressed={measuring} onClick={() => { setMeasuring(!measuring); setInstrument(null); }}>Distance Tool</button>
          <button type="button" aria-pressed={telescope} onClick={() => setTelescope(!telescope)}>Telescope Mode</button>
        </div>
        {compare && <SizeComparison selected={selectedBodyId} />}
        {telescope && <label>Magnification <input type="range" min="2" max="12" step="1" value={magnification}
          onChange={event => setMagnification(Number(event.target.value))} /> <output>{magnification}×</output></label>}
      </>}
      {instrument === 'View Options' && <>
        <fieldset><legend>Camera View</legend><div className="fly-tool-actions">
          {['Sky', 'Nearby', 'System', 'Follow'].map(view => <button type="button" key={view} aria-pressed={cameraView === view}
            onClick={() => switchCamera(view)}>{view}</button>)}
        </div></fieldset>
        <SurfaceSettings surface={surface} setSurface={value => { setSurface(value); if (value === 'daily') choose('Earth'); }}
          surfaceStatus={surfaceStatus} highDefinition={highDefinition} setHighDefinition={setHighDefinition} />
        <fieldset><legend>Local layers</legend>
          {['Earth Orbiters', 'Major Moons'].map(name => <label key={name}>
            <input type="checkbox" checked={layers[name]} onChange={event => toggleLayer(name, event.target.checked)} /> {name}
          </label>)}
          {layers['Earth Orbiters'] && <p>Tracked orbits appear near Earth when recent elements are available. <a href="satellites.html">Live satellite tracking ↗</a></p>}
        </fieldset>
      </>}
      {instrument === 'Info' && (activeSatellite
        ? <SatelliteDetails satellite={activeSatellite} elements={earthElements[activeSatellite.id]} date={simDate} loading={orbitLoading} />
        : skyNote ? <ConstellationDetails constellation={skyNote} />
        : missionNote ? <SpacecraftDetails mission={missionNote} date={simDate}
          earth={distancesAt(simDate).Earth} />
          : selected ? <p>{selected.id} is focused. Its distances and profile appear in the body panel.</p>
            : <p>Select a world to see its distances and profile. Drag to orbit the camera and scroll to zoom.</p>)}

    </aside>}
    <div className="fly-tools" onToggle={event => {
      if (event.target.tagName === 'DETAILS' && event.target.open && event.target.parentElement === event.currentTarget) {
        for (const panel of event.currentTarget.querySelectorAll(':scope > details[open]')) {
          if (panel !== event.target) panel.open = false;
        }
      }
    }}>
      <section className="fly-controls fly-location" aria-label="Solar System navigation">
        <h2>Solar System</h2>
        <div className="fly-location-controls">
        <label htmlFor="fly-target">Locate</label>
        <select id="fly-target" value={selectedBodyId ?? ''} onChange={event => choose(event.target.value)}>
          <option value="">Solar System</option>
          {sceneBodies.filter(body => body.id === 'Sun' || layers[body.layer]).map(body => <option key={body.id}>{body.id}</option>)}
        </select>
        <button type="button" aria-pressed={trueScale} onClick={() => setTrueScale(!trueScale)}>True Scale</button>
        </div>
      </section>
      <button className="fly-controls fly-distance-toggle" type="button" aria-pressed={measuring}
        onClick={() => setMeasuring(!measuring)}>Measure Distance</button>
      {measuring && <section className="fly-controls fly-measure" aria-label="Distance measurement">
        <div className="fly-measure-fields">
          {pair.map((id, index) => <label key={index}>{index === 0 ? 'From' : 'To'}
            <select aria-label={index === 0 ? 'From body' : 'To body'} value={id} onChange={event => setEndpoint(index, event.target.value)}>
              <option value="">Pick a body</option>
              {sceneBodies.map(body => <option key={body.id}>{body.id}</option>)}
            </select>
          </label>)}
        </div>
        <div className="fly-measure-actions">
          <button type="button" onClick={() => setPair(([a, b]) => [b, a])} disabled={!measurement}>Swap</button>
          <button type="button" onClick={() => setPair(['', ''])} disabled={!pair.some(Boolean)}>Clear</button>
          <label>Units <select value={unit} onChange={event => setUnit(event.target.value)}>
            <option>AU</option><option>km</option>
          </select></label>
        </div>
        {measurement ? <dl>
          <dt>Distance</dt><dd>{distanceText}</dd>
          <dt>{unit === 'AU' ? 'Kilometers' : 'Astronomical units'}</dt>
          <dd>{unit === 'AU' ? whole.format(measurement.distanceKm) + ' km' : formatAu(measurement.distanceAU) + ' AU'}</dd>
          <dt>Miles</dt><dd>{whole.format(measurement.distanceMiles)} mi</dd>
          <dt>One-way light time</dt><dd>{travelText}</dd>
        </dl> : <p>{waitingForMeasurement ? 'Waiting for the moon position at this time.' : 'Pick two bodies on the map or here.'}</p>}
        {pair.some(id => bodiesById[id]?.parent === 'Saturn') && <p>Saturn moon positions use approximate orbits.</p>}
      </section>}
      <MapTimeOptions key={timeOptions ? 'open' : 'closed'} initialOpen={timeOptions}
        mode={mode} date={simDate} timeline={timeline} showDate={showDate} setRange={configureRange} scrub={scrub} demo={demo} />
      <ObjectBrowser category={category} setCategory={changeCategory} choose={pick}
        locateMoon={locateMoon} />
      {moonStatus && <p className="fly-controls fly-moon-status" role="status">{moonStatus}</p>}
      <details className="fly-controls fly-map-panel">
        <summary>Camera &amp; tour</summary>
        <div className="fly-map-actions">
          <button type="button" onClick={() => cameraCommand('dollyOut')} aria-label="Zoom out">−</button>
          <output ref={zoomReadout} aria-label="Zoom level">100%</output>
          <button type="button" onClick={() => cameraCommand('dollyIn')} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => cameraCommand('reset')}>Reset view</button>
        </div>
        <label>Animation speed <input type="range" min="0.25" max="4" step="0.25" value={speed}
          onChange={event => setSpeed(Number(event.target.value))} /> <output>{speed}×</output></label>
        <div className="fly-map-actions">
          <button type="button" onClick={() => stepTour(-1)} aria-label="Previous planet">←</button>
          <button type="button" onClick={() => {
            if (tour) setTour(false);
            else { stepTour(1); setTour(true); }
          }}>{tour ? 'Pause tour' : 'Guided tour'}</button>
          <button type="button" onClick={() => stepTour(1)} aria-label="Next planet">→</button>
        </div>
        <p>Drag or use arrow keys to rotate. Scroll, pinch, press +/−, or use W/S to zoom.</p>
      </details>
    </div>
    {selected && <aside className="fly-details fly-controls" aria-label={selected.id + ' details'}
      style={{ '--body-accent': selected.color }}>
      <div className="fly-body-heading">
        <h3><span aria-hidden="true" />{selected.id}</h3>
        <button type="button" onClick={() => choose('')} aria-label="Close body details">×</button>
      </div>
      {selected.id === 'Earth' && layers['Earth Orbiters'] && <label>Earth satellite <select
        value={activeSatellite?.id ?? ''} onChange={event => {
          const satellite = earthSatellites.find(item => item.id === Number(event.target.value));
          if (satellite) showSatellite(satellite);
          else setActiveSatellite(null);
        }}>
        <option value="">Choose a satellite</option>
        {earthSatellites.map(satellite => <option key={satellite.id} value={satellite.id}>{satellite.name}</option>)}
      </select></label>}
      {selected.catalog && !catalogCurrent && <p>Showing the last available position.</p>}
      <dl>
        <dt>Distance from Sun</dt><dd>{formatAu(Math.hypot(...vector[selected.id]))} AU</dd>
        <dt>Distance from Earth</dt><dd>{formatAu(Math.hypot(...vector[selected.id].map((value, axis) => value - vector.Earth[axis])))} AU</dd>
        {selected.parent && <>
          <dt>Distance from {selected.parent}</dt>
          <dd>{whole.format(measureDistance(vector, selected.id, selected.parent).distanceKm)} km</dd>
        </>}
        <dt>Orbital period</dt><dd>{selected.period ? selected.period.toLocaleString('en') + ' days' : '—'}</dd>
        <dt>Mean radius</dt><dd>{selected.radius.toLocaleString('en')} km</dd>
      </dl>
      <div className="fly-body-actions">
      {selected.catalog && selected.parent !== 'Pluto' && <><button type="button" data-moon-planet={selected.request.parent}
        data-moon-index={selected.request.moonIndex}>Full profile ↗</button>{' '}</>}
      {(!selected.catalog || selected.parent === 'Pluto') && atlasIds.has(selected.id.toLowerCase()) && <><button type="button" data-object={selected.id.toLowerCase()}>Full profile ↗</button>{' '}</>}
      <button type="button" onClick={() => { setFocused(!focused); setCameraView(focused ? 'Free' : 'Nearby'); }}>{focused ? 'Free Camera' : 'Focus'}</button>
      {focused && orientations[selected.id] && !activeSatellite && <>{' '}
        <button type="button" onClick={() => setSpinPreview(!spinPreview)}>
          {spinPreview ? 'Pause planet spin' : 'Play planet spin'}
        </button>
      </>}
      {' '}<button type="button" onClick={() => { setEndpoint(0, selected.id); setMeasuring(true); }}>Measure from here</button>
      </div>
    </aside>}
    <div className="fly-time fly-controls fly:rounded-xl" role="group" aria-label="Simulation time" ref={timeBar}>
      <div className="fly-time-header">
        <time dateTime={simDate.toISOString()}>{utc.format(simDate)} UTC</time>
        <button className="fly-live" type="button" aria-pressed={live} onClick={goLive}>LIVE</button>
      </div>
      <div className="fly-time-buttons">
        <button type="button" onClick={() => step(-1)} aria-label="Step backward one day">−1 day</button>
        <button className="fly-play" type="button" onClick={() => {
          if (playing) setLive(false);
          else if (mode === 'timeline' && timeline && +date.current >= timeline.end) seek(timeline.start);
          setPlaying(!playing);
        }}>{playing ? 'Pause' : 'Play'}</button>
        <button type="button" onClick={() => step(1)} aria-label="Step forward one day">+1 day</button>
        <button type="button" aria-pressed={rate === 0} onClick={() => setRateControl(0)}>Real Rate</button>
      </div>
      <label className="fly-rate">Rate
        <input type="range" min="-7" max="7" step="1" value={rate}
          aria-valuetext={(rate < 0 ? 'Reverse ' : '') + rateNames[Math.abs(rate)]}
          onChange={event => setRateControl(Number(event.target.value))} />
        <output>{rate < 0 ? '−' : ''}{rateNames[Math.abs(rate)]}</output>
      </label>
    </div>
  </div>;
}

const mount = document.querySelector('#solar-flight-viewer');
if (mount) createRoot(mount).render(<Viewer />);
