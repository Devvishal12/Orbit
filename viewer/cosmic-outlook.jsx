import { Heliosphere } from './heliosphere.jsx';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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
const galaxyColor = '#060915';
const galaxyCamera = [22, 98, 115];
const cloudCamera = [19, 41, 79];
const helioCamera = [53, 22, 29];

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
  gl_PointSize = clamp(aSize * 105.0 / max(12.0, -mv.z), 1.0, 31.0);
  #include <logdepthbuf_vertex>
}`;
const pointFragment = `
#include <logdepthbuf_pars_fragment>
varying vec3 vTint;
varying float vOpacity;
void main() {
  float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
  if (radius > 1.0) discard;
  #include <logdepthbuf_fragment>
  float falloff = exp(-5.5 * radius * radius) * (1.0 - smoothstep(0.6, 1.0, radius));
  gl_FragColor = vec4(vTint, vOpacity * falloff);
}`;

function PointField({ count, generate }) {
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
  return <points geometry={geometry} raycast={() => null}>
    <shaderMaterial vertexColors vertexShader={pointVertex} fragmentShader={pointFragment}
      transparent depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>;
}

const cloudRadius = au => 4 + Math.log10(Math.max(1, au) + 1) * 7.4;
const cloudCount = 8000;
function buildCloud(write) {
  const random = randomSource(77391);
  for (let index = 0; index < cloudCount; index++) {
    const distance = 2000 * 50 ** random();
    const radius = cloudRadius(distance);
    const latitude = random() * 2 - 1;
    const longitude = random() * Math.PI * 2;
    const equatorial = Math.sqrt(1 - latitude * latitude);
    const flattening = THREE.MathUtils.lerp(0.51, 1, Math.min(1, (distance - 2000) / 30000));
    const ice = random();
    write(index, radius * equatorial * Math.cos(longitude), radius * latitude * flattening,
      radius * equatorial * Math.sin(longitude), 0.38 + ice * 0.29, 0.64 + ice * 0.22, 1,
      0.9 + random() ** 6 * 3.1, 0.19 + random() * 0.42);
  }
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

const backdropCount = 1800;
function buildBackdrop(write) {
  const random = randomSource(419);
  for (let i = 0; i < backdropCount; i++) {
    const latitude = random() * 2 - 1;
    const longitude = 2 * Math.PI * random();
    const radius = 248;
    const radial = Math.sqrt(1 - latitude * latitude) * radius;
    const tint = random();
    write(i, radial * Math.cos(longitude), radius * latitude, radial * Math.sin(longitude),
      0.55 + tint * 0.35, 0.67 + tint * 0.22, 1, 1.05 + random() ** 9 * 3.6, 0.15 + random() ** 2 * 0.51);
  }
}

function DistantStars() {
  const field = useRef();
  useFrame(({ camera }) => field.current?.position.copy(camera.position));
  return <group ref={field}><PointField count={backdropCount} generate={buildBackdrop} /></group>;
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

function OortCloud() {
  return <>
    <PointField count={cloudCount} generate={buildCloud} />
    <Ring radius={cloudRadius(45)} color="#cfb09a" opacity={0.37} />
    <Ring radius={cloudRadius(2000)} color="#72a1db" opacity={0.27} />
    <Ring radius={cloudRadius(100000)} color="#72a1db" opacity={0.32} />
    <Ring radius={cloudRadius(100000)} color="#72a1db" opacity={0.14} tilted />
    <mesh position={origin}>
      <sphereGeometry args={[0.72, 18, 12]} />
      <meshBasicMaterial color="#ffd898" toneMapped={false} />
    </mesh>
  </>;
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

export function CosmicScene({ scale, command, onScale, labels, dateRef, voyagerLabels, motion }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const processed = useRef(null);
  const transitioned = useRef(false);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const galaxy = scale === 'galaxy';
  const helio = scale === 'heliosphere';
  const min = galaxy ? 42 : helio ? 2.5 : 24;
  const max = galaxy ? 230 : helio ? 240 : 145;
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
        controls[['w', '+', '='].includes(key) ? 'dollyIn' : 'dollyOut'](1 / 1.22);
      }
    };
    element.addEventListener('pointerdown', focus);
    element.addEventListener('keydown', keyZoom);
    return () => {
      controls.dispose();
      element.removeEventListener('pointerdown', focus);
      element.removeEventListener('keydown', keyZoom);
    };
  }, [controls, name, gl, min, max]);

  useEffect(() => {
    transitioned.current = false;
    processed.current = command.current;
    camera.position.set(...(galaxy ? galaxyCamera : helio ? helioCamera : cloudCamera));
    camera.far = 700;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    controls.update();
  }, [camera, command, controls, galaxy, helio]);

  useFrame(({ size }) => {
    if (command.current !== processed.current) {
      processed.current = command.current;
      const direction = processed.current?.direction;
      if (direction === 'in' || direction === 'out') controls[direction === 'in' ? 'dollyIn' : 'dollyOut'](1 / 1.22);
    }
    controls.update();
    camera.updateMatrixWorld();
    const distance = camera.position.length();
    if (!transitioned.current) {
      if (distance <= min * 1.005) {
        transitioned.current = true;
        onScale(outlookSteps[current - 1].id);
      } else if (!galaxy && distance >= max * 0.995) {
        transitioned.current = true;
        onScale(outlookSteps[current + 1].id);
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
  });

  return <>
    <color attach="background" args={[galaxyColor]} />
    <DistantStars />
    {galaxy ? <MilkyWay /> : helio ? <Heliosphere dateRef={dateRef} labels={voyagerLabels} motion={motion} /> : <OortCloud />}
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
    <div className="fly-outlook-actions"><button type="button" onClick={() => onScale('oort')}>Beyond the heliosphere</button></div>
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
      <p>The ice cloud is inferred from long-period comets. Distances here use a compressed scale.</p>
      <a href="https://science.nasa.gov/solar-system/oort-cloud/" target="_blank" rel="noreferrer">NASA Oort Cloud guide ↗</a>
    </>}
    <div className="fly-outlook-actions">
      <button type="button" onClick={() => onScale(galaxy ? 'oort' : 'system')}>{galaxy ? 'Back to Oort Cloud' : 'Back to Solar System'}</button>
      {!galaxy && <button type="button" onClick={() => onScale('galaxy')}>See Milky Way</button>}
    </div>
  </aside>;
}
