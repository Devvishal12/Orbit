import { SceneSourceModel } from './scene-models.jsx';
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { au } from './ephemeris.mjs';
import { earthSatellites, satellitePosition } from './earth-satellites.mjs';

const sampleCount = 80;
const earthKm = 6371;

export function orbitVector(ecliptic, earthRadius, trueScale) {
  const [x, y, z] = ecliptic;
  const vector = new THREE.Vector3(x, z, -y);
  const distance = vector.length();
  const radius = trueScale ? distance / au : earthRadius * (1 + Math.max(0, distance / earthKm - 1) * 4);
  return vector.setLength(radius);
}

function SatelliteOrbit({ satellite, elements, frame, trueScale, earthRadius, orbits, selected, onSelect, ground, modelVisible, orbitRaycast, source, modelRadius }) {
  const group = useRef(), marker = useRef(), track = useRef();
  const last = useRef(null);
  const positions = useMemo(() => new Float32Array((sampleCount + 1) * 3), []);
  useFrame(({ camera }) => {
    const earth = frame.current?.earth;
    if (!earth) return;
    const date = frame.current.date;
    const show = selected || camera.position.distanceTo(earth) < earthRadius * 32;
    const position = show ? satellitePosition(elements, date) : null;
    group.current.visible = Boolean(position);
    if (!position) return;
    group.current.position.copy(earth);
    marker.current.position.copy(orbitVector(position.ecliptic, earthRadius, trueScale));
    marker.current.visible = !modelVisible && (!frame.current.horizon
      || marker.current.position.clone().add(earth).sub(camera.position).dot(frame.current.horizon) >= 0);
    if (track.current) {
      const key = Math.floor(+date / 120000);
      const node = track.current;
      if (last.current?.key !== key || last.current?.node !== node || last.current?.elements !== elements || last.current?.trueScale !== trueScale) {
        last.current = { key, node, elements, trueScale };
        const attribute = node.geometry.attributes.position;
        let count = 0;
        for (let i = 0; i <= sampleCount; i++) {
          const sample = satellitePosition(elements, new Date(+date + i / sampleCount * elements.period * 60000));
          if (!sample) break;
          const { x, y, z } = orbitVector(sample.ecliptic, earthRadius, trueScale);
          attribute.setXYZ(i, x, y, z);
          count++;
        }
        node.geometry.setDrawRange(0, count);
        attribute.needsUpdate = true;
      }
    }
    if (selected && ground.current && frame.current.globe) {
      const shape = frame.current.globe;
      // Place the subpoint in the same longitude/latitude coordinates as the Earth texture.
      const phi = position.longitude + Math.PI;
      const lat = position.latitude;
      ground.current.set(-Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat))
        .multiplyScalar(earthRadius * 1.013).applyQuaternion(shape.spin).applyQuaternion(shape.tilt).add(earth);
      frame.current.groundVisible = true;
    }
  }, -0.25);
  const color = selected ? '#ffcb79' : '#7eddfa';
  return <group ref={group} visible={false}>
    {orbits && <line ref={track} frustumCulled={false} raycast={orbitRaycast}
      onClick={event => { event.stopPropagation(); onSelect(satellite); }}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={selected ? 0.8 : 0.31} depthWrite={false} />
    </line>}
    <group ref={marker} onClick={event => {
      if (!group.current.visible || !marker.current.visible) return;
      event.stopPropagation();
      onSelect(satellite);
    }}>
      <group scale={source ? modelRadius : 1}>
        <SceneSourceModel entry={source} radius={modelRadius ?? 0} fit="sphere" enabled={!modelVisible}>
          <mesh>
            <octahedronGeometry args={[source ? 1 : earthRadius * (selected ? 0.1 : 0.065)]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </SceneSourceModel>
      </group>
    </group>
  </group>;
}

export function EarthOrbiters({ relativeRef, elements, trueScale, earthRadius, orbits, active, onSelect, modelId, orbitRaycast, sourceFor, modelRadius }) {
  const ground = useRef(new THREE.Vector3());
  const groundDot = useRef();
  const frame = useRef();
  useFrame(() => {
    const relative = relativeRef.current;
    frame.current = relative ? {
      earth: relative.relative.Earth,
      date: relative.date,
      globe: relative.globe,
      horizon: relative.horizon,
      groundVisible: false,
    } : null;
  }, -0.55);
  // The scene writes its transformed positions each frame. Draw the geographic
  // subpoint after the per-satellite updates, in the same coordinate system.
  useFrame(() => {
    if (!groundDot.current) return;
    groundDot.current.visible = Boolean(active && frame.current?.groundVisible);
    if (groundDot.current.visible) groundDot.current.position.copy(ground.current);
  });
  return <>
    {earthSatellites.filter(satellite => elements[satellite.id]).map(satellite => <SatelliteOrbit
      key={satellite.id} satellite={satellite} elements={elements[satellite.id]} frame={frame}
      trueScale={trueScale} earthRadius={earthRadius} orbits={orbits} selected={active?.id === satellite.id}
      onSelect={onSelect} orbitRaycast={orbitRaycast} ground={ground}
      source={sourceFor?.(satellite.id === 20580 ? 'Hubble Space Telescope' : 'sat-' + satellite.id)}
      modelRadius={modelRadius?.(satellite.id === 20580 ? 'Hubble Space Telescope' : 'sat-' + satellite.id)}
      modelVisible={modelId === (satellite.id === 20580 ? 'Hubble Space Telescope' : 'sat-' + satellite.id)} />)}
    <mesh ref={groundDot} visible={false} raycast={() => null}>
      <sphereGeometry args={[earthRadius * 0.033, 12, 8]} />
      <meshBasicMaterial color="#ffc580" />
    </mesh>
  </>;
}
