import { createTrackingFrame, flyToTarget, startTargetFlight, trackTarget } from './target-tracking.mjs';
import { positionOnMission } from './scene-overlays.jsx';
import { auToSceneUnits, heliosphereAxis, Heliosphere, voyagerScenePosition } from './heliosphere.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CloseupModel } from './closeup-model.jsx';

export const outlookSteps = [
  { id: 'system', name: 'Solar System' },
  { id: 'heliosphere', name: 'Heliosphere' },
  { id: 'oort', name: 'Oort Cloud' },
  { id: 'galaxy', name: 'Milky Way' },
];

const origin = new THREE.Vector3();
const sunGalacticRadius = 26.7; // 1 scene unit = 1,000 light-years in the galactic view.
const sunGalacticAngle = 0.56; // Orientation of the illustrated spiral, independent of the radius.
const galacticSun = new THREE.Vector3(
  Math.cos(sunGalacticAngle) * sunGalacticRadius, 0.065, Math.sin(sunGalacticAngle) * sunGalacticRadius,
);
const galaxyCamera = [22, 98, 115];
const cloudCamera = [0, 15, 140];
const side = new THREE.Vector3(1, 0.16, 0).projectOnPlane(heliosphereAxis).normalize();
const helioCamera = heliosphereAxis.clone().multiplyScalar(0.5)
  .addScaledVector(side, Math.sqrt(0.75)).multiplyScalar(89).toArray();

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function spread(random) {
  return (random() + random() + random() + random() - 2) / 1.4;
}

const pointVertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSize;
attribute float aAlpha;
varying vec3 vTint;
varying float vOpacity;
void main() {
  vTint = color;
  vOpacity = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  #ifdef SKY_DOME
    // A sky direction has no perspective size. Keep the star footprint stable.
    gl_PointSize = max(1.65, aSize * 1.35);
  #else
    gl_PointSize = clamp(aSize * 105.0 / max(12.0, -mv.z), 1.0, 31.0);
  #endif
  #include <logdepthbuf_vertex>
}`;
const pointFragment = `
#include <logdepthbuf_pars_fragment>
varying vec3 vTint;
varying float vOpacity;
uniform float uLayerOpacity;
void main() {
  float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
  if (radius > 1.0) discard;
  #include <logdepthbuf_fragment>
  #ifdef SKY_DOME
    gl_FragDepth = 1.0;
  #endif
  float falloff = exp(-5.5 * radius * radius) * (1.0 - smoothstep(0.6, 1.0, radius));
  gl_FragColor = vec4(vTint, vOpacity * falloff * uLayerOpacity);
}`;

function PointField({ count, generate, cloudPreview = false, cloudActive = false, sky = false }) {
  const uniforms = useMemo(() => ({ uLayerOpacity: { value: 1 } }), []);
  useFrame(({ camera }) => {
    if (cloudPreview) {
      const au = camera.position.length() / auToSceneUnits(1);
      uniforms.uLayerOpacity.value = THREE.MathUtils.smoothstep(au, 1200, 2200) * 0.46;
    } else if (cloudActive) {
      uniforms.uLayerOpacity.value = 0.92 + 0.08 * THREE.MathUtils.smoothstep(camera.position.length(), 36, 99);
    }
  });
  const geometry = useMemo(() => {
    const position = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const pointSize = new Float32Array(count);
    const opacity = new Float32Array(count);
    generate((index, x, y, z, r, g, b, size, alpha) => {
      position.set([x, y, z], index * 3);
      color.set([r, g, b], index * 3);
      pointSize[index] = size;
      opacity[index] = alpha;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(pointSize, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(opacity, 1));
    return geometry;
  }, [count, generate]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <points geometry={geometry} frustumCulled={false} renderOrder={sky ? -100 : 0} raycast={() => null}>
    <shaderMaterial vertexColors defines={sky ? { SKY_DOME: 1 } : undefined} uniforms={uniforms} vertexShader={pointVertex} fragmentShader={pointFragment}
      transparent depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>;
}

const cloudRadius = au => 4 + Math.log10(Math.max(1, au) + 1) * 7.4;
const outerCloudRadius = cloudRadius(100000);
const discCount = 10000, shellCount = 18000, rimCount = 5000;

function gaussian(random) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-9, random()))) * Math.cos(2 * Math.PI * random());
}

function rgb(hex) {
  const color = new THREE.Color(hex);
  return color.getRGB({}, THREE.SRGBColorSpace);
}

function buildHillsDisc(write) {
  const random = randomSource(29184);
  const inner = rgb('#d8f3ff'), mist = rgb('#8fb2c9'), dust = rgb('#a89f96');
  for (let i = 0; i < discCount; i++) {
    const rNorm = random() ** 1.24;
    const r = outerCloudRadius * THREE.MathUtils.lerp(0.06, 0.58, rNorm);
    const angle = 2 * Math.PI * random();
    const y = gaussian(random) * 0.045 * outerCloudRadius * (0.35 + 0.65 * rNorm);
    const fraction = THREE.MathUtils.smoothstep(rNorm, 0, 0.71);
    const rim = THREE.MathUtils.smoothstep(rNorm, 0.62, 1);
    const tint = name => THREE.MathUtils.lerp(THREE.MathUtils.lerp(inner[name], mist[name], fraction), dust[name], rim * 0.62);
    write(i, r * Math.cos(angle), y, r * Math.sin(angle), tint('r'), tint('g'), tint('b'),
      1.3 + random() ** 7 * 3.4 + (1 - rNorm) * 0.9, (0.23 + random() * 0.54) * (1 - rNorm * 0.66));
  }
}

function buildOuterShell(write) {
  const random = randomSource(77391);
  const deep = rgb('#7d9eb2'), ice = rgb('#b7cfde');
  for (let i = 0; i < shellCount;) {
    const r = 0.90 + random() * 0.10;
    const polar = random() * 2 - 1;
    const theta = 2 * Math.PI * random();
    const horizontal = r * Math.sqrt(1 - polar * polar);
    const x = horizontal * Math.cos(theta), y = r * polar, z = horizontal * Math.sin(theta);
    // Two ellipsoids extend through the front and back of the illustrative cutaway.
    const cavity = (x / 0.56) ** 2 + ((Math.abs(y) - 0.46) / 0.36) ** 2 + (z / 1.9) ** 2;
    const density = THREE.MathUtils.smoothstep(cavity, 0.73, 1.18);
    if (random() > 0.07 + density * 0.93) continue;
    const tone = random();
    write(i++, x * outerCloudRadius, y * outerCloudRadius, z * outerCloudRadius,
      THREE.MathUtils.lerp(deep.r, ice.r, tone), THREE.MathUtils.lerp(deep.g, ice.g, tone),
      THREE.MathUtils.lerp(deep.b, ice.b, tone), 0.9 + random() ** 5 * 1.63,
      (0.17 + random() * 0.46) * (0.19 + density * 0.81));
  }
}

function buildCloudRim(write) {
  const random = randomSource(81137);
  const ice = rgb('#a8c8dc');
  for (let i = 0; i < rimCount; i++) {
    const r = outerCloudRadius * (0.97 + random() * 0.03);
    const zRatio = random() < 0.82 ? THREE.MathUtils.clamp(gaussian(random) * 0.17, -0.75, 0.75) : 2 * random() - 1;
    const azimuth = 2 * Math.PI * random();
    const projectedRadius = r * Math.sqrt(1 - zRatio * zRatio);
    write(i, projectedRadius * Math.cos(azimuth), projectedRadius * Math.sin(azimuth), r * zRatio,
      ice.r, ice.g, ice.b, 0.95 + random() ** 6 * 1.9, 0.19 + random() * 0.43);
  }
}

function buildCloudLights(write) {
  write(0, 0, 0, 0, 0.52, 0.78, 1, 15, 0.88);
  write(1, 0, 0, 0, 0.96, 0.97, 1, 7, 1);
}

const galaxyCount = 42600;
function buildGalaxy(write) {
  const random = randomSource(36547);
  const rotation = 0.46;
  for (let index = 0; index < galaxyCount; index++) {
    const band = random();
    const arm = index % 4;
    let x, y, z, r, g, b, size, alpha;
    if (band < 0.16) {
      const distance = 10 * random() ** 1.85;
      const phi = random() * 2 * Math.PI;
      x = Math.cos(phi) * distance * 1.65;
      z = Math.sin(phi) * distance * 0.66;
      y = spread(random) * (1.2 + distance * 0.2);
      [r, g, b, size, alpha] = [1, 0.79, 0.50, 1.25 + random() ** 3 * 8, 0.13 + random() * 0.2];
    } else {
      const distance = 5 + 45 * random() ** 0.92;
      const isArm = band >= 0.34;
      const armAngle = (arm * Math.PI / 2) + 1.73 * Math.log(distance / 6);
      const theta = isArm ? armAngle + spread(random) * (0.24 + distance * 0.004) : random() * Math.PI * 2;
      x = distance * Math.cos(theta);
      z = distance * Math.sin(theta);
      y = spread(random) * (0.55 + distance * 0.024);
      const luminous = random();
      const cloud = isArm && luminous < 0.38;
      [r, g, b, size, alpha] = cloud
        ? [0.48, 0.60, 1, 4 + random() * 12, 0.024 + random() * 0.063]
        : [0.64 + luminous * 0.35, 0.73 + luminous * 0.15, 1 - luminous * 0.19,
          0.75 + random() ** 7 * 3.8, (isArm ? 0.18 : 0.11) + random() * 0.45];
    }
    write(index, Math.cos(rotation) * x - Math.sin(rotation) * z, y,
      Math.sin(rotation) * x + Math.cos(rotation) * z, r, g, b, size, alpha);
  }
}

const starCount = 10900;
const bandCount = 15500;
const stellarColors = [[0.75, 0.84, 1], [0.98, 0.98, 1], [1, 0.9, 0.74]];
// Galactic north in J2000 equatorial coordinates, rotated to the viewer's ecliptic basis.
const galacticNorth = new THREE.Vector3(-0.868, -0.198, 0.456).normalize()
  .applyAxisAngle(new THREE.Vector3(1, 0, 0), -23.4393 * Math.PI / 180);
galacticNorth.set(galacticNorth.x, galacticNorth.z, -galacticNorth.y);
const bandOrientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), galacticNorth);

function buildBackdrop(write) {
  const random = randomSource(419);
  const point = new THREE.Vector3();
  for (let i = 0; i < starCount + bandCount; i++) {
    const band = i >= starCount;
    const latitude = band ? spread(random) * 0.17 : random() * 2 - 1;
    const longitude = 2 * Math.PI * random();
    const radius = 135;
    const radial = Math.sqrt(1 - latitude * latitude) * radius;
    point.set(radial * Math.cos(longitude), radius * latitude, radial * Math.sin(longitude));
    if (band) point.applyQuaternion(bandOrientation);
    const tint = stellarColors[Math.floor(random() * stellarColors.length)];
    write(i, point.x, point.y, point.z, ...tint,
      band ? 1.32 + random() * 1.36 : 1.37 + random() ** 10 * 3.1,
      band ? 0.08 + random() * 0.23 : 0.26 + random() ** 2 * 0.74);
  }
}

export function DistantStars({ tracking }) {
  const field = useRef();
  useFrame(({ camera }) => {
    if (!field.current) return;
    field.current.position.copy(camera.position);
    if (tracking) field.current.quaternion.copy(tracking.sky);
  }, -1);
  return <group ref={field}><PointField count={starCount + bandCount} generate={buildBackdrop} sky /></group>;
}

function Ring({ radius, color, opacity, tilted = false }) {
  const geometry = useMemo(() => {
    const points = Array.from({ length: 120 }, (_, index) => {
      const angle = 2 * Math.PI * index / 120;
      const x = radius * Math.cos(angle), z = radius * Math.sin(angle);
      return new THREE.Vector3(x, 0, z);
    });
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <lineLoop rotation-x={tilted ? Math.PI / 2 : 0} geometry={geometry} raycast={() => null}>
    <lineBasicMaterial color={color} opacity={opacity} transparent depthWrite={false} />
  </lineLoop>;
}

function Spaceguide({ start, end, color }) {
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints([start, end]), [start, end]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <line geometry={geometry} raycast={() => null}>
    <lineBasicMaterial color={color} opacity={0.56} transparent depthWrite={false} />
  </line>;
}

const outerGuide = new THREE.Vector3(-33, 7, -8).normalize().multiplyScalar(cloudRadius(100000));
const kuiperGuide = new THREE.Vector3(6, 0, -8).normalize().multiplyScalar(cloudRadius(45));
const sunAnchors = [
  ['Oort Cloud', outerGuide],
  ['Kuiper Belt', kuiperGuide],
  ['Sun', origin],
];
const galaxyAnchors = [['Galactic center', origin], ['Sun · Orion Spur', galacticSun]];

function OortCloud({ preview = false }) {
  return <group scale={preview ? 3.7 : 1}>
    <PointField count={discCount} generate={buildHillsDisc} cloudPreview={preview} cloudActive={!preview} />
    <PointField count={shellCount} generate={buildOuterShell} cloudPreview={preview} cloudActive={!preview} />
    <PointField count={rimCount} generate={buildCloudRim} cloudPreview={preview} cloudActive={!preview} />
    {!preview && <>
      <Ring radius={cloudRadius(45)} color="#cfb09a" opacity={0.14} />
      <PointField count={2} generate={buildCloudLights} />
      <mesh><sphereGeometry args={[0.27, 12, 8]} /><meshBasicMaterial color="#fff2d3" toneMapped={false} /></mesh>
    </>}
  </group>;
}

function MilkyWay() {
  return <>
    <PointField count={galaxyCount} generate={buildGalaxy} />
    <Ring radius={sunGalacticRadius} color="#a6cafa" opacity={0.16} />
    <Spaceguide start={origin} end={galacticSun} color="#f3b874" />
    <mesh position={galacticSun}>
      <sphereGeometry args={[0.68, 18, 10]} />
      <meshBasicMaterial color="#ffcb78" toneMapped={false} />
    </mesh>
  </>;
}

export function CosmicScene({ scale, command, onScale, labels, dateRef, voyagerLabels, voyager, selectVoyager, layers, stateRef, motion }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const processed = useRef(null);
  const tracking = useMemo(createTrackingFrame, []);
  const probe = useMemo(() => ({
    id: null, origin: new THREE.Vector3(), previous: new THREE.Vector3(), flight: null, active: false, idleUntil: 0,
  }), []);
  const transitioned = useRef(false);
  const cloudPreview = useRef();
  const spacecraft = useRef();
  const voyagerModelRadius = 0.16;
  const projected = useMemo(() => new THREE.Vector3(), []);
  const [showCloudPreview, setCloudPreview] = useState(false);
  const galaxy = scale === 'galaxy';
  const helio = scale === 'heliosphere';
  const min = galaxy ? 42 : helio ? 2.5 : 24;
  const max = galaxy ? 230 : helio ? 240 : 180;
  const current = outlookSteps.findIndex(step => step.id === scale);
  const name = outlookSteps[current].name;

  useEffect(() => {
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.zoomSpeed = 1.6;
    controls.minDistance = min;
    controls.maxDistance = max;
    const element = gl.domElement;
    element.tabIndex = 0;
    element.setAttribute('aria-label', name + ' camera. Drag to rotate; scroll or use W and S to zoom.');
    const focus = () => element.focus({ preventScroll: true });
    const keyZoom = event => {
      const key = event.key.toLowerCase();
      if (['w', '+', '=', 's', '-'].includes(key)) {
        event.preventDefault();
        probe.flight = null;
        controls[['w', '+', '='].includes(key) ? 'dollyIn' : 'dollyOut'](1 / 1.22);
      }
    };
    const start = () => { probe.flight = null; probe.active = true; };
    const end = () => { probe.active = false; probe.idleUntil = performance.now() + 900; };
    controls.addEventListener('start', start);
    controls.addEventListener('end', end);
    element.addEventListener('pointerdown', focus);
    element.addEventListener('keydown', keyZoom);
    return () => {
      controls.removeEventListener('start', start);
      controls.removeEventListener('end', end);
      controls.dispose();
      element.removeEventListener('pointerdown', focus);
      element.removeEventListener('keydown', keyZoom);
    };
  }, [controls, name, gl, min, max, probe]);

  useEffect(() => {
    transitioned.current = false;
    processed.current = command.current;
    camera.position.set(...(galaxy ? galaxyCamera : helio ? helioCamera : cloudCamera));
    camera.far = 700;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    controls.update();
  }, [camera, command, controls, galaxy, helio]);

  useFrame(({ size }, delta) => {
    const time = +dateRef.current;
    const position = helio && voyager ? positionOnMission(voyager, time) : null;
    const id = position ? voyager.name : null;
    if (spacecraft.current) spacecraft.current.visible = Boolean(id) && layers.Spacecraft;
    if (position) voyagerScenePosition(position, probe.origin);
    else probe.origin.set(0, 0, 0);
    if (id !== probe.id) {
      camera.position.add(probe.previous).sub(probe.origin);
      probe.flight = id ? startTargetFlight(camera.position,
        camera.position.clone().normalize().multiplyScalar(voyagerModelRadius * 3.9)) : null;
      probe.id = id;
    }
    probe.previous.copy(probe.origin);
    controls.minDistance = id ? voyagerModelRadius * 1.6 : min;
    controls.target.set(0, 0, 0);
    if (probe.flight && !flyToTarget(probe.flight, camera.position, delta)) probe.flight = null;
    trackTarget(tracking, {
      id, time, delta, camera, idle: layers['Gentle Star Drift'] && !probe.active && performance.now() >= probe.idleUntil, flight: probe.flight, revision: stateRef.current.seekRevision,
      reducedMotion: stateRef.current.reducedMotion,
      sample: () => {
        const before = positionOnMission(voyager, time - 3600000);
        const after = positionOnMission(voyager, time + 3600000);
        return before && after ? after.map((value, index) => value - before[index]) : null;
      },
    });
    if (command.current !== processed.current) {
      processed.current = command.current;
      const direction = processed.current?.direction;
      if (direction === 'in' || direction === 'out') {
        probe.flight = null;
        controls[direction === 'in' ? 'dollyIn' : 'dollyOut'](1 / 1.22);
      }
    }
    controls.update();
    const fov = 48 + (1 - THREE.MathUtils.clamp(size.width / Math.max(1, size.height) / 1.2, 0.38, 1)) * 34;
    const near = id ? Math.max(0.0001, camera.position.length() / 160) : 0.05;
    if (camera.fov !== fov || camera.near !== near) {
      camera.fov = fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    const distance = camera.position.length();
    if (helio) {
      if (cloudPreview.current) cloudPreview.current.position.copy(probe.origin).negate();
      const enteredCloudRange = projected.copy(camera.position).add(probe.origin).length() >= auToSceneUnits(1190);
      if (enteredCloudRange !== showCloudPreview) setCloudPreview(enteredCloudRange);
    }
    if (!transitioned.current && !id) {
      if (distance <= min * 1.005) {
        transitioned.current = true;
        onScale(galaxy ? 'oort' : 'system');
      } else if (!galaxy && distance >= max * 0.995) {
        transitioned.current = true;
        onScale(helio ? 'oort' : 'galaxy');
      }
    }
    for (const [name, point] of galaxy ? galaxyAnchors : helio ? [] : sunAnchors) {
      const node = labels.current[name];
      if (!node) continue;
      projected.copy(point).project(camera);
      const visible = Math.abs(projected.x) < 0.91 && Math.abs(projected.y) < 0.89 && projected.z > -1 && projected.z < 1;
      node.hidden = !visible;
      if (visible) {
        node.style.transform = `translate3d(${(projected.x + 1) * size.width / 2}px,${(1 - projected.y) * size.height / 2}px,0)`;
      }
    }
  }, -2);

  return <>
    <color attach="background" args={['#000']} />
    <DistantStars tracking={tracking} />
    {galaxy ? <MilkyWay /> : helio ? <>
      {showCloudPreview && layers['Oort Cloud'] && <group ref={cloudPreview}><OortCloud preview /></group>}
      {voyager && <group ref={spacecraft} name="heliosphere-spacecraft" scale={voyagerModelRadius} visible={false}
        onClick={event => {
          if (spacecraft.current?.visible) { event.stopPropagation(); selectVoyager(voyager); }
        }}>
        <CloseupModel id={voyager.name} type="spacecraft" />
      </group>}
      {voyager && <><hemisphereLight intensity={1.25} color="#e3edff" groundColor="#54493a" />
        <directionalLight position={[4, 6, 3]} intensity={2.1} /></>}
      <Heliosphere modelId={voyager?.name} onSelect={selectVoyager} showShell={layers.Heliosphere} showMarkers={layers.Spacecraft} showLabels={layers.Labels} trackingOrigin={probe.origin} dateRef={dateRef} labels={voyagerLabels} motion={motion} />
    </> : layers['Oort Cloud'] && <OortCloud />}
  </>;
}

export function CosmicLabels({ scale, labels }) {
  return <div className="fly-cosmic-labels" aria-hidden="true">
    {(scale === 'galaxy' ? galaxyAnchors : sunAnchors).map(([name]) => (
      <span key={name} hidden ref={node => { labels.current[name] = node; }}>{name}</span>
    ))}
  </div>;
}

export function OutlookCard({ scale, onScale }) {
  const galaxy = scale === 'galaxy';
  if (scale === 'heliosphere') return <aside className="fly-controls fly-outlook-card fly-helio-card" aria-label="Heliosphere facts">
    <p className="fly-outlook-kicker">Solar wind boundary</p>
    <h2>Heliosphere</h2>
    <dl><dt>Bow distance</dt><dd>~120 AU</dd><dt>Illustrated tail</dt><dd>~650 AU</dd></dl>
    <p>The blue shell is an illustrative heliopause model. Voyager markers use JPL Horizons positions for the selected date.</p>
    <a href="https://science.nasa.gov/heliophysics/focus-areas/heliosphere/" target="_blank" rel="noreferrer">NASA heliosphere guide ↗</a>
    <div className="fly-outlook-actions"><button type="button" onClick={() => onScale('system')}>Back to Sun</button></div>
  </aside>;
  return <aside className="fly-controls fly-outlook-card" aria-label={galaxy ? 'Milky Way facts' : 'Oort Cloud facts'}>
    <p className="fly-outlook-kicker">{galaxy ? 'Galactic view' : 'Beyond the planets'}</p>
    <h2>{galaxy ? 'Milky Way' : 'Oort Cloud'}</h2>
    {galaxy ? <>
      <dl><dt>Stellar disk</dt><dd>~100,000 light-years across</dd>
        <dt>Sun from center</dt><dd>~26,700 light-years</dd>
        <dt>Sun’s neighborhood</dt><dd>Orion Spur</dd></dl>
      <p>The amber marker locates our Sun. The barred galaxy is an illustration.</p>
      <a href="https://science.nasa.gov/universe/galaxies/" target="_blank" rel="noreferrer">NASA galaxy guide ↗</a>
    </> : <>
      <dl><dt>Inner edge</dt><dd>~2,000–5,000 AU</dd>
        <dt>Outer edge</dt><dd>~10,000–100,000 AU</dd></dl>
      <p>The bright disc illustrates the Hills Cloud. Keep zooming out to see the Milky Way.</p>
      <a href="https://science.nasa.gov/solar-system/oort-cloud/" target="_blank" rel="noreferrer">NASA Oort Cloud guide ↗</a>
    </>}
    <div className="fly-outlook-actions">
      <button type="button" onClick={() => onScale(galaxy ? 'oort' : 'system')}>{galaxy ? 'Back to Oort Cloud' : 'Back to Solar System'}</button>
    </div>
  </aside>;
}
