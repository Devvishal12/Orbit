import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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

function normalizedModel(slug, type) {
  if (!cache.has(slug)) {
    cache.set(slug, loadArchiveModel(assets + slug + '.glb').then(model => {
      if (!model) cache.delete(slug);
      else {
        // Standalone fallbacks have their own cache, separate from the flight archive.
        const finish = type === 'rock' ? rockFinish : spacecraftFinish;
        model.traverse(node => {
          if (node.isMesh) for (const material of [].concat(node.material)) finish(material,node);
        });
      }
      return model;
    }));
  }
  return cache.get(slug);
}

// One small, mipmapped grain source shared by every surface. It is sampled in
// object space so rotation never makes the detail slide across the mesh.
let grain;
function mineralGrain() {
  if (grain) return grain;
  const data = new Uint8Array(128 * 128);
  let seed = 1977;
  for (let i=0; i<data.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  grain = new THREE.DataTexture(data,128,128,THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  return grain;
}

const grainCode = /* glsl */ `
  varying vec3 detailPosition;
  varying vec3 detailAxis;
  uniform sampler2D grit;
  float textureGrain(vec3 p) {
    vec3 w=detailAxis*detailAxis;
    w/=max(.0001,w.x+w.y+w.z);
    return dot(w,vec3(texture2D(grit,p.yz).r,texture2D(grit,p.zx).r,texture2D(grit,p.xy).r))-.5;
  }
`;

// Add micro-relief only on materials that lack a surveyed normal map.
function relief(material, geometry, foil) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const bounds = geometry.boundingSphere;
  material.customProgramCacheKey = () => foil ? 'orbit-foil' : 'orbit-regolith';
  material.onBeforeCompile = shader => {
    shader.uniforms.grit = { value:mineralGrain() };
    shader.uniforms.region = { value:new THREE.Vector4(...bounds.center.toArray(),1/Math.max(bounds.radius,1e-12)) };
    shader.vertexShader = 'varying vec3 detailPosition,detailAxis; uniform vec4 region;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      detailPosition=(position-region.xyz)*region.w;
      detailAxis=normal;`);
    shader.fragmentShader = grainCode + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float coarse=textureGrain(detailPosition*.16);
      float fine=textureGrain(detailPosition*1.8);
      float micro=${foil ? 'abs(coarse)*.72+fine*.18' : 'coarse*.45+fine*.55'};
      #if !defined(USE_NORMALMAP) && !defined(USE_BUMPMAP)
        vec3 across=normalize(dFdx(-vViewPosition)), upSlope=normalize(dFdy(-vViewPosition));
        vec3 slope=across*dFdx(micro)+upSlope*dFdy(micro);
        normal=normalize(normal-slope*${foil ? '1.15' : '.80'});
      #endif
      diffuseColor.rgb*=1.+${foil ? '.29*micro' : '.28*coarse+.40*micro'};
    `);
  };
}

export function rockFinish(material, mesh) {
  if (!material.isMeshStandardMaterial) return;
  // Position-only GLBs default to flat shading, even after we compute normals.
  // At kilometre scales (in AU) the fragment derivative cross product can underflow.
  if (mesh.geometry.attributes.normal) material.flatShading = false;
  material.metalness = .035;
  material.roughness = .96;
  relief(material,mesh.geometry,false);
}

export function spacecraftFinish(material, mesh) {
  if (!material.isMeshStandardMaterial || material.transparent || material.metalnessMap) return;
  const name = material.name.toLowerCase();
  const c = material.color;
  const cell = /solar.?face|solar.?array|solar.?panel|photovoltaic|pv.?cell/.test(name);
  const foil = /foil|blanket|krinkle|thermal.?wrap|\bmli\b/.test(name);
  const gold = /gold|bronze/.test(name) || (!material.map && c.r>.3 && c.r>1.46*c.g && c.g>1.7*c.b);
  const metal = /alumin|metal|silver|titanium|chrome|steel|gunmetal|truss/.test(name);
  if (cell) {
    material.metalness=.24;
    material.roughness=.23;
    if (!material.map) material.color.multiply(new THREE.Color(.58,.76,1));
  } else if (gold || foil || metal) {
    material.metalness=gold ? .64 : .48;
    material.roughness=foil ? .36 : .30;
    if (foil && !material.normalMap) relief(material,mesh.geometry,true);
  } else if (!material.map && !/paint|black|glass|rubber|cloth|carbon/.test(name)) {
    // Unlabelled hardware retains the source colour and a satin finish.
    material.metalness = Math.max(material.metalness,.12);
    material.roughness = Math.min(material.roughness,.65);
  }
}

function RockyModel({ id, color }) {
  const geometry = useMemo(() => {
    const shell = new THREE.IcosahedronGeometry(1, 19);
    shell.deleteAttribute('uv');
    shell.deleteAttribute('normal');
    const rock = mergeVertices(shell);
    shell.dispose();
    const vertices = rock.attributes.position;
    const phase = [...id].reduce((sum, char) => sum * 1.73 + char.charCodeAt(0), 0) % (2 * Math.PI);
    const shape = id === 'Apophis' ? [1,.47,.5] : id === 'Halley' ? [1, 0.57, 0.55] : id === '67P' ? [1, 0.66, 0.71] : [0.91, 0.72, 0.78];
    // Deterministic bowls, raised rims and ridges for illustrative bodies only.
    const craters = Array.from({length: 15}, (_,i) => {
      const h = ((i+.5)/15)*2-1;
      const r = Math.sqrt(1-h*h), a = phase+i*2.399963;
      return [r*Math.cos(a),h,r*Math.sin(a),.09+.15*((i*7)%15)/14];
    });
    // Broad bumps with no repeating latitudes or parallel ridges.
    const blocks = Array.from({length:60}, (_, i) => {
      const h = 2*(i+.5)/60-1, r = Math.sqrt(1-h*h), a = phase+i*2.399963;
      return [r*Math.cos(a),h,r*Math.sin(a),.036*Math.sin(i*451.7+phase)];
    });
    for (let index = 0; index < vertices.count; index++) {
      const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index);
      let roughness = .94 + .066*Math.sin(4*x+phase)*Math.cos(3*z-2*y)
        + .014*Math.sin((x*y+z)*11+phase)*Math.cos((z*y-x)*12);
      for (const [a,b,c,lift] of blocks) {
        const w = Math.max(0, (x*a+y*b+z*c-.93)/.07);
        roughness += lift*w*w;
      }
      const neck = id === 'Apophis' ? 1-.23*Math.exp(-14*(x-.2)**2) : id === '67P' ? 1 - 0.27 * Math.exp(-20 * x * x) : 1;
      let surface = roughness;
      for (const [a,b,c,r] of craters) {
        const d2 = ((x-a)**2+(y-b)**2+(z-c)**2)/(r*r);
        if (d2 > 2) continue;
        surface += r*(.067*Math.exp(-9*(d2-1)**2)-.36*Math.max(0,1-d2)**2);
      }
      vertices.setXYZ(index, x*shape[0]*surface, y*shape[1]*surface*neck, z*shape[2]*surface*neck);
    }
    rock.computeVertexNormals();
    return rock;
  }, [id]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const finish = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({color});
    if (id === 'Halley') material.color.multiplyScalar(.29);
    rockFinish(material,{geometry});
    return material;
  },[geometry,color,id]);
  useEffect(() => () => finish.dispose(),[finish]);
  return <mesh geometry={geometry} material={finish}/>;
}

function SpacecraftSchematic({ id }) {
  const antenna = id === 'New Horizons' || id.startsWith('Pioneer');
  return <group rotation={[0.22, 0.45, 0.16]}>
    <mesh>
      <boxGeometry args={[0.62, 0.48, 0.52]} />
      <meshStandardMaterial color="#daa554" roughness={.37} metalness={.58} />
    </mesh>
    {antenna ? <mesh position={[0, 0.3, 0]} rotation={[0, 0, 0.1]}>
      <sphereGeometry args={[0.7, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.2]} />
      <meshStandardMaterial color="#e1e4e6" roughness={0.65} side={THREE.DoubleSide} />
    </mesh> : [-1, 1].map(side => <group key={side} position={[side * 0.65, 0, 0]}>
      <mesh><boxGeometry args={[0.68, 0.04, 0.48]} /><meshStandardMaterial color="#243b6d" roughness={.24} metalness={.28} /></mesh>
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
    normalizedModel(slug,type).then(object => {
      if (current && object) setLoaded({ slug, object: object.clone(true) });
    });
    return () => { current = false; };
  }, [slug,type]);
  if (loaded && loaded.slug === slug) return <primitive object={loaded.object} name="source-model" />;
  return type === 'spacecraft' ? <SpacecraftSchematic id={id} /> : <RockyModel id={id} color={color} />;
}
