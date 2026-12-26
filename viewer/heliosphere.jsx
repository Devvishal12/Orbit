import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { missions, positionOnMission } from './scene-overlays.jsx';

export const voyagers = missions.filter(mission => /^Voyager [12]$/.test(mission.name));
export const auToSceneUnits = distance => distance / 10;
export function voyagerScenePosition([x, y, z], target) {
  return target.set(auToSceneUnits(x), auToSceneUnits(z), -auToSceneUnits(y));
}

export const heliosphereAxis = new THREE.Vector3(
  Math.cos(255.4 * Math.PI / 180) * Math.cos(5.2 * Math.PI / 180),
  Math.sin(5.2 * Math.PI / 180),
  -Math.sin(255.4 * Math.PI / 180) * Math.cos(5.2 * Math.PI / 180),
).normalize();
const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), heliosphereAxis);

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
varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying float vT;
void main() {
  vP = position;
  vT = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
  vNormalWorld = inverseTransformDirection(normalMatrix * normal, viewMatrix);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const fragmentShader = `
#include <logdepthbuf_pars_fragment>
varying vec3 vP;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying float vT;
uniform float uTime;
uniform float uOpacity;
uniform float uShock;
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
  vec3 n = vNormalWorld / max(length(vNormalWorld), 0.00001);
  vec3 sight = cameraPosition - vWorldPos;
  float ndotv = abs(dot(n, sight / max(length(sight), 0.00001)));
  float rim = pow(max(1.0 - clamp(ndotv, 0.0, 1.0), 0.001), 2.1);
  vec3 p = vec3(vP.xy * 0.57, vT * 3.4 - uTime * 0.16);
  float turbulence = fbm(p);
  float filaments = pow(max(fbm(p * vec3(2.25, 2.25, 0.71) + vec3(turbulence * 2.0)), 0.001), 2.2);
  float tail = 1.0 - smoothstep(0.55, 1.0, vT);
  vec3 cobalt = vec3(0.016, 0.149, 0.427);
  vec3 cerulean = vec3(0.078, 0.455, 0.941);
  vec3 tint = mix(cobalt, cerulean, clamp(filaments * 1.6 + rim * 0.5, 0.0, 1.0));
  tint = mix(tint, vec3(0.353, 0.847, 1.0), uShock);
  float surface = 0.049 + filaments * 0.31 + rim * 0.42;
  float boundary = 0.027 + filaments * 0.06 + rim * 0.24;
  gl_FragColor = vec4(tint, mix(surface, boundary, uShock) * tail * uOpacity);
}`;

export function heliosphereOpacity(distance) {
  return THREE.MathUtils.smoothstep(distance, 25, 55) *
    (1 - THREE.MathUtils.smoothstep(distance, 900, 2500));
}

export function Heliosphere({ modelId, onSelect, showShell, showMarkers, showLabels, trackingOrigin, dateRef, labels, motion }) {
  const geometry = useMemo(shellGeometry, []);
  const uniforms = useMemo(() => [0, 1].map(index => ({
    uTime: { value: 0 }, uOpacity: { value: 0.92 }, uShock: { value: index },
  })), []);
  const shell = useRef();
  const world = useRef();
  const markers = useRef({});
  const helpers = useMemo(() => ({ dot: new THREE.Vector3(), facing: new THREE.Vector3() }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera, size }, delta) => {
    world.current.position.copy(trackingOrigin).negate();
    const opacity = Math.max(0.92, heliosphereOpacity(helpers.dot.copy(camera.position).add(trackingOrigin).length() / auToSceneUnits(1)));
    const positions = voyagers.map(mission => positionOnMission(mission, +dateRef.current));
    if (shell.current) {
      const distances = positions.filter(Boolean).map(position => Math.hypot(...position));
      // Size the model in the same units as the spacecraft; keep spacecraft coordinates unscaled.
      const bow = distances.length
        ? THREE.MathUtils.clamp(0.80 * (distances.reduce((sum, value) => sum + value, 0) / distances.length), 108, 140)
        : 120;
      shell.current.scale.setScalar(bow / 120);
    }
    uniforms.forEach(sheet => {
      if (motion) sheet.uTime.value += Math.min(delta, 0.08);
      sheet.uOpacity.value = opacity;
    });
    camera.getWorldDirection(helpers.facing);
    for (const [index, mission] of voyagers.entries()) {
      const label = labels.current[mission.name];
      const marker = markers.current[mission.name];
      const point = positions[index];
      if (!marker) continue;
      marker.visible = showMarkers && Boolean(point) && opacity > 0.04;
      if (label) label.hidden = true;
      if (!marker.visible) continue;
      voyagerScenePosition(point, marker.position).sub(trackingOrigin);
      marker.scale.setScalar(Math.max(0.05, marker.position.distanceTo(camera.position) * 0.0024));
      marker.material.opacity = opacity;
      marker.material.colorWrite = modelId !== mission.name;
      marker.material.depthWrite = modelId !== mission.name;
      if (!label || !showLabels) continue;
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
    <group ref={world}>
    <group quaternion={orientation} ref={shell} visible={showShell}>
      {uniforms.map((sheet, index) => <mesh key={index} scale={index ? [0.72, 0.72, 0.72] : 1}
        geometry={geometry} frustumCulled={false} raycast={() => null}>
        <shaderMaterial uniforms={sheet} vertexShader={vertexShader} fragmentShader={fragmentShader}
          transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>)}
    </group>
      <mesh><sphereGeometry args={[0.48, 15, 10]} /><meshBasicMaterial color="#ffe1aa" /></mesh>
    </group>
      {voyagers.map(mission => <mesh key={mission.name} ref={node => { markers.current[mission.name] = node; }}
        visible={false} onClick={event => {
          if (!event.object.visible) return;
          event.stopPropagation();
          onSelect(mission);
        }}>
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
