import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { missions, positionOnMission } from './scene-overlays.jsx';

export const voyagers = missions.filter(mission => /^Voyager [12]$/.test(mission.name));
export const auToSceneUnits = distance => distance / 10;

const direction = new THREE.Vector3(
  Math.cos(255.4 * Math.PI / 180) * Math.cos(5.2 * Math.PI / 180),
  Math.sin(5.2 * Math.PI / 180),
  -Math.sin(255.4 * Math.PI / 180) * Math.cos(5.2 * Math.PI / 180),
).normalize();
const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);

function shellGeometry() {
  const length = 112, radial = 80;
  const vertices = [], uvs = [], indices = [];
  for (let row = 0; row <= length; row++) {
    const t = row / length;
    const dome = t <= 0.18;
    const u = THREE.MathUtils.clamp(dome ? t / 0.18 : (t - 0.18) / 0.82, 0, 1);
    const radius = dome ? 120 * Math.sqrt(1 - (1 - u) ** 2) : 120 * (1 - u) ** 0.72;
    const z = dome ? 120 * (1 - u) : -650 * u;
    for (let col = 0; col <= radial; col++) {
      const angle = col / radial * Math.PI * 2;
      const ripples = dome ? 0 : Math.sin(u * Math.PI / 2) * (0.05 * Math.sin(7 * angle + u * 5.2)
        + 0.035 * Math.cos(11 * angle - u * 9.1));
      const r = radius * (1 + ripples);
      vertices.push(auToSceneUnits(r * Math.cos(angle) + (dome ? 0 : 12 * u ** 1.8)),
        auToSceneUnits(r * Math.sin(angle)), auToSceneUnits(z));
      uvs.push(col / radial, t);
      if (row < length && col < radial) {
        const a = row * (radial + 1) + col;
        const b = a + radial + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP;
varying vec3 vNormal;
varying vec3 vView;
varying float vT;
void main() {
  vP = position;
  vT = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = -mv.xyz;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const fragmentShader = `
#include <logdepthbuf_pars_fragment>
varying vec3 vP;
varying vec3 vNormal;
varying vec3 vView;
varying float vT;
uniform float uTime;
uniform float uOpacity;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.31, 0.17));
  return fract(17.0 * fract(p.x * p.y * p.z * (p.x + p.y + p.z)));
}
float noise(vec3 x) {
  vec3 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(p), hash(p+vec3(1,0,0)), f.x), mix(hash(p+vec3(0,1,0)), hash(p+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(p+vec3(0,0,1)), hash(p+vec3(1,0,1)), f.x), mix(hash(p+vec3(0,1,1)), hash(p+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float sum = 0.0, weight = 0.52;
  for (int i = 0; i < 4; i++) { sum += noise(p) * weight; p = p * 2.07 + 11.8; weight *= 0.48; }
  return sum;
}
void main() {
  #include <logdepthbuf_fragment>
  float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.2);
  vec3 p = vec3(vP.xy * 0.57, vT * 3.4 - uTime * 0.16);
  float turbulence = fbm(p);
  float filaments = pow(fbm(p * vec3(2.25, 2.25, 0.71) + vec3(turbulence * 2.0)), 2.2);
  float tail = 1.0 - smoothstep(0.55, 1.0, vT);
  vec3 cobalt = vec3(0.016, 0.149, 0.427);
  vec3 cerulean = vec3(0.055, 0.408, 0.847);
  vec3 tint = mix(cobalt, cerulean, clamp(filaments * 1.6 + rim * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(tint, (0.047 + filaments * 0.28 + rim * 0.42) * tail * uOpacity);
}`;

export function heliosphereOpacity(distance) {
  return THREE.MathUtils.smoothstep(distance, 25, 55) *
    (1 - THREE.MathUtils.smoothstep(distance, 900, 2500));
}

export function Heliosphere({ dateRef, labels, motion }) {
  const geometry = useMemo(shellGeometry, []);
  const uniforms = useMemo(() => [{ uTime: { value: 0 }, uOpacity: { value: 0 } },
    { uTime: { value: 0 }, uOpacity: { value: 0 } }], []);
  const markers = useRef({});
  const helpers = useMemo(() => ({ dot: new THREE.Vector3(), facing: new THREE.Vector3() }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera, size }, delta) => {
    const opacity = heliosphereOpacity(camera.position.length() / auToSceneUnits(1));
    uniforms.forEach((sheet, index) => {
      if (motion) sheet.uTime.value += Math.min(delta, 0.08);
      sheet.uOpacity.value = opacity * (index === 0 ? 1 : 0.48);
    });
    camera.getWorldDirection(helpers.facing);
    for (const mission of voyagers) {
      const label = labels.current[mission.name];
      const marker = markers.current[mission.name];
      const point = positionOnMission(mission, +dateRef.current);
      if (!marker) continue;
      marker.visible = Boolean(point) && opacity > 0.04;
      if (label) label.hidden = true;
      if (!marker.visible) continue;
      const [x, y, z] = point;
      marker.position.set(auToSceneUnits(x), auToSceneUnits(z), -auToSceneUnits(y));
      marker.scale.setScalar(Math.max(0.05, marker.position.distanceTo(camera.position) * 0.0024));
      marker.material.opacity = opacity;
      if (!label) continue;
      helpers.dot.copy(marker.position).sub(camera.position);
      if (helpers.dot.dot(helpers.facing) < 0) continue;
      helpers.dot.copy(marker.position).project(camera);
      const px = (helpers.dot.x + 1) * size.width / 2;
      const py = (1 - helpers.dot.y) * size.height / 2;
      label.hidden = px > size.width - 120 || px < 8 || py < 24 || py > size.height - 40 || helpers.dot.z > 1;
      label.style.transform = `translate3d(${px}px,${py}px,0)`;
      label.style.opacity = String(opacity);
    }
  }, -0.3);
  return <group>
    <group quaternion={orientation}>
      {uniforms.map((sheet, index) => <mesh key={index} scale={index ? [0.92, 0.92, 0.99] : 1}
        geometry={geometry} raycast={() => null}>
        <shaderMaterial uniforms={sheet} vertexShader={vertexShader} fragmentShader={fragmentShader}
          transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>)}
    </group>
      <mesh><sphereGeometry args={[0.48, 15, 10]} /><meshBasicMaterial color="#ffe1aa" /></mesh>
      {voyagers.map(mission => <mesh key={mission.name} ref={node => { markers.current[mission.name] = node; }}
        visible={false} raycast={() => null}>
        <sphereGeometry args={[1, 10, 8]} /><meshBasicMaterial color="#b5e7ff" transparent />
      </mesh>)}
  </group>;
}

export function VoyagerLabels({ labels, selected, onSelect }) {
  return <div className="fly-voyager-labels">
    {voyagers.map(mission => <button key={mission.name} type="button" hidden
      ref={node => { labels.current[mission.name] = node; }} aria-pressed={selected?.name === mission.name}
      onClick={() => onSelect(mission)}>
      <svg viewBox="0 0 23 18" aria-hidden="true"><path d="M1 9H8M8 9l4-6h7l3 6-3 6h-7z" /></svg>{mission.name}
    </button>)}
  </div>;
}
