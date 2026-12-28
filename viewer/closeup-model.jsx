import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = {
  'Voyager 1': 'voyager', 'Voyager 2': 'voyager', 'Pioneer 10': 'pioneer', 'Pioneer 11': 'pioneer',
  'James Webb Space Telescope': 'webb', 'Hubble Space Telescope': 'hubble', Juno: 'juno',
  'Parker Solar Probe': 'parker', Perseverance: 'perseverance', 'Mars Reconnaissance Orbiter': 'mro',
  'Europa Clipper': 'clipper', 'New Horizons': 'new-horizons', Curiosity: 'curiosity', InSight: 'insight',
  'sat-25544': 'iss', 'sat-39084': 'landsat-8', 'Cassini–Huygens': 'cassini', Bennu: 'bennu', Vesta: 'vesta',
};

const photos = {
  Halley: ['halley', 'Giotto, 1986 · ESA / NASA archive'],
  Ryugu: ['ryugu', 'Hayabusa2 ONC-T, June 2018 · JAXA and the Hayabusa2 imaging team'],
  Apophis: ['apophis', 'Radar observations · NASA / JPL-Caltech'],
  'Voyager 1': ['voyager-1', 'Launch preparation, 1977 · NASA / Kennedy Space Center'],
  'Voyager 2': ['voyager-2', 'Launch preparation, 1977 · NASA / JPL-Caltech'],
  'Hubble Space Telescope': ['hubble', 'Hubble in orbit, 1997 · NASA'],
  Perseverance: ['perseverance', 'Self-portrait with Ingenuity · NASA / JPL-Caltech / MSSS'],
  'James Webb Space Telescope': ['webb', 'Mirror assembly · NASA / Goddard'],
  Juno: ['juno', 'Solar array testing · NASA / Kennedy Space Center'],
  'Europa Clipper': ['clipper', 'Nadir deck assembly · NASA / JPL-Caltech'],
  'New Horizons': ['new-horizons', 'Launch preparation · NASA / Kennedy Space Center'],
  'Mars Reconnaissance Orbiter': ['mro', 'Final assembly · NASA / Kennedy Space Center'],
  'sat-25544': ['iss', 'View from the STS-98 crew · NASA'],
};

const meters = {
  'Voyager 1': 17, 'Voyager 2': 17, 'Pioneer 10': 5.5, 'Pioneer 11': 5.5,
  'James Webb Space Telescope': 21.2, 'Hubble Space Telescope': 13.2, 'Parker Solar Probe': 3,
  Juno: 20, 'Europa Clipper': 30.5, 'New Horizons': 2.7, Perseverance: 3,
  'Mars Reconnaissance Orbiter': 13.6, 'sat-25544': 109, 'sat-48274': 55,
};

const cache = new Map();
const assets = './assets/mission-models/';
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader()
  .setDecoderPath(assets + 'draco/').setDecoderConfig({ type: 'wasm' }).setWorkerLimit(2));

export function modelSource(id) {
  return models[id] ?? null;
}

export function observationPhoto(id) {
  const entry = photos[id];
  return entry ? { url: assets + entry[0] + '.webp', credit: entry[1] } : null;
}

export const spacecraftSpanMeters = id => meters[id] ?? null;

export function spacecraftRadius(id, trueScale, parentRadius) {
  if (trueScale) return (meters[id] ?? 10) / 2 / 149597870700;
  return parentRadius ? Math.min(0.006, parentRadius * 0.072) : 0.007;
}

export function isRockyCloseup(body) {
  return body.layer === 'Asteroids' || body.layer === 'Comets';
}

function normalizeModel(scene, fit) {
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(scene, true);
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const span = bounds.getSize(new THREE.Vector3());
  if (fit === 'body') sphere.radius = Math.max(span.x, span.y, span.z) / 2;
  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) throw new Error('Empty model');
  const normalized = new THREE.Group();
  normalized.add(scene);
  normalized.scale.setScalar(1 / sphere.radius);
  normalized.position.copy(sphere.center).multiplyScalar(-1 / sphere.radius);
  return normalized;
}

// Entries in the local archive point to self-contained, independently decodable GLBs.
// A server without range support returns the whole file once.
const packs=new Map();
async function packedModel(url) {
  const [file, range]=url.split('#');
  const [first,last]=range.split('-').map(Number);
  let bytes=packs.get(file);
  if(!bytes){
    const response=await fetch(file,{headers:{Range:'bytes='+range}});
    if(!response.ok) throw Error('Model archive unavailable');
    bytes=await response.arrayBuffer();
    if(response.status===206){
      if(bytes.byteLength!==last-first+1) throw Error('Incomplete model');
      return (await loader.parseAsync(bytes,'')).scene;
    }
    packs.set(file,bytes);
  }
  return (await loader.parseAsync(bytes.slice(first,last+1),'')).scene;
}

export async function loadArchiveModel(url, fit = 'sphere') {
  try {
    const source = url.includes('.bin#') ? await packedModel(url) : url.endsWith('.obj') ? await new OBJLoader().loadAsync(url) : (await loader.loadAsync(url)).scene;
    source.traverse(node=>{
      if (!node.isMesh) return;
      if (!node.geometry.attributes.normal) node.geometry.computeVertexNormals();
      // Preserve oblique surface detail without adding a second material pass.
      for (const material of [].concat(node.material)) {
        if (material?.map) material.map.anisotropy = 2;
      }
    });
    return normalizeModel(source, fit);
  } catch {
    return null;
  }
}

function normalizedModel(slug) {
  if (!cache.has(slug)) {
    cache.set(slug, loadArchiveModel(assets + slug + '.glb').then(model => {
      if (!model) cache.delete(slug);
      return model;
    }));
  }
  return cache.get(slug);
}

function RockyModel({ id, color }) {
  const geometry = useMemo(() => {
    const rock = new THREE.IcosahedronGeometry(1, 4);
    const vertices = rock.attributes.position;
    const phase = [...id].reduce((sum, char) => sum * 1.73 + char.charCodeAt(0), 0) % (2 * Math.PI);
    const shape = id === 'Apophis' ? [1,.47,.5] : id === 'Halley' ? [1, 0.57, 0.55] : id === '67P' ? [1, 0.66, 0.71] : [0.91, 0.72, 0.78];
    for (let index = 0; index < vertices.count; index++) {
      const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index);
      const roughness = 0.94 + 0.085 * Math.sin(x * 7 + y * 3 + phase) * Math.cos(z * 6 - y * 4)
        + 0.045 * Math.cos((x + y - z) * 13);
      const neck = id === 'Apophis' ? 1-.23*Math.exp(-14*(x-.2)**2) : id === '67P' ? 1 - 0.27 * Math.exp(-20 * x * x) : 1;
      vertices.setXYZ(index, x * shape[0] * roughness, y * shape[1] * roughness * neck,
        z * shape[2] * roughness * neck);
    }
    rock.computeVertexNormals();
    return rock;
  }, [id]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}>
    <meshStandardMaterial color={color} roughness={0.94} />
  </mesh>;
}

function SpacecraftSchematic({ id }) {
  const antenna = id === 'New Horizons' || id.startsWith('Pioneer');
  return <group rotation={[0.22, 0.45, 0.16]}>
    <mesh>
      <boxGeometry args={[0.62, 0.48, 0.52]} />
      <meshStandardMaterial color="#c4a15d" roughness={0.5} metalness={0.4} />
    </mesh>
    {antenna ? <mesh position={[0, 0.3, 0]} rotation={[0, 0, 0.1]}>
      <sphereGeometry args={[0.7, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.2]} />
      <meshStandardMaterial color="#e1e4e6" roughness={0.65} side={THREE.DoubleSide} />
    </mesh> : [-1, 1].map(side => <group key={side} position={[side * 0.65, 0, 0]}>
      <mesh><boxGeometry args={[0.68, 0.04, 0.48]} /><meshStandardMaterial color="#2e4778" roughness={0.45} /></mesh>
      {[-0.21, 0, 0.21].map(x => <mesh key={x} position={[x, 0, 0]}>
        <boxGeometry args={[0.014, 0.044, 0.48]} /><meshStandardMaterial color="#a1afbf" />
      </mesh>)}
    </group>)}
    <mesh position={[0.08, -0.29, 0]}><cylinderGeometry args={[0.09, 0.14, 0.16, 10]} /><meshStandardMaterial color="#747d8e" /></mesh>
  </group>;
}

export function CloseupModel({ id, type, color = '#90877d' }) {
  const slug = modelSource(id);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!slug) return;
    let current = true;
    normalizedModel(slug).then(object => {
      if (current && object) setLoaded({ slug, object: object.clone(true) });
    });
    return () => { current = false; };
  }, [slug]);
  if (loaded && loaded.slug === slug) return <primitive object={loaded.object} name="source-model" />;
  return type === 'spacecraft' ? <SpacecraftSchematic id={id} /> : <RockyModel id={id} color={color} />;
}
