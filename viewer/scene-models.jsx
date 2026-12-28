import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import { loadArchiveModel, rockFinish, spacecraftFinish } from './closeup-model.jsx';

const empty = [];
let catalogRequest;
const requests = new Map();
const pending = [];
let loading = 0;

const aliases = {
  '67P': ['67P/Churyumov–Gerasimenko'],
  Moon: ['Moon (lunar imagery)'],
  'Voyager 1': ['Voyager', 'Voyager Probe (A)'],
  'Voyager 2': ['Voyager', 'Voyager Probe (A)'],
  'Cassini–Huygens': ['Cassini-Huygens (B)', 'Cassini'],
  'Perseverance and Ingenuity': ['Mars 2020 Perseverance Rover'],
  Perseverance: ['Mars 2020 Perseverance Rover'],
  ISS: ['International Space Station', 'International Space Station (ISS) (B)'],
  Tiangong: ['Tiangong Space Station'],
  'Parker Solar Probe': ['Parker Solar Probe'],
  'Pioneer 11': ['Pioneer 10'],
  'sat-27424': ['Aqua (A)'],
  'sat-37849': ['Suomi NPP'],
  'sat-25994': ['Terra'],
  'sat-39084': ['Landsat 8'],
  'sat-25544': ['International Space Station'],
  Mars: ['Mars', 'Planet Mars'],
  MAVEN: ['Mars Atmosphere and Volatile EvolutioN (MAVEN) (A)'],
  MESSENGER: ['MErcury Surface, Space ENvironment, GEochemistry, and Ranging (MESSENGER)'],
  'Viking 1': ['Viking Lander'],
  'NOAA 20': ['JPSS-1', 'NOAA-20'],
};

export function useSceneCatalog() {
  const [catalog, setCatalog] = useState(empty);
  useEffect(() => {
    let active = true;
    catalogRequest ??= fetch('./assets/nasa-library/catalog.json').then(response => {
      if (!response.ok) throw new Error('Model catalog unavailable');
      return response.json();
    }).catch(() => {
      catalogRequest = null;
      return empty;
    });
    catalogRequest.then(items => { if (active) setCatalog(items); });
    return () => { active = false; };
  }, []);
  return catalog;
}

const lookups = new WeakMap();
export function sceneModelFor(catalog, id, name = id, category) {
  if (!catalog?.length || !id || id.startsWith('belt-')) return null;
  let cache = lookups.get(catalog);
  if (!cache) lookups.set(catalog, cache = new Map());
  const key = [id, name, category].join('|');
  if (!cache.has(key)) cache.set(key, findModel(catalog, id, name, category));
  return cache.get(key);
}

function findModel(catalog, id, name, category) {
  const names = [...(aliases[id] ?? []), ...(aliases[name] ?? []), name, id].filter(Boolean);
  const candidates = category ? catalog.filter(item => item.category === category) : catalog;
  for (const value of names) {
    const exact = candidates.find(item => item.name.toLowerCase() === value.toLowerCase());
    if (exact) return exact;
  }
  return candidates.find(item => names.some(value =>
    item.name.toLowerCase().startsWith(value.toLowerCase() + ' ('))) ?? null;
}

function drain() {
  while (loading < 3 && pending.length) {
    const next = pending.shift();
    loading++;
    loadArchiveModel(next.url, next.fit).then(next.resolve).finally(() => { loading--; drain(); });
  }
}

function requestModel(url, fit, priority) {
  const key = fit + ':' + url;
  if (!requests.has(key)) {
    const request = new Promise(resolve => {
      const item = { url, fit, resolve };
      if (priority) pending.unshift(item);
      else pending.push(item);
      drain();
    });
    requests.set(key, request);
    request.then(model=>{ if(!model)requests.delete(key); });
  }
  return requests.get(key);
}

// A distant object keeps its light map marker until its real mesh would be visible.
export function SceneSourceModel({ entry, radius, force = false, enabled = true, fit = 'body',
  modelScale = 1, onReady, decorateMaterial, children }) {
  const anchor = useRef(null);
  const point = useMemo(() => new Vector3(), []);
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const { size } = useThree();
  const url = entry?.url;
  const finish = decorateMaterial ?? (entry?.category === 'Spacecraft' ? spacecraftFinish :
    entry?.category === 'Asteroid' || entry?.category === 'Comet' ? rockFinish : null);
  const object = enabled && (near || force) && loaded?.url === url ? loaded?.object : null;
  const [failed,setFailed]=useState(null);
  useFrame(({ camera }) => {
    if (!url || !enabled || !anchor.current || force) return;
    for (let node = anchor.current; node; node = node.parent) if (!node.visible) return;
    anchor.current.getWorldPosition(point);
    const distance = point.distanceTo(camera.position);
    const pixels = radius * size.height / (Math.max(distance, 1e-20) * Math.tan(MathUtils.degToRad(camera.fov / 2)));
    if (near) {
      if (pixels < 7) setNear(false);
      return;
    }
    if (pixels < 16) return;
    point.project(camera);
    if (Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1 && point.z > -1 && point.z < 1) setNear(true);
  });
  useEffect(() => {
    if (!url || !enabled || (!near && !force)) return;
    let active = true;
    requestModel(url, fit, force).then(model => {
      if (!active) return;
      if(model)setLoaded({ url, object: model.clone(true) });
      else setFailed(url);
    });
    return () => { active = false; };
  }, [url, near, enabled, force, fit]);
  useEffect(() => {
    if (!object || !finish) return;
    const originals = [];
    object.traverse(mesh => {
      if (!mesh.isMesh) return;
      const original = mesh.material;
      const materials = (Array.isArray(original) ? original : [original]).map(source => {
        const material = source.clone();
        finish(material,mesh);
        return material;
      });
      mesh.material = Array.isArray(original) ? materials : materials[0];
      originals.push({ mesh, original, materials });
    });
    return () => originals.forEach(({ mesh, original, materials }) => {
      mesh.material = original;
      materials.forEach(material => material.dispose());
    });
  }, [object, finish]);
  useEffect(() => { onReady?.(Boolean(object)); }, [object, onReady]);
  const pending=Boolean(enabled&&url&&force&&failed!==url);
  return <group ref={anchor}>
    {object ? <group scale={modelScale}><primitive object={object} /></group> : pending ? <mesh><icosahedronGeometry args={[.15,1]}/><meshBasicMaterial color="#e9bc87"/></mesh> : children}
  </group>;
}
