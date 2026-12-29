import { DirectorPanel, ShotEffects, Thrusters, directShot, newShot, skyAdaptation } from './director.jsx';
import { PhotoMode } from './photo-mode.jsx';
import { WorldActivity, highlightView, highlights } from './active-worlds.jsx';
import { CometPlumes, encounters, orbitPole } from './comet-plumes.jsx';
import {StoryView,StoryPanel,startStory} from './stories.jsx';
import {DeepPanel,DeepView,deepStart} from './deep.jsx';
import { NatureView,NaturePanel,natureStart } from './nature.jsx';
import { MissionDesk } from './mission-desk.jsx';
import { moonAttitude, rotationNote } from './moon-attitude.mjs';
import { lightningWorlds, weatherState, updateWeather } from './planet-weather.mjs';
import { ringBoundsKm, solarMeter, eclipseState, globeFragment, atmosphereFragment, ringFragment, surfaceEffectVertex, solarSurfaceFragment, coronaFragment } from './observatory-lighting.mjs';
import { alignOrbitTrack, orbitTrackGeometry, historyGeometry, syncTrail } from './orbit-track.mjs';
import { SceneSourceModel, sceneModelFor, useSceneCatalog } from './scene-models.jsx';
import { NasaModelLibrary } from './nasa-library.jsx';
import { createTrackingFrame, flyToTarget, startTargetFlight, trackTarget } from './target-tracking.mjs';
import { VoyagerLabels, voyagers } from './heliosphere.jsx';
import { simulationRate, TimeArc } from './time-arc.jsx';
import { CosmicLabels, CosmicScene, DistantStars, OutlookCard, outlookSteps } from './cosmic-outlook.jsx';
import { constellationAim, ConstellationBoundaries, ConstellationLabels, Constellations, missions, positionOnMission, Spacecraft } from './scene-overlays.jsx';
import { EarthOrbiters } from './earth-orbiters.jsx';
import { earthSatellites, loadEarthSatellite } from './earth-satellites.mjs';
import { ConstellationDetails, ExploreCatalog, lightingModes, SatelliteDetails, SizeComparison, SpacecraftDetails, SurfaceSettings } from './viewer-tools.jsx';
import { useEarthImagery } from './surface-map.jsx';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { catalogMoon, catalogEpoch, catalogWindow, loadCatalogOrbit, catalogState, catalogVector, catalogOrbitPath } from './catalog-moon.mjs';
import { moonsByPlanet } from '../ORBIT/moons.js';
import { bodies as atlasBodies } from '../ORBIT/data.js';
import { MapTimeOptions, ObjectBrowser, tourPlanets } from './map-controls.jsx';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { au, bodies, day, distancesAt, ephemerisAt, j2000, julianDate, measureDistance, orbitSamples, orientations, orbitalTangent, observerAxes, heliocentricPosition } from './ephemeris.mjs';
import { asteroidBelt, beltPosition, catalogMissions, catalogPosition, CELESTIAL_REGISTRY, missionById, registerBeltAsteroid, satelliteCatalogId, satellitesById } from './celestial-registry.mjs';
import { InspectorData, paintTelemetry } from './inspector.jsx';
import { Horizon, initialTelescope, observationRotation, surfaceCamera, surfaceFrame, TelescopeControls, TelescopeHud, zoomTelescope, skyTime, skyOffsets, skyMoonAttitude, radii, updateSky } from './telescope.jsx';
import { loadArchiveModel, CloseupModel, isRockyCloseup, spacecraftRadius, spacecraftSpanMeters } from './closeup-model.jsx';
import { StudioCamera, FlightPanel, makeStudio } from './studio.jsx';
import { Tracking } from './tracking.jsx';
import { Replay } from './replay.jsx';

// All WebGL cameras in this viewer use a far plane of at most 1,000.
// In AU, Three's default 1 + clip.w rounds a nearby spacecraft (or a comet
// and its coma) into one depth bin. Use ~1.5 m as the log knee instead.
// log2(1 + 1000 * 1e11) < 48. Use the same encoding for built-in materials,
// orbit lines and custom shaders so their occlusion agrees in a single pass.
const chunks = THREE.ShaderChunk;
if (chunks.logdepthbuf_vertex.includes('1.0 + gl_Position.w') && chunks.logdepthbuf_fragment.includes('logDepthBufFC * 0.5')) {
  chunks.logdepthbuf_vertex = chunks.logdepthbuf_vertex.replace('1.0 + gl_Position.w', '1.0 + 1.0e11 * gl_Position.w');
  chunks.logdepthbuf_fragment = chunks.logdepthbuf_fragment.replace('logDepthBufFC * 0.5', '(1.0 / 48.0)');
}

const atlasIds = new Set(atlasBodies.map(body => body.id));
const layersDefault = { Planets: true, 'Dwarf Planets': true, 'Major Moons': true, Asteroids: true, Comets: true, Constellations: false, 'Constellation boundaries': false, Spacecraft: true, Trails: true, Orbits: true, Labels: true, Icons: true, 'Earth Orbiters': true, Heliosphere: true, 'Oort Cloud': true, 'Gentle Star Drift': true };
const startDate = Date.UTC(1900, 0, 1);
const endDate = Date.UTC(2100, 11, 31, 23, 59, 59);
const clampDate = time => Math.min(endDate, Math.max(startDate, time));
const overview = new THREE.Vector3(-15, 33, -21);
const skyOverview = overview.clone().multiplyScalar(2.25);

function surveyDistance(aspect, inner = false) {
  return Math.min(220, (inner ? 5.6 : 78) * Math.max(1, 1.13/aspect));
}

const zero = new THREE.Vector3();
const inspectionTurnSeconds = 48;
function siderealAngle(id, jd) {
  // IAU Earth Rotation Angle in the fixed J2000 basis. UTC approximates UT1.
  // The generic pole phase uses a different zero meridian for Earth.
  if (id === 'Earth') return ((.779057273264 + 1.00273781191135448*(jd-j2000)) % 1)*2*Math.PI;
  const { hours, phase } = orientations[id];
  // Retrograde poles already point in the opposite direction.
  return phase + ((jd - j2000) * 24 / Math.abs(hours) % 1) * Math.PI * 2;
}
const globeDetails = { Earth: { atmosphere: '#6eb4ff' }, Venus: { atmosphere: '#edbb76' }, Mars: { atmosphere: '#d88363' }, Uranus: { atmosphere: '#75dbe8' }, Neptune: { atmosphere: '#5979ff' } };
const textureNames = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const textureIds = new Set(textureNames);
const telescopeWorlds = bodies.filter(body => body.id !== 'Sun');
const telescopeMoons = Object.entries(moonsByPlanet).flatMap(([parent, rows]) =>
  rows.map(([name, designation], index) => ({ id: name || designation, name: name || designation, designation, parent, index }))
    .filter(row => row.id && !telescopeWorlds.some(body => body.id === row.id)));
const gasGiants = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune']);
const cloudJets = { Jupiter:1, Saturn:2, Uranus:3, Neptune:4 };
const effects = {
  aurora:'Polar auroras', winds:'Giant planet winds', shine:'Reflected planet light',
  plumes:'Volcanoes & ice jets', lightning:'Cloud lightning', dust:'Mars dust storms', rings:'Planetary rings',
};
const overviewSphere = new THREE.SphereGeometry(1, 28, 20);
const detailSphere = new THREE.SphereGeometry(1, 48, 48);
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
      if (cloudJets[name]) texture.wrapS = THREE.RepeatWrapping;
      return [name, texture];
    }));
  }).catch(() => {
    atlasRequest = null;
    return {};
  });
  return atlasRequest;
}

// Reuse the same NASA 360° composite as the 3D library. Extract the map once,
// and retain the atlas preview if the archive is unavailable.
async function solarMap(url) {
  const globe = await loadArchiveModel(url);
  let texture;
  globe?.traverse(node => {
    if (!node.isMesh) return;
    texture ??= node.material.map;
    node.geometry.dispose();
    node.material.dispose();
  });
  if (!texture) throw new Error('Solar map unavailable');
  return texture;
}

// Solar System Scope 8K maps downsampled to 2560/3072px, CC BY 4.0.
// Inclusive byte ranges in closeups-v1.bin. Keep the regular maps for small devices.
const closeupRanges = {
  Mercury: [0, 508381], Venus: [508382, 893477], Mars: [893478, 1413663],
  Jupiter: [1413664, 1650087], Saturn: [1650088, 1715811],
};
let fullCloseups;
async function closeupMap(id) {
  const [first, last] = closeupRanges[id];
  let image;
  if (!fullCloseups) {
    const response = await fetch('./assets/planet-textures/closeups-v1.bin', {
      headers: { Range: 'bytes=' + first + '-' + last },
    });
    if (!response.ok) throw Error('Close-up unavailable');
    const blob = await response.blob();
    if (response.status === 206) image = blob.slice(0, blob.size, 'image/webp');
    else fullCloseups = blob;
  }
  image ??= fullCloseups.slice(first, last + 1, 'image/webp');
  if (image.size !== last - first + 1) throw Error('Incomplete surface');
  const url = URL.createObjectURL(image);
  try { return await new THREE.TextureLoader().loadAsync(url); }
  finally { URL.revokeObjectURL(url); }
}

// The main view, comparison and telescope can share a texture. Evict only
// unused entries so changing one selection cannot dispose another view's map.
function trimSurfaces() {
  for (const [key, entry] of surfaceTextures) {
    if (surfaceTextures.size <= 2) break;
    if (entry.users) continue;
    surfaceTextures.delete(key);
    entry.task.then(texture => texture?.dispose());
  }
}

function usePlanetSurfaces(id, highDefinition, solarModel, largeMaps = true) {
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
    if (!highDefinition || !textureIds.has(id) || (id === 'Sun' && !solarModel)) return;
    let active = true;
    let cancelUpload, entry;
    const launch = setTimeout(() => {
      const large = largeMaps && closeupRanges[id] && gl.capabilities.maxTextureSize >= 3072
        && !navigator.connection?.saveData && (navigator.deviceMemory ?? 4) >= 4
        && (navigator.hardwareConcurrency ?? 4) >= 4;
      const key = large ? id + ':large' : id;
      entry = surfaceTextures.get(key);
      if (!entry) {
        const regular = () => new THREE.TextureLoader().loadAsync('./assets/planet-textures/' + id.toLowerCase() + '.webp');
        const request = id === 'Sun' ? solarMap(solarModel)
          : large ? closeupMap(id).catch(regular) : regular();
        const task = request.then(texture => {
          texture.colorSpace = THREE.SRGBColorSpace;
          if (cloudJets[id]) texture.wrapS = THREE.RepeatWrapping;
          texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy() || 1);
          return texture;
        }).catch(() => {
          if (surfaceTextures.get(key) === entry) surfaceTextures.delete(key);
          return null;
        });
        entry = { task, users: 0 };
      }
      entry.users++;
      surfaceTextures.delete(key);
      surfaceTextures.set(key, entry);
      trimSurfaces();
      entry.task.then(texture => {
        if (!active || !texture) return;
        const apply = () => {
          if (!active) return;
          gl.initTexture(texture);
          setLoaded({ [id]: texture });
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
      if (entry) { entry.users--; trimSurfaces(); }
    };
  }, [id, highDefinition, gl, solarModel, largeMaps]);
  return {
    previews,
    details: highDefinition && loaded?.[id] ? loaded : {},
    retained: id == null && highDefinition ? loaded?.Venus : null,
  };
}

// The viewer uses one scene unit per AU. This is only an axis rotation
// from the ephemeris frame to Three.js, including for spacecraft and tails.
function spaceVector([x, y, z]) {
  return new THREE.Vector3(x, z, -y);
}
const radius = body => body.radius / au;

const bodiesById = Object.fromEntries(bodies.map(body => [body.id, body]));
const studioRadii = Object.fromEntries(bodies.map(body => [body.id, radius(body)]));
const up = new THREE.Vector3(0, 1, 0);
const tilts = Object.fromEntries(Object.entries(orientations).map(([id, { pole }]) =>
  [id, new THREE.Quaternion().setFromUnitVectors(up, spaceVector(pole).normalize())]));
const ringSizes = Object.fromEntries(Object.entries(ringBoundsKm).map(([id,bounds]) =>
  [id,bounds.map(km=>km/bodiesById[id].radius)]));

function toMoonVector(body, point, moonScale) {
  // Change the parent-relative display offset only. Keep the physical vectors
  // intact for distances, signal times, telescope observations and speed.
  const vector = spaceVector(point);
  if (moonScale === 1) return vector;
  // Some minor catalog moons orbit inside two planetary radii.
  const clearance = radius(bodiesById[body.parent]) + radius(body);
  const distance = vector.length();
  return vector.setLength(Math.min(distance, Math.max(clearance, distance * moonScale)));
}

function Background({ select, date, selected }) {
  const belt = useRef();

  const pickPoint = useMemo(() => new THREE.Vector3(), []);
  const height = useThree(state => state.size.height);
  function pickInstance(raycaster, hits) {
    const mesh = belt.current;
    if (!mesh?.parent.visible) return;
    const matrices = mesh.instanceMatrix.array;
    const ray = raycaster.ray;
    const tolerance = Math.tan(THREE.MathUtils.degToRad(raycaster.camera.fov / 2)) * 9 / Math.max(1, height);
    let best = tolerance * tolerance, chosen = -1, depth = 0;
    for (let index = 0; index < mesh.count; index++) {
      const start = index * 16;
      if (matrices[start] === 0) continue;
      pickPoint.fromArray(matrices, start + 12).applyMatrix4(mesh.matrixWorld).sub(ray.origin);
      const distance = pickPoint.dot(ray.direction);
      if (distance <= 0 || distance < raycaster.near || distance > raycaster.far) continue;
      const error = pickPoint.addScaledVector(ray.direction, -distance).lengthSq() / (distance * distance);
      if (error < best) { best = error; chosen = index; depth = distance; }
    }
    if (chosen >= 0) hits.push({ distance: depth, point: ray.at(depth, new THREE.Vector3()), object: mesh, instanceId: chosen });
  }
  const last = useRef({});
  useFrame(() => {
    if (!belt.current?.parent.visible) return;
    const time = +date.current;
    const bucket = Math.floor(time / 60000);
    const prior = last.current;
    if (bucket === prior.bucket && prior.selected === selected) return;
    last.current = { bucket, selected };
    // Same transform as spaceVector(beltPosition(...)), written in place.
    const transforms = belt.current.instanceMatrix.array;
    const hidden = selected?.startsWith('belt-') ? Number(selected.slice(5)) : -1;
    const days = time / day;
    for (let i=0; i<asteroidBelt.length; i++) {
      const b = asteroidBelt[i], j = i*16;
      const a = b.angle + (days % b.period)*2*Math.PI/b.period;
      transforms[j] = transforms[j+5] = transforms[j+10] = hidden === i ? 0 : .003*b.size;
      transforms[j+12] = Math.cos(a)*b.radius;
      transforms[j+13] = b.height;
      transforms[j+14] = -Math.sin(a)*b.radius;
      transforms[j+15] = 1;
    }
    belt.current.instanceMatrix.needsUpdate = true;
    if (!belt.current.boundingSphere) belt.current.computeBoundingSphere();
  });
  return (
    <group name="asteroids">
      <instancedMesh ref={belt} args={[undefined, undefined, asteroidBelt.length]} raycast={pickInstance}
        onClick={event => {
          if (!belt.current.parent.visible || event.instanceId == null) return;
          event.stopPropagation();
          select(registerBeltAsteroid(event.instanceId).id);
        }}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#766b64" />
      </instancedMesh>
    </group>
  );
}

function IceGrains({size}) {
  // A sparse illustration of differential orbital motion, not individual Cassini detections.
  const points=useMemo(()=>{
    const xyz=[];
    for(let i=0;i<4200;i++){
      const km=74491+((i*.61803398875)%1)*62279;
      if((km>91975&&km<117570)||(km>=122050&&Math.abs(km-133584)>161&&Math.abs(km-136505)>21)){
        const a=i*2.399963;
        xyz.push(Math.cos(a)*km/bodiesById.Saturn.radius,.0004*Math.sin(i),Math.sin(a)*km/bodiesById.Saturn.radius);
      }
    }
    return new Float32Array(xyz);
  },[]);
  const uniforms=useMemo(()=>({elapsed:{value:0}}),[]);
  useFrame((_,dt)=>{if(!reducedSpaceMotion.matches)uniforms.elapsed.value+=Math.min(dt,.1)});
  return <points scale={size} raycast={()=>null}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[points,3]}/></bufferGeometry>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms} vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float elapsed;
      void main(){
        float a=.24*elapsed/pow(length(position),1.5);
        vec3 p=position;
        p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.35;
        #include <logdepthbuf_vertex>
      }`} fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(1.,.94,.82,.33);
      }`}/>
  </points>;
}
const reducedSpaceMotion=matchMedia('(prefers-reduced-motion: reduce)');
// Nest thin prominence arches in a few groups instead of evenly spaced spikes.
// Approximate UV centroids of active regions on the 30 Dec 2011 STEREO/SDO
// composite. Heights and timing are illustrative. Bake all arcs into one draw.
let prominenceGeometry;
function buildProminences() {
  const xyz = [], uv = [], indices = [];
  const regions = [[.019,.44],[.145,.42],[.226,.62],[.278,.63],[.32,.447],
    [.414,.604],[.55,.45],[.636,.632],[.707,.607],[.84,.389]];
  for (const [i,[u,v]] of regions.entries()) {
    for (let strand=0;strand<4;strand++) {
      const base = xyz.length/3;
      const halfWidth = .058 + .022*Math.sin(i*3.3) - .006*strand;
      const height = (.088+.034*Math.cos(i*1.92))*(1-.153*strand);
      for (let step=0;step<=32;step++) {
        const t=step/32, angle=t*Math.PI;
        const lon=2*Math.PI*u+halfWidth*Math.cos(angle);
        const lat=Math.PI*(.5-v)+.007*(strand-1.5)+.028*Math.sin(i)*Math.cos(angle);
        for (const side of [-1,1]) {
          const r=.996+(height+.004*side)*Math.sin(angle);
          xyz.push(-r*Math.cos(lon)*Math.cos(lat), r*Math.sin(lat), r*Math.sin(lon)*Math.cos(lat));
          uv.push(t,side,i*2.23+.2*strand);
        }
        if (step) {
          const k=base+step*2;
          indices.push(k-2,k-1,k,k,k-1,k+1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('arc',new THREE.Float32BufferAttribute(uv,3));
  geometry.setIndex(indices);
  return geometry;
}

function SolarLoops({size}) {
  const surface=useRef();
  const uniforms=useMemo(()=>({phase:{value:0}}),[]);
  useFrame((_,dt)=>{
    if (surface.current && !reducedSpaceMotion.matches)
      surface.current.uniforms.phase.value += Math.min(dt,.1);
  });
  return <mesh scale={size} geometry={prominenceGeometry ??= buildProminences()} raycast={()=>null}>
    <shaderMaterial ref={surface} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide}
      forceSinglePass blending={THREE.AdditiveBlending}
      vertexShader={`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float phase;
        attribute vec3 arc;
        varying vec3 stream;
        void main(){
          stream=arc;
          float lift=1.+.008*sin(phase*.58+arc.z)*sin(arc.x*3.141593);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position*lift,1.);
          #include <logdepthbuf_vertex>
        }`}
      fragmentShader={`
        #include <logdepthbuf_pars_fragment>
        varying vec3 stream;
        uniform float phase;
        void main(){
          #include <logdepthbuf_fragment>
          float flow=.5+.5*cos(phase*2.1+stream.z-8.*stream.x);
          float flare=pow(.5+.5*cos(phase*.48+stream.z),6.);
          float alpha=(.12+.34*flow+.42*flare)*(1.-smoothstep(.04,1.,abs(stream.y)));
          gl_FragColor=vec4(1.,.33+.3*flare,.085,alpha);
        }`}/>
  </mesh>;
}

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

function sourceCategory(item) {
  if (!item) return undefined;
  if (item.category === 'dwarf') return 'Dwarf planet';
  if (item.category === 'sun') return 'Star';
  return item.category[0].toUpperCase() + item.category.slice(1);
}

const airFacts={
  Mercury:'Only a tenuous exosphere. No thick scattering halo.',
  Venus:'Carbon dioxide beneath bright sulfuric acid clouds.',
  Earth:'Nitrogen and oxygen dominate. Shorter wavelengths scatter strongly along the limb.',
  Mars:'Thin carbon dioxide air with fine suspended dust.',
  Jupiter:'Hydrogen and helium with high ammonia clouds.',
  Saturn:'Hydrogen and helium with layered clouds and photochemical haze.',
  Uranus:'Methane in the hydrogen and helium atmosphere absorbs red light.',
  Neptune:'Hydrogen, helium and methane. Clouds and aerosols modify the blue-green colour.'
};
const atmosphereColors = { Earth: "#4ca6ff", Venus: "#e8c27a", Mars: "#d97a54", Jupiter: "#d8b896", Saturn: "#dfd0a8", Uranus: "#7de2e8", Neptune: "#4a7dff", Titan: "#e0a958" };

function Bodies({ tier, largeMaps, motion, studio, sunPosition, register, radius, select, hover, show, lighting, sceneBodies, earthTexture, highDefinition, detailId, parentId, sourceModels }) {
  const sunModel = sceneModelFor(sourceModels, 'Sun', 'Sun', 'Star')?.url;
  // Natural and UV use no extra maps. Keep the last radar texture during
  // the fade back to clouds, then let the normal two-entry cache evict it.
  const surfaceId = id => id==='Venus' && motion.current.venus!=='Radar' ? null : id;
  const { previews, details, retained } = usePlanetSurfaces(surfaceId(textureIds.has(detailId) ? detailId : parentId), highDefinition, sunModel, largeMaps);
  const second = usePlanetSurfaces(surfaceId(studio?.mode===3 ? studio.b : null), highDefinition, sunModel, largeMaps);
  const corona = useRef();
  const solarPole = useMemo(() => spaceVector(orientations.Sun.pole), []);
  const poleInView = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera },dt) => {
    const halo = corona.current;
    if (!halo || !halo.parent.visible) return;
    halo.visible=!motion.current.telescopeView;
    halo.quaternion.copy(camera.quaternion);
    const uniforms = halo.material.uniforms;
    if (!reducedSpaceMotion.matches) uniforms.phase.value += Math.min(dt,.1);
    uniforms.meter.value = motion.current.glare || 0;
    poleInView.copy(solarPole).transformDirection(camera.matrixWorldInverse);
    uniforms.tilt.value = Math.atan2(-poleInView.x,poleInView.y);
    const width = halo.geometry.parameters.width;
    const radius = width / 4.25;
    const span = Math.max(camera.position.distanceTo(sunPosition),radius*1.001);
    const apparent = radius / Math.sqrt(1-(radius/span)**2);
    const extent = Math.max(2.45*apparent, span*.032);
    halo.scale.setScalar(2*extent/width);
    uniforms.limb.value = apparent/extent;
  });
  return sceneBodies.map(body => {
    const item = CELESTIAL_REGISTRY.get(body.id);
    const category = sourceCategory(item) ?? 'Moon';
    // The mapped worlds have their own cloud, ring and surface shaders.
    // Keep those and the native moon packs instead of fetching a second copy.
    const archive = textureIds.has(body.id) || moonRanges[body.id] || body.id==='Moon'
      ? null : sceneModelFor(sourceModels, body.id, item?.name ?? body.id, category);
    return <OrbitBody tier={tier} motion={motion} highDefinition={highDefinition} key={body.id} body={body} register={register} size={radius(body)} sunPosition={sunPosition} select={select}
      hover={hover} visible={show(body)} lighting={lighting} earthTexture={earthTexture} corona={corona}
      archive={archive} detailed={detailId === body.id}
      nearby={detailId === body.id || parentId === body.id || Boolean(second.details[body.id])}
      texture={details[body.id] ?? second.details[body.id] ?? (body.id==='Venus' && detailId==='Venus' ? retained : null) ?? previews[body.id] ?? fallbackSurface(body.color)} />;
  });
}

// Concatenated NASA Science GLBs. Each GLB records its source URL in asset.extras.
// Inclusive byte ranges allow loading one moon without downloading the other 16.
const moonRanges = {
  Ariel: [0, 656603],
  Callisto: [656604, 1708111],
  Charon: [1708112, 1883999],
  Deimos: [1884000, 2708815],
  Dione: [2708816, 3912799],
  Enceladus: [3912800, 5195303],
  Europa: [5195304, 6072055],
  Ganymede: [6072056, 7025047],
  Io: [7025048, 7860767],
  Miranda: [7860768, 8388199],
  Oberon: [8388200, 8962791],
  Phobos: [8962792, 10078107],
  Rhea: [10078108, 11447915],
  Titan: [11447916, 11930283],
  Titania: [11930284, 12586035],
  Triton: [12586036, 13282763],
  Umbriel: [13282764, 13780683],
};
const lunarAssets = new Map();
let completePack;
async function moonBytes(id) {
  const [first,last] = moonRanges[id];
  if (!completePack) {
    const response = await fetch('./assets/moons-v1.bin',{headers:{Range:'bytes='+first+'-'+last}});
    if (response.status===206) return response.blob();
    if (!response.ok) throw Error('Moon geometry unavailable');
    // Some static hosts ignore Range. Retain their full response once.
    completePack = await response.blob();
  }
  return completePack.slice(first,last+1);
}
async function loadMoon(id) {
  if (id==='Moon') {
    const map = await new THREE.TextureLoader().loadAsync('./lunar-map.webp');
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=2;
    return {map};
  }
  const url=URL.createObjectURL(await moonBytes(id));
  try {
    const model=await loadArchiveModel(url,'body');
    if (!model) throw Error('Invalid moon geometry');
    return {model};
  } finally {URL.revokeObjectURL(url)}
}
const moonSubscribers = new Set();
function subscribeMoon(callback) {
  moonSubscribers.add(callback);
  return ()=>moonSubscribers.delete(callback);
}
function requestMoon(id) {
  const publish = result=>{
    lunarAssets.set(id,result);
    moonSubscribers.forEach(notify=>notify());
  };
  publish('loading');
  loadMoon(id).then(publish,()=>publish('error'));
}
function useMoonAsset(id,active) {
  const asset=React.useSyncExternalStore(subscribeMoon,()=>lunarAssets.get(id));
  useEffect(()=>{
    if (active && (id==='Moon'||moonRanges[id]) && !lunarAssets.has(id)) requestMoon(id);
  },[active,id]);
  return asset;
}
function MoonStatus({id}) {
  const asset=useMoonAsset(id,true);
  return <div style={{marginBlock:8,fontSize:12,color:'#c1d8ef'}} role="status">
    {asset==='error'?<button onClick={()=>requestMoon(id)}>Retry {id} surface</button>:
     !asset || asset==='loading'?'Loading '+id+' surface…':
     <a href={id==='Moon'?'https://svs.gsfc.nasa.gov/4720/':'https://science.nasa.gov/resource/'+id.toLowerCase()+'-3d-model/'} target="_blank" rel="noreferrer">NASA · {id==='Moon'?'LRO lunar map':'3D surface'} ↗</a>}
    {bodiesById[id]?.parent==='Uranus' && <div>Voyager 2 coverage is partial. Gray areas lack imagery.</div>}
  </div>;
}

// Independent grayscale WebPs. Ranges let the viewer fetch only a selected
// body's maps. Slopes are for visual shading, never elevations for navigation.
const terrainLayers = {
  Earth:   [53004, 123697, 1.35, 'USGS GMTED2010 & NOAA ETOPO1 via Mapzen', 'https://registry.opendata.aws/terrain-tiles/'],
  Moon:    [123698, 301691, 2.2, 'LRO · LOLA', 'https://svs.gsfc.nasa.gov/4720/'],
  Mars:    [301692, 362463, 2.4, 'Mars Global Surveyor · MOLA', 'https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/'],
  Mercury: [362464, 492837, 1.7, 'MESSENGER · MDIS', 'https://planetarydata.jpl.nasa.gov/img/data/messenger/MESSDEM_1001/DEM/GLOBAL/JPEG2000/'],
  Venus:   [492838, 567911, 1.5, 'Magellan · GTDR', 'https://pds-geosciences.wustl.edu/mgn/urn-nasa-pds-magellan_gxdr/data/sinusoidal/'],
};
const nightLayer = [0, 53003];
const layerBytes = new Map();
let wholeLightingPack;

async function layerBlob(layer) {
  const [first, last] = layer;
  if (!wholeLightingPack) {
    const response = await fetch('./assets/planet-textures/lighting-v1.bin', {
      headers: { Range: 'bytes=' + first + '-' + last },
    });
    if (!response.ok) throw Error('Surface layer unavailable');
    const data = await response.blob();
    if (response.status === 206) {
      if (data.size !== last - first + 1) throw Error('Incomplete surface layer');
      return data.slice(0, data.size, 'image/webp');
    }
    if (data.size !== terrainLayers.Venus[1] + 1) throw Error('Incomplete lighting archive');
    wholeLightingPack = data;
  }
  return wholeLightingPack.slice(first, last + 1, 'image/webp');
}

// Cache only compressed source bytes across visits. Release the decoded
// texture when leaving a world. A missing layer never blocks the base map.
function useSurfaceLayer(layer) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!layer) return;
    let active = true, map;
    const timer = setTimeout(async () => {
      let url;
      try {
        if (!layerBytes.has(layer)) layerBytes.set(layer, layerBlob(layer));
        const blob = await layerBytes.get(layer);
        if (!active) return;
        url = URL.createObjectURL(blob);
        map = await new THREE.TextureLoader().loadAsync(url);
        if (!active) return map.dispose();
        map.wrapS = THREE.RepeatWrapping;
        setLoaded({ layer, map });
      } catch {
        layerBytes.delete(layer);
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
      map?.dispose();
      setLoaded(null);
    };
  }, [layer]);
  return loaded && loaded.layer === layer ? loaded.map : null;
}

let cloudMapRequest;
function SunlitGlobe({ tier, anchor, size, eclipse, id, texture, sunPosition, lighting, detail, hd, daily, motion, haze, tint }) {
  const earth = id === 'Earth';
  const useClouds = earth && detail && !daily;
  const weather = useMemo(weatherState, []);
  const variant = detail && id==='Venus' ? 'VENUS' : detail && id==='Mars' ? 'MARS'
    : detail && lightningWorlds.has(id) ? 'THUNDER' : '';
  const defines = useMemo(()=>variant ? {[variant]:1} : {},[variant]);
  const terrain = id!=='Venus' || motion.current.venus==='Radar';
  if(id==='Venus' && !detail) texture=fallbackSurface('#f0dcb2');
  const relief = useSurfaceLayer(detail && terrain && hd && lighting !== 'Flood' ? terrainLayers[id] : null);
  const night = useSurfaceLayer(earth && detail && lighting === 'Natural' ? nightLayer : null);
  const [cloudMap, setCloudMap] = useState(null);
  useEffect(() => {
    if (!useClouds) return;
    let mounted = true;
    cloudMapRequest ??= new THREE.TextureLoader().loadAsync('./assets/planet-textures/earth-clouds.webp')
      .then(map => { map.wrapS = THREE.RepeatWrapping; return map; })
      .catch(() => { cloudMapRequest = null; return null; });
    cloudMapRequest.then(map => { if (mounted) setCloudMap(map); });
    return () => { mounted = false; };
  }, [useClouds]);

  const shader = useRef();
  const phase = useRef(0);
  const flow = useRef(0);
  const jets = detail && motion.current.effects.winds ? cloudJets[id] || 0 : 0;
  const uniforms = useMemo(() => ({
    ...weather, jets: { value: jets }, flowTime: { value: flow.current },
    sunPosition: { value: sunPosition }, tint: { value: tint }, haze: { value: haze },
    ...eclipse.uniforms, saturnGlobe: { value: id === 'Saturn' }, ringShadow: {value:motion.current.effects.rings}, lunar: { value: id === 'Moon' },
    surfaceMap: { value: texture }, earth: { value: earth }, daily: { value: !!daily },
    dailyMap: { value: daily ?? null }, nightMap: { value: night }, cities: { value: !!night },
    cloudMap: { value: cloudMap }, clouds: { value: useClouds && !!cloudMap },
    heightMap: { value: relief }, relief: { value: relief ? terrainLayers[id][2] : 0 },
    lightMode: { value: lighting === 'Flood' ? 1 : lighting === 'Shadow' ? -1 : 0 },
    wind: { value: phase.current },
  }), [weather, eclipse, id, texture, sunPosition, lighting, earth, daily, cloudMap, useClouds, relief, night, haze, tint, jets]);
  useFrame(({camera}, delta) => {
    if (!shader.current || document.hidden) return;
    const state = motion.current;
    shader.current.uniforms.ringShadow.value=state.effects.rings;
    if (variant && anchor.current) {
      const distance=camera.position.distanceTo(anchor.current.position)/size;
      updateWeather(shader.current.uniforms,id,state,delta,distance,detail,tier);
    }
    if (jets && state.playing && !state.reducedMotion) {
      const length = jets===1 ? 12 : jets===2 ? 10 : jets===3 ? 16 : 9;
      flow.current = (flow.current + Math.min(delta,.1)/length)%1;
      shader.current.uniforms.flowTime.value = flow.current;
    }
    if (!useClouds || !cloudMap || !state.spinPreview || !state.playing || state.reducedMotion) return;
    phase.current = (phase.current + Math.min(delta, .1) * .00125) % 1;
    shader.current.uniforms.wind.value = phase.current;
  });
  return <shaderMaterial key={variant} ref={shader} defines={defines} vertexShader={surfaceEffectVertex}
    fragmentShader={globeFragment} uniforms={uniforms} />;
}

function LightingCredit({ id }) {
  const layer = terrainLayers[id];
  if (!layer) return null;
  return <details style={{marginBlock:10}}>
    <summary>Surface & lighting data</summary>
    <p className="fly-data-note">Terrain · <a href={layer[4]} target="_blank" rel="noreferrer">{layer[3]} ↗</a>.
      Slopes are exaggerated for visibility in High Definition. Distances and radii stay unchanged.</p>
    {id === 'Earth' && <p className="fly-data-note">City lights · <a href="https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/" target="_blank" rel="noreferrer">NASA Black Marble 2016 ↗</a> in Natural Lighting.
      Cloud drift is illustrative. Daily NASA imagery uses its own cloud cover.</p>}
  </details>;
}

// The pack contains J2000 XHIP directions, visual magnitude and B-V, then
// the D3-Celestial notice and the diffuse NASA SVS 4851 celestial panorama.
let surveyRequest;
async function readSurvey() {
  const response = await fetch('./assets/sky-v1.bin');
  if (!response.ok) throw Error('Sky map unavailable');
  const bytes = await response.arrayBuffer();
  const data = new DataView(bytes);
  const count = data.getUint32(0,true);
  if (count !== 5044) throw Error('Unexpected star catalogue');
  const end = 4 + count*6;
  const url = URL.createObjectURL(new Blob([bytes.slice(end+4+data.getUint32(end,true))],{type:'image/webp'}));
  let map;
  try { map = await new THREE.TextureLoader().loadAsync(url); }
  finally { URL.revokeObjectURL(url); }
  map.wrapS = THREE.RepeatWrapping;
  const xyz = new Float32Array(count*3), size = new Float32Array(count), rgb = new Float32Array(count*3);
  for (let i=0; i<count; i++) {
    const k = 4 + i*6;
    const ra = data.getUint16(k,true) * (2*Math.PI/65535);
    const dec = (data.getUint16(k+2,true)/65535-.5) * Math.PI;
    const mag = data.getUint8(k+4)/25-2;
    const bv = data.getUint8(k+5)/100-.4;
    const c = Math.cos(dec);
    xyz.set([c*Math.cos(ra),Math.sin(dec),-c*Math.sin(ra)],i*3);
    // Compress the magnitude range for a display while retaining star order.
    const flux = .25 + .8 * Math.pow(10,-.125*(mag-1.6));
    size[i] = 1.75+5.3*Math.pow(10,-.17*(mag+1.44));
    rgb.set([flux*Math.min(1,.84+.29*bv),flux*(.94-.12*Math.abs(bv-.45)),
      flux*Math.min(1,1.09-.31*bv)],i*3);
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(xyz,3));
  points.setAttribute('color', new THREE.BufferAttribute(rgb,3));
  points.setAttribute('diameter', new THREE.BufferAttribute(size,1));
  return { points, map };
}

function SurveySky({ tracking, motion }) {
  const [survey,setSurvey] = useState(null);
  const field = useRef(), dust = useRef(), stars = useRef();
  const starUniforms=useMemo(()=>({gain:{value:1}}),[]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      surveyRequest ??= readSurvey().catch(() => {surveyRequest=null; return false;});
      surveyRequest.then(value => {if (active) setSurvey(value);});
    }, 140);
    return () => { active=false; clearTimeout(timer); };
  }, []);
  const uniforms = useMemo(() => ({gain:{value:1}, panorama:{value:survey?.map}}),[survey]);
  useFrame(({camera}) => {
    if (!field.current) return;
    field.current.position.copy(camera.position);
    field.current.quaternion.copy(tracking.sky);
    const gain = motion.current.starGain ?? 1;
    stars.current.uniforms.gain.value = gain;
    dust.current.visible = motion.current.galaxy;
    dust.current.material.uniforms.gain.value = gain*gain;
  },-1);
  if (survey === false) return motion.current.telescopeView ? null : <DistantStars tracking={tracking} />;
  if (!survey) return null;
  return <group ref={field}>
    <group rotation={[-23.4392911*Math.PI/180,0,0]}>
      <mesh ref={dust} renderOrder={-102} frustumCulled={false} raycast={()=>null}>
        <sphereGeometry args={[1,64,40]} />
        <shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.BackSide}
          vertexShader={`varying vec2 skyUv;
            void main(){
              skyUv=vec2(1.-uv.x,uv.y);
              gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);
              gl_Position.z=gl_Position.w;
            }`}
          fragmentShader={`uniform float gain; uniform sampler2D panorama; varying vec2 skyUv;
            void main(){
              vec3 light=max(texture2D(panorama,skyUv).rgb-vec3(.052),vec3(0.));
              gl_FragColor=vec4(light*vec3(.265,.292,.355)*gain,1.);
              gl_FragDepth=1.;
            }`} />
      </mesh>
      <points geometry={survey.points} renderOrder={-101} frustumCulled={false} raycast={()=>null}>
        <shaderMaterial ref={stars} uniforms={starUniforms} vertexColors transparent depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`attribute float diameter; varying vec3 tint;
            void main(){
              tint=color;
              gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);
              gl_Position.z=gl_Position.w;
              gl_PointSize=diameter;
            }`}
          fragmentShader={`varying vec3 tint; uniform float gain;
            void main(){
              vec2 xy=gl_PointCoord*2.-1.;
              float r2=dot(xy,xy);
              if(r2>1.)discard;
              gl_FragDepth=1.;
              gl_FragColor=vec4(tint*gain,exp(-3.4*r2));
            }`} />
      </points>
    </group>
  </group>;
}

function readPreference(name) {
  try { return localStorage.getItem('orbit.map.' + name); } catch { return null; }
}
function savePreference(name, value) {
  try { localStorage.setItem('orbit.map.' + name, value); } catch { /* Private browsing. */ }
}

const budgets = {
  Low: { scale:.85, pixels:900000, floor:.6 },
  Balanced: { scale:1.05, pixels:1550000, floor:.68 },
  High: { scale:1.25, pixels:2200000, floor:.75 },
};
const modes = ['Auto', ...Object.keys(budgets)];
const smallDevice = (navigator.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2;
const initialTier = smallDevice || navigator.connection?.saveData ? 'Low' :
  (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 'Balanced' : 'High';

function AdaptiveResolution({ detailed, mode, tier, onTier, setDpr, shooting }) {
  const pixels = useThree(state => state.size.width * state.size.height);
  const limit = detailed ? budgets[tier] : budgets.Low;
  const ceiling = Math.min(limit.scale, window.devicePixelRatio || 1,
    Math.sqrt(limit.pixels / Math.max(1, pixels)));
  const sample = useRef({});
  const resolution = useRef(1);

  useEffect(() => {
    const last = sample.current;
    const downshift = mode === 'Auto' && last.mode === mode && modes.indexOf(last.tier) > modes.indexOf(tier);
    resolution.current = downshift ? Math.min(ceiling, resolution.current) : ceiling;
    sample.current = { mode, tier, seconds:0, frames:0, slow:0, fast:0 };
    setDpr(resolution.current);
  }, [ceiling, mode, tier, setDpr, shooting]);

  useFrame((_, delta) => {
    // Keep the advertised image size stable within the current tier's budget.
    if (shooting || document.hidden || delta > 1 || delta <= 0) return;
    const w = sample.current;
    w.seconds += Math.min(delta, .25);
    w.frames++;
    if (w.seconds < 1.5) return;
    const fps = w.frames / w.seconds;
    w.seconds = w.frames = 0;
    w.slow = fps < 32 ? w.slow+1 : 0;
    w.fast = fps > 55 ? w.fast+1 : 0;
    const down = w.slow >= 2, up = w.fast >= 4;
    if (!down && !up) return;
    const min = Math.min(limit.floor,ceiling);
    const next = down ? Math.max(min,resolution.current-.15) : Math.min(ceiling,resolution.current+.1);
    // Change the detail tier only after the resolution has settled. Slow
    // recovery prevents oscillation during a flight or a single asset upload.
    if (mode === 'Auto' && detailed) {
      if (w.slow >= 3 && tier !== 'Low') {
        onTier(tier === 'High' ? 'Balanced' : 'Low');
        return;
      }
      if (w.fast >= 6 && modes.indexOf(tier) < modes.indexOf(initialTier)) {
        onTier(tier === 'Low' ? 'Balanced' : 'High');
        return;
      }
    }
    if (next === resolution.current) return;
    resolution.current = next;
    setDpr(next);
  });
  return null;
}

function OrbitBody({ tier, motion, highDefinition, body, register, size, sunPosition, select, hover, visible, lighting, earthTexture, corona, archive,
  detailed, nearby, texture }) {
  const rings = motion.current.effects.rings && ringSizes[body.id];
  const atmosphere = atmosphereColors[body.id];
  const generatedRock = isRockyCloseup(body) && archive?.illustration;
  const feature = highlights[body.id]?.[0];
  const active = detailed && !motion.current.telescopeView && visible && (feature==='aurora' || feature==='plumes') && motion.current.effects[feature];

  const solarDisc = useRef();
  const solarUniforms = useMemo(() => body.id === 'Sun' ? {
    phase: {value:0}, limb: {value:0}, tilt: {value:0}, meter: {value:0}, solarMap: {value:texture}, invertY: {value:Number(!texture.flipY)}
  } : null, [texture,body.id]);
  const saturn = body.id === 'Saturn';
  const haze=({Venus:1.5,Mars:.46,Earth:1,Jupiter:.8,Saturn:.72,Uranus:.9,Neptune:.82,Titan:1.65})[body.id]??1;
  const thickness = ({Earth:.012, Venus:.022, Mars:.006, Jupiter:.005, Saturn:.006, Uranus:.009, Neptune:.009, Titan:.035})[body.id] ?? .012;
  const eclipse = useMemo(() => eclipseState(body, bodies, au), [body]);
  const atmosphereUniforms = useMemo(() => ({
    ...eclipse.uniforms,
    sunPosition: { value: sunPosition }, haze:{value:haze}, thickness:{value:thickness}, tint: { value: new THREE.Color(atmosphere ?? '#000') },
  }), [eclipse, sunPosition, atmosphere, haze, thickness]);
  const ringMaterial=useRef();
  const ringMesh=useRef();
  const ringUniforms = useMemo(() => ({
    sunPosition: { value: sunPosition }, radius: { value: size }, planetKm:{value:body.radius},
    systemId:{value:cloudJets[body.id]}, arcPhase:{value:0}, flood: { value: Number(lighting === "Flood") },
  }), [sunPosition, size, body, lighting]);

  const group = useRef();
  const [resolved,setResolved]=useState(false);
  const rock = (detailed || nearby || resolved) && isRockyCloseup(body);
  const useMoon = visible && (detailed || resolved);
  const asset = useMoonAsset(body.id,useMoon);
  const lunar = useMoon ? asset : null;
  useFrame(({camera,size:viewport})=>{
    if (detailed || !visible || !group.current) return;
    if (!generatedRock && !moonRanges[body.id] && body.id!=='Moon') return;
    if (motion.current.telescopeView) {
      const sky=motion.current.scopeFrame;
      const obj=sky?.data.get(body.id);
      if(!obj?.visibility || obj.ray.dot(sky.look)<Math.cos(Math.min(Math.PI,camera.fov*Math.PI/180*Math.max(1,camera.aspect)+obj.radius)))return;
    }
    const span = size*viewport.height*(motion.current.telescopeView ? camera.projectionMatrix.elements[5] : 1) / Math.max(1e-14,camera.position.distanceTo(group.current.position));
    const threshold = tier === 'Low' ? 18 : tier === 'Balanced' ? 10 : 6;
    if (!resolved && span > threshold) setResolved(true);
    else if (resolved && span < threshold*.48) setResolved(false);
  });
  const moonModel=useMemo(()=>lunar?.model?.clone(true),[lunar]);
  useEffect(() => {
    if (!moonModel) return;
    const restore = [];
    moonModel.traverse(node => {
      if (!node.isMesh) return;
      const source = node.material;
      const copies = [].concat(source).map(original => {
        const copy = original.clone();
        eclipse.decorate(copy);
        return copy;
      });
      node.material = Array.isArray(source) ? copies : copies[0];
      restore.push(() => { node.material = source; copies.forEach(copy => copy.dispose()); });
    });
    return () => restore.forEach(reset => reset());
  }, [moonModel, eclipse]);
  if (lunar?.map) texture=lunar.map;
  useFrame(({camera}) => {
    if (solarDisc.current && corona.current) {
      const halo = corona.current.material.uniforms;
      solarDisc.current.uniforms.phase.value = halo.phase.value;
      solarDisc.current.uniforms.meter.value = halo.meter.value;
    }
    if (visible && group.current && !body.smallBody && body.id !== 'Sun') {
      const state = motion.current;
      const blockers = eclipse.update(state.telemetryVectors, state.shadows && lighting !== 'Flood', group.current.position,
        state.effects.shine && lighting==='Natural' && (detailed || resolved));
      if (detailed && state.shadowLabel) {
        const text = blockers ? 'Shadow cast by ' + blockers : '';
        if (state.shadowLabel.textContent !== text) state.shadowLabel.textContent = text;
      }
    }
    if(group.current && ringMaterial.current) {
      const u=ringMaterial.current.uniforms;
      u.radius.value=size*group.current.scale.x;
      // The fragment shader fades fine structure before this cutoff.
      const d=camera.position.distanceTo(group.current.position);
      ringMesh.current.visible=d<u.radius.value*camera.projectionMatrix.elements[5]*160;
      // Approximate 0.43-day orbital progression. No inferred arc ephemeris.
      if (body.id==='Neptune') u.arcPhase.value=((julianDate(motion.current.date.current)-j2000)/.43%1)*2*Math.PI;
    }
  });
    return <group ref={object => { group.current = object; register(body.id, object); }} visible={visible}>
      <group name="axialTiltGroup" quaternion={tilts[body.id]}>
      <group name="siderealSpin">
      <group scale={size} name="body-visual"
        onClick={event => { event.stopPropagation(); select(body.id); }}
        onPointerOver={event => { event.stopPropagation(); hover(body.id); }}
        onPointerOut={() => hover(null)}
      >
        {active && <WorldActivity id={body.id} radius={size} motion={motion}
          tier={tier} sunPosition={sunPosition} anchor={group}/>}
        {/* The packed cylindrical GLBs put longitude zero on -Z. Our
            surface/telescope frame uses +X. Irregular meshes have native axes. */}
        {moonModel ? <group rotation-y={['Phobos','Deimos'].includes(body.id) ? 0 : -Math.PI/2}>
          <primitive object={moonModel} dispose={null}/></group> : <SceneSourceModel entry={generatedRock ? null : archive} radius={size} force={detailed}
          decorateMaterial={body.id === 'Pluto' || body.parent ? eclipse.decorate : undefined}
          enabled={visible && !(body.id === 'Earth' && earthTexture)} modelScale={saturn ? ringSizes.Saturn[1] : 1}>
          {rock ? <CloseupModel id={body.id} type="rock" color={body.color} /> : <mesh geometry={nearby || resolved ? detailSphere : overviewSphere}>
            {body.id === 'Sun'
              ? <shaderMaterial ref={solarDisc} vertexShader={surfaceEffectVertex} fragmentShader={solarSurfaceFragment} uniforms={solarUniforms}/>
              : textureIds.has(body.id) || body.id === 'Moon'
                ? <SunlitGlobe tier={tier} anchor={group} size={size} eclipse={eclipse} id={body.id} texture={texture} sunPosition={sunPosition}
                    detail={visible && nearby} hd={highDefinition && (tier !== 'Low' || body.id==='Venus') && !navigator.connection?.saveData}
                    lighting={lighting} haze={atmosphere ? haze : 0} tint={atmosphereUniforms.tint.value}
                    daily={body.id === 'Earth' && nearby ? earthTexture : null} motion={motion} />
              : lighting === 'Flood' ? <meshBasicMaterial map={texture} />
              : <meshStandardMaterial map={texture} roughness={1} />}
          </mesh>}
        </SceneSourceModel>}
      </group>
      {detailed && !motion.current.telescopeView && body.id==='Sun' && <SolarLoops size={size}/> }
      {body.id === 'Pluto'  && <ReferenceMeridian size={size} />}
      {atmosphere && <mesh raycast={() => null}>
        <sphereGeometry args={[size * (1 + thickness), nearby ? 48 : 24, nearby ? 48 : 16]} />
        <shaderMaterial vertexShader={surfaceEffectVertex} fragmentShader={atmosphereFragment} uniforms={atmosphereUniforms}
          blending={THREE.AdditiveBlending} transparent depthWrite={false} />
      </mesh>}
      </group>
      {rings && detailed && !motion.current.telescopeView && saturn && <IceGrains size={size}/>}
      {rings && <mesh ref={ringMesh} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[size * rings[0], size * rings[1], nearby ? (tier==="Low" ? 144 : 320) : 64]} />
        <shaderMaterial ref={ringMaterial} vertexShader={surfaceEffectVertex} fragmentShader={ringFragment}
          uniforms={ringUniforms} side={THREE.DoubleSide} transparent depthWrite={false} forceSinglePass />
      </mesh>}
      </group>
      {body.layer === 'Comets' && visible && encounters[body.id] &&
        <CometPlumes id={body.id} radius={size} motion={motion} />}
      {body.id === 'Sun' && <mesh ref={corona} raycast={() => null}>
        <planeGeometry args={[size * 4.25, size * 4.25]} />
        <shaderMaterial vertexShader={surfaceEffectVertex} uniforms={solarUniforms} fragmentShader={coronaFragment} depthWrite={false} transparent blending={THREE.AdditiveBlending} />
      </mesh>}
    </group>;
}

// Use a screen-sized hit corridor so distant orbit lines remain selectable without widening their visual stroke.
function useOrbitRaycast(enabled) {
  const height = useThree(state => state.size.height);
  return useMemo(() => {
    const start = new THREE.Vector3(), end = new THREE.Vector3();
    const onRay = new THREE.Vector3(), onLine = new THREE.Vector3();
    return function raycast(raycaster, hits) {
      if (!enabled || this.material.opacity < 0.025) return;
      for (let node = this; node; node = node.parent) if (!node.visible) return;
      const positions = this.geometry.getAttribute('position');
      if (!positions || !raycaster.camera?.isPerspectiveCamera) return;
      const tolerance = 10 * Math.tan(THREE.MathUtils.degToRad(raycaster.camera.fov / 2)) / Math.max(1, height);
      const { start: first, count } = this.geometry.drawRange;
      const limit = Math.min(positions.count, first + count);
      let closest = tolerance * tolerance;
      let hit;
      for (let i = first; i < limit - (this.isLineLoop ? 0 : 1); i++) {
        start.fromBufferAttribute(positions, i).applyMatrix4(this.matrixWorld);
        end.fromBufferAttribute(positions, i + 1 === limit ? first : i + 1).applyMatrix4(this.matrixWorld);
        const separation = raycaster.ray.distanceSqToSegment(start, end, onRay, onLine);
        const depth = onRay.distanceTo(raycaster.ray.origin);
        const angularError = separation / (depth * depth);
        if (depth > 0 && depth >= raycaster.near && depth <= raycaster.far && angularError < closest) {
          closest = angularError;
          hit = { distance: depth, point: onLine.clone(), index: i, object: this };
        }
      }
      if (hit) hits.push(hit);
    };
  }, [enabled, height]);
}

const hasTail = body => Boolean(body.parent) || body.layer === 'Planets';

function Tracks({ orbitDate, moonScale, selected, hovered, show, register, raycast, select, hover }) {
  const tracks = useMemo(() => bodies.filter(body => body.period).map(body => {
    const geometry = hasTail(body)
      ? historyGeometry(body.period, !body.parent, jd => {
          const point = heliocentricPosition(body, jd);
          return body.parent ? toMoonVector(body, point, moonScale) : spaceVector(point);
        })
      : orbitTrackGeometry(orbitSamples(body,orbitDate).map(point=>spaceVector(point)));
    return { body, geometry };
  }), [orbitDate, moonScale]);

  useEffect(() => () => tracks.forEach(({ geometry }) => geometry.dispose()), [tracks]);
  return tracks.map(({ body, geometry }) => {
    const highlight = body.id === selected || body.id === hovered;
    const Path = hasTail(body) ? 'line' : 'lineLoop';
    return <Path key={body.id} ref={object => register(body.id, object)}
      geometry={geometry} visible={show(body)} raycast={raycast} frustumCulled={false}
      onClick={event => { event.stopPropagation(); select(body.id); }}
      onPointerOver={event => { event.stopPropagation(); hover(body.id); }}
      onPointerOut={() => hover(null)}>
      <lineBasicMaterial color={body.color} vertexColors={hasTail(body)} transparent opacity={highlight ? 1 : 0.65} depthWrite={false} />
    </Path>;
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

function Scene({ run, tier, largeMaps, studio, stateRef, moonScale, selected, hovered, select, hover, layers, lighting, labels, orbitDate, pair, badge, category, zoomReadout, extra, earthTexture, highDefinition, telescope, site, adjustSite, missionNote, selectMission, spacecraftLabels, constellationLabels, earthElements, activeSatellite, selectSatellite, sourceModels }) {
  const { camera, gl, scene } = useThree();
  useEffect(() => () => camera.clearViewOffset(), [camera]);
  const orbitRaycast = useOrbitRaycast(!telescope);
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const nodes = useRef({});
  const tracking = useMemo(createTrackingFrame, []);
  const meter = useMemo(solarMeter, []);
  const skyGain = useMemo(skyAdaptation, []);
  useEffect(() => () => { gl.toneMappingExposure = 1.05; stateRef.current.glare = 0; }, [gl, stateRef]);
  const surface = useMemo(surfaceFrame, []);
  const orientationFrame = useMemo(surfaceFrame, []);
  const orientMoon = useMemo(moonAttitude, []);
  const groundTextures = usePlanetSurfaces(telescope && (selected!=='Venus'||stateRef.current.venus==='Radar') ? selected : null, telescope);

  const interaction = useRef({ pointer: null, active: false, idleUntil: 0 });
  const telescopeState = useRef(null);
  telescopeState.current = { telescope, site, adjustSite };
  const identity = useMemo(() => new THREE.Quaternion(), []);

  const relativeRef = useRef();
  const catalogPath = useRef();
  const sceneBodies = useMemo(() => extra ? [...bodies.filter(body => body.id !== extra.body.id), extra.body] : bodies, [extra?.body]);
  const extraGeometry = useMemo(() => {
    const points = extra?.path ?? [];
    return orbitTrackGeometry(points.map(point => toMoonVector(extra.body, point, moonScale)), true);
  }, [extra?.path, extra?.body, moonScale]);
  useEffect(() => () => extraGeometry.dispose(), [extraGeometry]);
  const beltTrack = useRef();
  const beltOrbit = useMemo(() => {
    const index = selected?.startsWith('belt-') ? Number(selected.slice(5)) : null;
    if (index == null) return null;
    const { period } = asteroidBelt[index];
    return orbitTrackGeometry(Array.from({ length: 128 }, (_, step) =>
      spaceVector(beltPosition(index, step * period / 128 * day))));
  }, [selected]);
  useEffect(() => () => beltOrbit?.dispose(), [beltOrbit]);
  const craftModel = useRef();
  const selectedItem = CELESTIAL_REGISTRY.get(selected);
  const selectedCraft = selectedItem?.category === 'spacecraft';
  const registryParent = bodiesById[selectedItem?.parentId];
  const detailParent = (selectedCraft || selectedItem?.category === 'moon') && registryParent?.id !== 'Sun'
    ? registryParent?.id : null;
  const craftSize = selectedCraft
    ? spacecraftRadius(selected, true, 0)
    : null;
  const paths = useRef({});
  const light = useRef();
  const fill=useRef();
  const sunPosition = useMemo(() => new THREE.Vector3(), []);
  const solarObjects = useRef();
  const connector = useRef();
  const ticks = useRef();
  const basis = useRef({ origin: new THREE.Vector3(), previousId: null, previousFocus: false, flight: null });
  const zoom = useRef(new Set());
  // Integrate wheel and button impulses in log distance, from AU down to metres.
  const pendingZoom = useRef(0);
  const queueZoom = amount => {
    stateRef.current.endShot?.();
    basis.current.flight = basis.current.survey = null;
    basis.current.parentView = null;
    pendingZoom.current = THREE.MathUtils.clamp(pendingZoom.current + amount, -4, 4);
    interaction.current.idleUntil = performance.now() + 650;
  };
  const inspection = useRef({ body: null, angle: 0 });
  const show = body => (studio && textureIds.has(body.id)) || body.id === selected || body.id === 'Sun' || (layers[body.layer] &&
    (category === 'All objects' || (body.parent ? category === 'Moons' : body.layer.toLowerCase() === category.toLowerCase())));
  const lastCameraCommand = useRef(null);
  const enteredOutlook = useRef(false);
  const zoomedOut = useRef(false);
  const constellationVisibility = useRef(1);

  useEffect(() => {
    camera.position.copy(overview).setLength(surveyDistance(camera.aspect));
    camera.far = 1000;
    camera.fov = 48;
    camera.updateProjectionMatrix();
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.zoomSpeed = 0.85;
    // Leave room to frame the outbound probes before entering the Oort Cloud.
    controls.maxDistance = 530;
    controls.update();
    const element = gl.domElement;
    element.tabIndex = 0;
    element.setAttribute('aria-label', '3D camera. Drag to rotate, scroll or press W and S to zoom.');
    const focus = () => element.focus({ preventScroll: true });
    const clear = () => zoom.current.clear();
    const wheel = event => {
      const current = telescopeState.current;
      if (!current.telescope) {
        if (!controls.enabled) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
        queueZoom(THREE.MathUtils.clamp(event.deltaY * unit * (event.ctrlKey ? .009 : .0026), -.65, .65));
        return;
      }
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
      const steps = THREE.MathUtils.clamp(event.deltaY * scale / 430, -0.65, 0.65);
      current.adjustSite(previous => ({ fov: zoomTelescope(previous.fov, steps) }));
    };
    element.addEventListener('wheel', wheel, { passive: false, capture:true });
    const keyDown = event => {
      const key = event.key.toLowerCase();
      const current = telescopeState.current;
      if (current.telescope) {
        if(event.target.closest?.('input,button,select,textarea,[contenteditable]'))return;
        const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
        if (pan) {
          current.adjustSite(previous => ({
            az: THREE.MathUtils.euclideanModulo(previous.az + pan[0] * previous.fov / 18, 360),
            alt: THREE.MathUtils.clamp(previous.alt + pan[1] * previous.fov / 18, 0, 90),
          }));
        } else if (['w', 's', '+', '=', '-'].includes(key)) {
          current.adjustSite(previous => ({ fov: zoomTelescope(previous.fov, ['s', '-'].includes(key) ? 0.22 : -0.22) }));
        } else return;
        event.preventDefault();
        return;
      }
      if (['w','s','arrowleft','arrowup','arrowright','arrowdown'].includes(key)) stateRef.current.endShot?.();
      if (['w', 's'].includes(key)) {
        basis.current.parentView = null;
        zoom.current.add(key);
        if (event.shiftKey) zoom.current.add('shift');
        event.preventDefault();
      }
      if (key === 'shift') zoom.current.add(key);
      const direction = { ArrowLeft: ['rotateLeft', 0.1], ArrowRight: ['rotateLeft', -0.1],
        ArrowUp: ['rotateUp', 0.1], ArrowDown: ['rotateUp', -0.1],
        '+': ['dollyIn', 1 / 1.22], '=': ['dollyIn', 1 / 1.22], '-': ['dollyOut', 1 / 1.22] }[event.key];
      if (direction) {
        basis.current.parentView = null;
        basis.current.survey = null;
        basis.current.flight = null;
        zoomedOut.current = direction[0] === 'dollyOut';
        if (direction[0].startsWith('dolly')) queueZoom(zoomedOut.current ? .35 : -.35);
        else controls[direction[0]](direction[1]);
        interaction.current.idleUntil = performance.now() + 900;
        event.preventDefault();
      }
    };
    const keyUp = event => zoom.current.delete(event.key.toLowerCase());
    const interrupt = () => {
      stateRef.current.endShot?.();
      basis.current.parentView = null;
      pendingZoom.current = 0;
      basis.current.survey = null;
      basis.current.flight = null;
      interaction.current.idleUntil = performance.now() + 900;
    };
    const down = event => {
      if (event.button !== 0 || !telescopeState.current.telescope) return;
      interaction.current.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const move = event => {
      const pointer = interaction.current.pointer;
      const current = telescopeState.current;
      if (!current.telescope || pointer?.id !== event.pointerId) return;
      const degrees = current.site.fov / Math.max(1, element.clientHeight);
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer.x = event.clientX; pointer.y = event.clientY;
      current.adjustSite(previous => ({
        az: THREE.MathUtils.euclideanModulo(previous.az - dx * degrees / Math.max(.05,Math.cos(previous.alt*Math.PI/180)), 360),
        alt: THREE.MathUtils.clamp(previous.alt + dy * degrees, 0, 90),
      }));
    };
    // Releasing a panel button (e.g. changing Venus mode during arrival)
    // must not cancel a flight. OrbitControls handles its own drag lifecycle.
    const up = event => {
      if (interaction.current.pointer?.id !== event.pointerId) return;
      interaction.current.pointer = null;
      interrupt();
    };
    const startInteraction = () => { interaction.current.active = true; interrupt(); };
    const endInteraction = () => { interaction.current.active = false; interrupt(); };
    controls.addEventListener('end', endInteraction);
    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    controls.addEventListener('start', startInteraction);
    element.addEventListener('pointerdown', focus);
    element.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    element.addEventListener('blur', clear);
    return () => {
      controls.removeEventListener('start', startInteraction);
      controls.removeEventListener('end', endInteraction);
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      controls.dispose();
      element.removeEventListener('pointerdown', focus);
      element.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      element.removeEventListener('blur', clear);
      element.removeEventListener('wheel', wheel, true);
    };
  }, [camera, controls, gl]);

  const projection = useMemo(() => new THREE.Vector3(), []);
  const labelPosition = useMemo(() => new THREE.Vector3(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ size }, delta) => {
    const { date, focused, seekRevision, spinPreview } = stateRef.current;
    const jd = julianDate(date.current);
    const skyEpoch=telescope ? skyTime(date.current) : null;
    const { offsets, vectors } = ephemerisAt(skyEpoch ? skyEpoch.ut+j2000 : jd);
    if(skyEpoch)skyOffsets(skyEpoch,sceneBodies,offsets,vectors);
    const catalogNow=extra && catalogState(extra.result, catalogEpoch(date.current));
    if (extra) offsets[extra.body.id] = catalogVector(catalogNow) ?? extra.vector;
    const frame = basis.current;
    const cinematicView = stateRef.current.cinematic && !studio ? camera.quaternion : null;
    // Shift the projection, keeping the orbit pivot and picking rays aligned.
    const { showPanel, showHud, reducedMotion } = stateRef.current;
    const mobile = size.width <= 740;
    if(frame.viewport!==size.width && !selected&&!studio&&!telescope&&stateRef.current.cameraView==='System'){
      if(frame.viewport && camera.position.distanceTo(controls.target)>18){
        camera.position.sub(controls.target).setLength(surveyDistance(camera.aspect)).add(controls.target);
      }
      frame.viewport=size.width;
    }
    const x = !telescope && showPanel && !mobile ? -142 : mobile && showHud && !telescope ? 15 : 0;
    const jetView = selected==='Enceladus' && focused && showPanel;
    const lift = jetView ? (mobile ? 8 : Math.min(52,size.height*.09)) : 0;
    const y = telescope || !showHud ? 0 : lift + (showPanel && mobile ? size.height * .17 : showPanel ? 26 : mobile?0:30);
    const blend = reducedMotion ? 1 : 1 - Math.exp(-7 * delta);
    frame.shiftX = (frame.shiftX ?? x) * (1 - blend) + x * blend;
    frame.shiftY = (frame.shiftY ?? y) * (1 - blend) + y * blend;
    const dx = Math.round(frame.shiftX), dy = Math.round(frame.shiftY);
    const view = camera.view;
    if (!dx && !dy) {
      if (view?.enabled) camera.clearViewOffset();
    } else if (!view?.enabled || view.offsetX !== dx || view.offsetY !== dy ||
               view.width !== size.width || view.height !== size.height) {
      camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height);
    }
    const positions = {};
    const locals = {};
    for (const body of sceneBodies) {
      if (body.parent) locals[body.id] = toMoonVector(body, offsets[body.id], moonScale);
      else positions[body.id] = spaceVector(offsets[body.id]);
    }
    if (extra) vectors[extra.body.id] = offsets[extra.body.id].map((value, index) => value + vectors[extra.body.parent][index]);
    for (const mission of catalogMissions) {
      const point = catalogPosition(mission.name, +date.current, vectors, earthElements);
      if (!point) continue;
      vectors[mission.name] = point;
      positions[mission.name] = spaceVector(point);
    }
    for (const id of [selected, ...pair]) {
      if (satellitesById.has(id) && !positions[id]) {
        const point = catalogPosition(id, +date.current, vectors, earthElements);
        if (point) {
          vectors[id] = point;
          positions[id] = spaceVector(point);
        }
      }
      if (id?.startsWith('belt-')) {
        const point = catalogPosition(id, +date.current, vectors, earthElements);
        if (point) positions[id] = spaceVector(point);
      }
    }
    const external = positions[selected] && !bodiesById[selected] && selected !== extra?.body.id;
    const selectedBody = selected === extra?.body.id ? extra?.body : bodiesById[selected]
      ?? (external ? { id: selected, radius: selected.startsWith('belt-') ? 80 : 0.08, smallBody: true } : null);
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
    for (const [id, position] of Object.entries(positions)) {
      if (!relative[id]) relative[id] = position.clone().sub(baseOrigin).sub(localOrigin);
    }
    if (selected?.startsWith('belt-') && nodes.current[selected] && relative[selected]) {
      nodes.current[selected].position.copy(relative[selected]);
    }
    stateRef.current.studioPositions=studio?relative:null;
    stateRef.current.telemetryVectors = vectors;
    relativeRef.current = { relative, sun: relative.Sun, date: date.current, vectors,
      horizon: telescope ? surface.zenith : null, telescope };
    controls.enabled = !telescope && !studio;
    if (!telescope) camera.up.set(0, 1, 0);
    controls.enablePan = !focused && !telescope && stateRef.current.cameraView === 'Nearby';
    const fov = telescope ? site.fov : 48;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const selectionChanged = frame.previousId !== selected;
    if (run && (!selectedBody || run.command !== stateRef.current.cameraCommand)) stateRef.current.endShot?.();
    if (selectionChanged || studio || telescope) pendingZoom.current = 0;
    if (selectionChanged || studio || telescope || !focused) frame.parentView = null;
    if (selectionChanged || !focused) {
      offset.copy(frame.origin).sub(origin);
      camera.position.add(offset);
      controls.target.add(offset);
    }
    if (focused && selected) controls.target.set(0, 0, 0);
    const targetSize = craftSize ?? (selected?.startsWith('belt-') ? 0.003 : radius(selectedBody ?? bodies[0]));
    if (craftModel.current) {
      craftModel.current.visible = Boolean(relative[selected]);
      if (relative[selected]) {
        craftModel.current.position.copy(relative[selected]);
        // The Parker GLB's boom is +Z, with the heat shield on -Z. Keep the
        // shield sunward while orbiting the camera, without changing its track.
        if (selected === 'Parker Solar Probe') {
          craftModel.current.lookAt(offset.subVectors(relative[selected], relative.Sun).add(relative[selected]));
        }
      }
    }
    if (!telescope && focused && selectedBody && (selectionChanged || !frame.previousFocus || frame.previousTelescope || !frame.previousResolved)) {
      const bodySize = targetSize;
      const direction = camera.position.clone();
      direction.y = 0;
      if (direction.lengthSq() < 1e-8) direction.set(0, 0, 1);
      direction.normalize();
      direction.y = 0.22;
      direction.normalize();
      if (selected !== 'Sun') {
        // Keep a sunlit portion of the disc visible on arrival.
        const sunward = relative.Sun.clone().normalize();
        const parker = selected === 'Parker Solar Probe';
        const incidence = parker ? .32 : .48;
        if (parker || direction.dot(sunward) < incidence) {
          const side = direction.clone().projectOnPlane(sunward);
          if (side.lengthSq() < 1e-8) side.set(0, 1, 0).projectOnPlane(sunward);
          direction.copy(side.normalize()).multiplyScalar(Math.sqrt(1 - incidence ** 2)).addScaledVector(sunward, incidence);
        }
      }
      // Voyager 2 imaged mainly the southern hemispheres of Uranus's moons.
      // Face the mapped side initially without changing the mesh or its orbit.
      if (selectedBody.parent === 'Uranus' && moonRanges[selected]) {
        direction.copy(relative.Sun).normalize();
        direction.y = -1.85;
        direction.normalize();
      }
      if (selectedCraft && registryParent && registryParent.id !== 'Sun') {
        const parent = relative[registryParent.id];
        if (parent && parent.length() < radius(registryParent) * 1.8) {
          const outward = parent.clone().normalize().negate();
          if (direction.dot(outward) < 0.32) direction.addScaledVector(outward, 1.38).normalize();
        }
      }
      const framing = selected === 'Sun' ? 4.0 : selectedCraft ? 3.7 : selectedBody.parent ? 3.35 : 4.45;
      const wideRings = stateRef.current.effects.rings && (selected==='Saturn' || selected==='Uranus');
      const portraitFit = (wideRings ? ringSizes[selected][1] : 1) * (mobile ? (wideRings ? 3.95 : 4.42) : 2.54) / Math.min(camera.aspect, 1);
      const to = direction.multiplyScalar(bodySize * Math.max(framing, portraitFit));
      if (stateRef.current.reducedMotion) {
        camera.position.copy(to);
        frame.flight = null;
      } else frame.flight = startTargetFlight(camera.position, to, cinematicView);
    } else if (!focused || telescope || !selectedBody) {
      frame.flight = null;
    }
    if (frame.flight && !flyToTarget(frame.flight, camera.position, Math.min(delta, .25) * (frame.flight.view ? 1 : .52))) frame.flight = null;
    frame.origin.copy(origin);
    frame.previousFocus = focused;
    frame.previousTelescope = telescope;
    frame.previousId = selected;
    frame.previousResolved = Boolean(selectedBody);

    const selectedRadius = targetSize;
    const clearance = selectedCraft ? 1.24 : selectedBody?.smallBody ? 1.18 : atmosphereColors[selected] ? 1.075 : 1.055;
    controls.minDistance = focused && selected ? selectedRadius * clearance : .06;
    const ratio = camera.position.distanceTo(controls.target) / controls.minDistance;
    const sensitivity = THREE.MathUtils.lerp(.22, 1.8, THREE.MathUtils.smoothstep(Math.log(Math.max(1, ratio)), 0, 4));
    controls.zoomSpeed = sensitivity;
    if (!telescope && (zoom.current.has('w') || zoom.current.has('s'))) {
      frame.flight = null;
      const direction = Number(zoom.current.has('s')) - Number(zoom.current.has('w'));
      const speed = (zoom.current.has('shift') ? 4.6 : 1.8) * sensitivity;
      offset.copy(camera.position).sub(controls.target);
      offset.setLength(THREE.MathUtils.clamp(offset.length() * Math.exp(direction * speed * delta), controls.minDistance, controls.maxDistance));
      camera.position.copy(controls.target).add(offset);
    }
    const command = stateRef.current.cameraCommand;
    if (command !== lastCameraCommand.current && (!command?.target || command.target === selected)) {
      lastCameraCommand.current = command;
      if (command) {
        frame.flight = null;
        frame.survey = null;
        frame.parentView = null;
        if (!command.type.startsWith('dolly')) pendingZoom.current = 0;
        if (command.type === 'highlight' && highlights[selected] && selectedBody) {
          const pole = orientations[selected]?.pole;
          const end = highlightView(selected,relative,pole ? spaceVector(pole).normalize() : up,camera.aspect)
            .multiplyScalar(targetSize);
          controls.target.set(0,0,0);
          if (stateRef.current.reducedMotion) camera.position.copy(end);
          else frame.flight = startTargetFlight(camera.position,end,cinematicView);
        } else if ((command.type === 'plumes' || command.type === 'nucleus') && encounters[selected]) {
          const wide = command.type === 'plumes';
          const pole = orbitPole(selected);
          const sunward = relative.Sun.clone().normalize();
          const end = wide ? pole.addScaledVector(sunward,.22) : sunward.addScaledVector(pole,.85);
          end.setLength((wide ? encounters[selected].extent*3.05 : targetSize*4.1)/Math.min(1,camera.aspect));
          controls.target.set(0,0,0);
          if (stateRef.current.reducedMotion) camera.position.copy(end);
          else frame.flight = startTargetFlight(camera.position,end,cinematicView);
        } else if (command.type==='parent' && selectedBody?.parent) {
          // A close-up along the parent-to-moon sightline makes optical
          // libration visible without changing either body's true position.
          frame.parentView=selectedBody.parent;
          const to=relative[frame.parentView].clone().setLength(targetSize*4.35/Math.min(1,camera.aspect));
          controls.target.set(0,0,0);
          if(reducedMotion) camera.position.copy(to);
          else frame.flight=startTargetFlight(camera.position,to,cinematicView);
        } else if ((command.type==='rings' || command.type==='storms') && selectedBody) {
          const rings=command.type==='rings';
          const axis=spaceVector(orientations[selected].pole).normalize();
          const sun=relative.Sun.clone().normalize();
          const side=sun.clone().projectOnPlane(axis).normalize();
          // A grazing view catches forward-scattered dust. The weather
          // shortcut keeps a sunlit crescent as a reference on the night side.
          const end=side.clone().applyAxisAngle(axis,rings ? 1.22 : 1.99)
            .addScaledVector(axis,rings ? (sun.dot(axis)>0 ? .64 : -.64) : selected==='Earth' ? .12 : .65);
          const span=rings ? (selected==='Uranus' && !mobile ? 3.54 : 2.85)*ringSizes[selected][1] : 3.95;
          end.setLength(targetSize*span*(mobile ? 1.16 : 1)/Math.min(1,camera.aspect));
          controls.target.set(0,0,0);
          if(reducedMotion) camera.position.copy(end);
          else frame.flight=startTargetFlight(camera.position,end,cinematicView);
        } else if (command.type === 'sunlit' && selectedBody) {
          // Look along the incident sunlight for the eclipse, at a slight
          // angle so the shape of the target stays legible during totality.
          const end = relative.Sun.clone().normalize().addScaledVector(up, .14)
            .setLength(targetSize * (mobile ? 4.25 : 3.55) / Math.min(1, camera.aspect));
          controls.target.set(0,0,0);
          if (stateRef.current.reducedMotion) camera.position.copy(end);
          else frame.flight = startTargetFlight(camera.position, end, cinematicView);
        } else if (command.type === 'moons' && selectedBody) {
          const extent = Math.max(targetSize, ...sceneBodies.filter(b => b.parent === selected).map(b => locals[b.id].length()+radius(b)));
          const axis = orientations[selected]?.pole;
          const end = axis ? spaceVector(axis) : overview.clone();
          if (end.dot(relative.Sun) < 0) end.negate();
          end.normalize().addScaledVector(relative.Sun.clone().normalize(), .27)
            .setLength(extent * (mobile ? 4 : 3.4) / Math.min(1,camera.aspect));
          controls.target.set(0,0,0);
          if (stateRef.current.reducedMotion) camera.position.copy(end);
          else frame.flight = startTargetFlight(camera.position,end,cinematicView);
        } else if (command.type === 'survey') {
          const inner = command.view === 'Inner';
          const direction = command.view === 'Polar' ? new THREE.Vector3(0, 1, .015)
            : command.view === 'Edge' ? new THREE.Vector3(.55, .065, 1) : overview.clone();
          const end = direction.setLength(surveyDistance(camera.aspect, inner));
          controls.target.set(0, 0, 0);
          if (stateRef.current.reducedMotion) camera.position.copy(end);
          else frame.survey = startTargetFlight(camera.position, end, cinematicView);
        } else if (command.type === 'center') {
          camera.position.sub(controls.target);
          controls.target.set(0, 0, 0);
        } else if (command.type === 'reset' || command.type === 'sky') {
          camera.position.copy(overview).setLength(command.type === 'sky' ? skyOverview.length() : surveyDistance(camera.aspect));
          controls.target.set(0, 0, 0);
        } else if (command.type === 'constellation') {
          camera.position.copy(constellationAim(command.constellation)).multiplyScalar(-skyOverview.length());
          controls.target.set(0, 0, 0);
        } else if (command.type === 'spacecraft') {
          const target = positionOnMission(command.mission, +date.current);
          if (target) {
            controls.target.copy(spaceVector(target)).add(relative.Sun);
            camera.position.copy(controls.target).addScaledVector(overview, 0.32);
          }
        } else if (command.type !== 'center') {
          zoomedOut.current = command.type === 'dollyOut';
          queueZoom(zoomedOut.current ? .38 : -.38);
        }
      }
    }
    if (focused && selected) controls.target.set(0, 0, 0);
    if (pendingZoom.current && controls.enabled) {
      const change = pendingZoom.current * (stateRef.current.reducedMotion ? 1 : 1 - Math.exp(-14 * Math.min(delta,.09)));
      pendingZoom.current -= change;
      if (Math.abs(pendingZoom.current)<.0001) pendingZoom.current=0;
      zoomedOut.current = change>0;
      offset.subVectors(camera.position, controls.target);
      const distance = THREE.MathUtils.clamp(offset.length()*Math.exp(change*sensitivity),controls.minDistance,controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(distance));
    }
    if (focused || telescope) frame.survey = null;
    if (frame.survey && !flyToTarget(frame.survey, camera.position, Math.min(delta, .1))) frame.survey = null;
    if (frame.parentView && !frame.flight) {
      const distance=camera.position.length();
      camera.position.copy(relative[frame.parentView]).setLength(distance);
    }
    trackTarget(tracking, {
      id: focused && !telescope ? selected : null, time: +date.current,
      idle: layers['Gentle Star Drift'] && !run && !frame.parentView && !interaction.current.active && performance.now() >= interaction.current.idleUntil, revision: seekRevision, delta, camera,
      flight: frame.flight, reducedMotion: stateRef.current.reducedMotion,
      sample: () => {
        if (!selectedBody || selected === 'Sun') return null;
        if (external) {
          if (selected.startsWith('belt-')) {
            const index = Number(selected.slice(5));
            const before = beltPosition(index, +date.current - 3600000);
            return beltPosition(index, +date.current + 3600000).map((value, i) => value - before[i]);
          }
          const mission = missionById.get(selected);
          const stepMs = mission?.samples ? 30000 : 3600000;
          const before = mission?.waypoints && positionOnMission(mission, +date.current - stepMs);
          const after = mission?.waypoints && positionOnMission(mission, +date.current + stepMs);
          return before && after ? after.map((value, i) => value - before[i]) : null;
        }
        const step = Math.min(0.05, selectedBody.period / 200 || 0.005);
        if (extra?.body.id !== selected) return orbitalTangent(selectedBody, jd, step);
        const at = sign => catalogVector(catalogState(extra.result, catalogEpoch(new Date(+date.current + sign * step * day))));
        const before = at(-1), after = at(1);
        return before && after ? after.map((value, i) => value - before[i]) : null;
      },
    });
    if (telescope && selectedBody) {
      const period = CELESTIAL_REGISTRY.get(selected)?.siderealRotationHours;
      if (selectedBody.parent) {
        skyMoonAttitude(orientMoon,surface.rotation,selectedBody,date.current,offsets[selected],catalogNow?.velocity,skyEpoch);
        surfaceCamera(camera,surface,site,surface.rotation,0,selectedRadius,selected);
      } else {
        const axes=observerAxes(selected,selected==='Earth'?date.current:skyEpoch);
        const angle=period ? ((jd-j2000)*24/period%1)*Math.PI*2 : 0;
        surfaceCamera(camera,surface,site,axes ? observationRotation(surface,axes) : tilts[selected] ?? identity,
          axes ? 0 : angle,selectedRadius,selected);
      }
      // The telescope is fixed to the local sky, independent of the
      // survey's optional camera drift and cinematic transitions.
      tracking.sky.identity();
      updateSky(surface,camera,site,selectedBody,sceneBodies,relative,vectors,skyEpoch,show);
      stateRef.current.scopeFrame=surface;
      stateRef.current.readSky?.(surface,performance.now());
    } else controls.update();
    if (!telescope && focused && selected && controls.target.lengthSq() > 0) {
      camera.position.sub(controls.target);
      controls.target.set(0, 0, 0);
      camera.lookAt(zero);
    }
    const move = frame.flight || frame.survey;
    if (move?.view && !telescope && !studio) {
      const pan = THREE.MathUtils.smootherstep(move.elapsed, 0, Math.min(.86, move.duration*.42));
      if (pan < 1) camera.quaternion.slerp(move.view, 1-pan);
    }
    if (run && !run.cancelled && selectedBody && !move && !interaction.current.active) {
      frame.parentView = null;
      pendingZoom.current = 0;
      run.radius = selectedRadius;
      run.km = selectedBody.radius;
      const ring = stateRef.current.effects.rings ? ringSizes[selected]?.[1] ?? 1 : 1;
      directShot(run,camera,selectedRadius,relative.Sun,ring,stateRef.current.photo ? 0 : delta,craftModel.current);
      if (run.kind==='entry' || run.kind==='flare') {
        frame.release ??= {view:new THREE.Quaternion()};
        frame.release.view.copy(camera.quaternion);
        frame.release.time=0;
      }
    } else if (frame.release) {
      if(selectionChanged || move || telescope || reducedMotion) frame.release=null;
      else {
        const r=frame.release;
        r.time+=Math.min(delta,.08);
        camera.quaternion.slerp(r.view,1-THREE.MathUtils.smootherstep(r.time,0,.45));
        if(r.time>=.45) frame.release=null;
      }
    }
    constellationVisibility.current = !telescope && focused && selected
      ? THREE.MathUtils.smoothstep(camera.position.distanceTo(zero) / selectedRadius, 9, 24)
      : 1;
    const outwardZoom = zoomedOut.current || (zoom.current.has('s') && !zoom.current.has('w'));
    zoomedOut.current = false;
    if (outwardZoom && !selectionChanged && !frame.flight && !telescope && layers['Oort Cloud']
        && !enteredOutlook.current && camera.position.distanceTo(controls.target) >= controls.maxDistance * 0.999) {
      enteredOutlook.current = true;
      stateRef.current.enterOutlook?.('oort');
    }
    if (zoomReadout.current) {
      const reference = focused && selected ? selectedRadius * 7 : surveyDistance(camera.aspect);
      const percent = Math.round(reference / camera.position.distanceTo(controls.target) * 100) + '%';
      if (zoomReadout.current.textContent !== percent) zoomReadout.current.textContent = percent;
    }
    const near = telescope ? Math.max(1e-10, selectedRadius * 0.000002) : Math.max(1e-13, Math.min(0.4, camera.position.distanceTo(controls.target) / 160));
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    solarObjects.current.position.copy(origin).negate();
    const closeupCenter = relative[selected] ?? relative.Sun;
    const closeupRadius = relative[selected] ? selectedRadius : radius(bodiesById.Sun);
    const orbitOpacity = telescope ? 1 : 0.65 + 0.35 * THREE.MathUtils.smoothstep(
      camera.position.distanceTo(closeupCenter) / closeupRadius, 5, 12);
    relativeRef.current.orbitOpacity = orbitOpacity;
    if (beltTrack.current && positions[selected] && relative[selected]) {
      beltTrack.current.material.opacity = 0.6 * orbitOpacity;
      alignOrbitTrack(beltTrack.current, positions[selected], relative[selected]);
    }
    sunPosition.copy(relative.Sun);
    const auto = stateRef.current.adapt && !studio && lighting !== 'Flood';
    const targetGlare = auto ? meter(camera,relative,sceneBodies,show,au,radius(bodiesById.Sun)) : 0;
    const current = stateRef.current.glare || 0;
    const glare = !auto || reducedMotion ? targetGlare :
      THREE.MathUtils.damp(current, targetGlare, targetGlare > current ? 4.8 : 2.2, Math.min(delta,.1));
    stateRef.current.glare = glare;
    stateRef.current.starGain = auto && stateRef.current.adaptSky
      ? skyGain(camera,focused && !telescope && relative[selected],relative.Sun,selectedRadius,glare,delta,reducedMotion)
      : 1-.93*glare;
    if(telescope)stateRef.current.starGain=surface.starGain??0;
    gl.toneMappingExposure = 1.05 * (1 - .58*glare) * 2**(stateRef.current.ev || 0);
    light.current.position.copy(sunPosition);
    fill.current.intensity = lighting === 'Shadow' ? 0 : lighting === 'Flood' ? 2.65 : selectedCraft ? .55 : .16;
    const discs = [];
    // A projected label can otherwise make a distant planet look as though it
    // is crossing the foreground object. Only hide labels behind its disc.
    const front = focused && selected && !telescope && relative[selected];
    const frontDistance = front ? camera.position.distanceTo(front) : Infinity;
    const frontRadius = front ? selectedRadius*size.height*camera.projectionMatrix.elements[5] /
      (2*Math.sqrt(Math.max(frontDistance**2-selectedRadius**2,1e-26))) : 0;
    const clearRadius = frontRadius * (stateRef.current.effects.rings ? ringSizes[selected]?.[1] ?? 1 : 1);
    const frontPixel = front ? projection.copy(front).project(camera) : null;
    const fx = front ? (1+frontPixel.x)*size.width/2 : 0;
    const fy = front ? (1-frontPixel.y)*size.height/2 : 0;
    if (frontRadius > 24) discs.push({x:fx,y:fy,r:frontRadius, foreground:true});
    if(!studio&&!telescope)relativeRef.current.discs=discs;
    scene.getObjectByName('asteroids').visible = !telescope && layers.Asteroids && ['All objects', 'Planets', 'Asteroids'].includes(category);

    const spin = inspection.current;
    const inspectionBody = !telescope && !activeSatellite && focused && selected !== 'Sun' && orientations[selected] ? selected : null;
    if (spin.body !== inspectionBody || spin.revision !== seekRevision ||
        (!spinPreview && inspectionBody === 'Earth' && stateRef.current.cameraCommand?.type === 'sunlit')) {
      spin.revision = seekRevision;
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
      const observed=telescope ? surface.data.get(body.id) : null;
      if (node) {
        node.position.copy(position);
        // Only the rings of the observing planet belong above its horizon.
        node.visible=telescope ? (body.id===selected ? !!ringSizes[selected] : !!observed?.visibility) : show(body);
        node.children[0].children[0].visible=!telescope || body.id!==selected;
        const shape=radii[body.id];
        if(shape) {
          const scale=node.children[0].children[0].scale;
          if(telescope)scale.set(shape[0]/body.radius,shape[1]/body.radius,shape[0]/body.radius);
          else if(scale.x!==1)scale.setScalar(1);
        }
        const orientation = orientations[body.id];
        if (body.parent && node.visible && (selected===body.id || studio || telescope && (site.target===body.id || observed.radius>.0003) ||
            camera.position.distanceTo(position)<radius(body)*size.height)) {
          skyMoonAttitude(orientMoon,node.children[0].quaternion,body,date.current,offsets[body.id],catalogNow?.velocity,skyEpoch);
        } else if (orientation) {
          const globe = node.children[0].children[0];
          const inspecting = spin.body === body.id;
          if(telescope && body.id!=='Sun') {
            const delay=surface.delays.get(body.id)??0;
            const axes=observerAxes(body.id,body.id==='Earth'?new Date(+date.current-delay*86400000):delay?skyEpoch.AddDays(-delay):skyEpoch);
            if(axes){
              node.children[0].quaternion.copy(observationRotation(orientationFrame,axes));
              globe.rotation.y=0;
            }
          } else {
            node.children[0].quaternion.copy(tilts[body.id]);
            globe.rotation.y = inspecting ? spin.angle : siderealAngle(body.id, jd);
          }
          if (body.id === 'Earth') relativeRef.current.globe = { spin: globe.quaternion, tilt: globe.parent.quaternion };
          const meridian = globe.getObjectByName('referenceMeridian');
          if (meridian) meridian.visible = inspecting;
        }
      }
      const path = body.catalog ? catalogPath.current : paths.current[body.id];
      if (path?.visible) {
        const emphasized = selected === body.id || hovered === body.id;
        if (body.parent) {
          const distance = camera.position.distanceTo(relative[body.parent]);
          const fadeDistance = Math.max(radius(bodiesById[body.parent]) * 25, locals[body.id].length() * 4);
          const fade = emphasized ? 1 : 1 - THREE.MathUtils.smoothstep(distance, fadeDistance * 0.5, fadeDistance * 1.5);
          // Keep a moon's path legible without drawing a bright line over its surface.
          const localFade = body.id===selected ? .14+.86*THREE.MathUtils.smoothstep(frontDistance/radius(body),5,25) : 1;
          path.material.opacity = orbitOpacity * fade * localFade * (emphasized ? 1 : 0.85);
        } else {
          const localFade = body.id===selected && isRockyCloseup(body)
            ? .15+.85*THREE.MathUtils.smoothstep(frontDistance/radius(body),5,30) : 1;
          path.material.opacity = localFade * orbitOpacity * (emphasized ? 1 : hasTail(body) ? 0.97 : category==='All objects' ? .41 : .68);
        }
        if (path.material.opacity > .003) {
          alignOrbitTrack(path, locals[body.id] ?? positions[body.id], position, jd);
        }
        if (hasTail(body)) syncTrail(path, body.parent ? 1.85 : emphasized ? 3.1 : 2.65);
      }

      const label = labels.current[body.id];
      if (!label) continue;
      labelPosition.copy(position);
      const localMoon = !body.parent || body.id === selected ||
        camera.position.distanceTo(labelPosition) < 0.03;
      const bodySize = radius(body);
      const pixelRadius = bodySize*size.height*camera.projectionMatrix.elements[5] / (2*camera.position.distanceTo(position));
      if (relativeRef.current.discs && textureIds.has(body.id) && node?.visible) {
        projection.copy(position).project(camera);
        if (Math.abs(projection.z) < 1) discs.push({
          x:(1+projection.x)*size.width/2, y:(1-projection.y)*size.height/2, r:pixelRadius
        });
      }
      // Pin distant point markers to the projected center, independent of the
      // name's width. Resolved bodies only need the text above the limb.
      const pinpoint = pixelRadius < 2 && body.id !== 'Sun';
      if (!pinpoint) labelPosition.addScaledVector(offset.setFromMatrixColumn(camera.matrixWorld, 1),
        bodySize * (body.id === 'Saturn' ? 2.2 : 1.32));
      projection.copy(labelPosition).project(camera);
      const skyVisible = !telescope || (body.id !== selected && observed?.visibility>0 && observed.alt>=0);
      const wideField=camera.position.distanceTo(controls.target)>18;
      const minor=!textureIds.has(body.id) && !body.parent;
      const behindFocus = frontRadius > 24 && body.id !== selected && camera.position.distanceTo(position) > frontDistance &&
        Math.hypot((1+projection.x)*size.width/2-fx,(1-projection.y)*size.height/2-fy) < clearRadius+22;
      const visible = !behindFocus && !(selected===body.id && focused && camera.position.distanceTo(position)<radius(body)*(ringSizes[selected] ? 28 : 10)) && !(wideField && minor && category==='All objects' && selected!==body.id && hovered!==body.id && !['Pluto','Ceres','Halley'].includes(body.id)) && skyVisible && (layers.Labels || layers.Icons) && show(body) && localMoon && projection.z > -1 && projection.z < 1
        && Math.abs(projection.x) < 0.98 && Math.abs(projection.y) < 0.94;
      if(label.hidden===visible)label.hidden = !visible;
      if (visible) {
        const x = (projection.x + 1) * size.width / 2;
        const y = (1 - projection.y) * size.height / 2;
        const anchor = x < 48 ? 0 : x > size.width - 48 ? 100 : 50;
        const marker = pinpoint && layers.Icons ? String(anchor) : '';
        if (label.dataset.marker !== marker) label.dataset.marker = marker;
        label.style.transform = `translate3d(${x}px,${y}px,0) translate(-${anchor}%,-100%)`;
      }
    }
  }, -2);

  return <>
    <color attach="background" args={['#000000']} />
    <SurveySky tracking={tracking} motion={stateRef} />
    {(run?.kind==='entry' || run?.kind==='flare') && <ShotEffects run={run} low={tier==='Low'}/>}
    <ambientLight ref={fill} intensity={.18}/>
    <pointLight ref={light} intensity={2.65} decay={0} />
    <group ref={solarObjects}>
      <Background select={select} date={stateRef.current.date} selected={selected} />
    </group>
    {beltOrbit && layers.Orbits && <lineLoop ref={beltTrack} geometry={beltOrbit} raycast={orbitRaycast} frustumCulled={false}
        onClick={event => { event.stopPropagation(); select(selected); }}>
        <lineBasicMaterial color={CELESTIAL_REGISTRY.get(selected)?.trailColor} opacity={0.6} transparent depthWrite={false} />
      </lineLoop>}
    {!telescope && selected?.startsWith('belt-') && <group ref={node => { nodes.current[selected] = node; }} scale={0.003}
      onClick={event => { event.stopPropagation(); select(selected); }}>
      <CloseupModel id={selected} type="rock" color="#a5907f" />
    </group>}
    {selectedCraft && !telescope && <group key={selected} ref={craftModel} name="focused-spacecraft" rotation={[0.18, 0.61, -0.14]} visible={false} scale={craftSize}
      onClick={event => { if (craftModel.current?.visible) { event.stopPropagation(); select(selected); } }}>
      <SceneSourceModel entry={sceneModelFor(sourceModels, selected, selectedItem.name, 'Spacecraft')} radius={craftSize}
        fit="sphere" force>
        <CloseupModel id={selected} type="spacecraft" />
      </SceneSourceModel>
      {run?.kind==='burn' && <Thrusters run={run}/>}
    </group>}
    {telescope && selected && <Horizon key={selected} frame={surface} body={selected} count={sceneBodies.length}
      texture={groundTextures.details[selected] ?? groundTextures.previews[selected]}
      color={sceneBodies.find(body => body.id === selected)?.color ?? '#a29787'} />}
    {layers.Constellations && <Constellations relativeRef={relativeRef} labels={constellationLabels} visibility={constellationVisibility} tracking={tracking} />}
    {layers['Constellation boundaries'] && <ConstellationBoundaries visibility={constellationVisibility} tracking={tracking} />}
    {layers.Spacecraft && <Spacecraft routes={catalogMissions} hovered={hovered} onHover={hover}
      trailFor={id => CELESTIAL_REGISTRY.get(id)?.trailColor} stateRef={stateRef} relativeRef={relativeRef}
      trueScale toSpace={spaceVector} icons={layers.Icons} trails={layers.Trails} activeMission={selected ?? missionNote?.name}
      selectMission={selectMission} orbitRaycast={orbitRaycast}
      sourceFor={id => sceneModelFor(sourceModels, id, CELESTIAL_REGISTRY.get(id)?.name, 'Spacecraft')}
      modelRadius={id => spacecraftRadius(id, true, 0)} labels={spacecraftLabels} modelId={!telescope && selectedCraft ? selected : null} />}
    {layers['Earth Orbiters'] && <EarthOrbiters relativeRef={relativeRef} elements={earthElements}
      trueScale earthRadius={radius(bodiesById.Earth)} trails={layers.Trails} active={activeSatellite ?? satellitesById.get(selected)}
      onSelect={selectSatellite} orbitRaycast={orbitRaycast}
      sourceFor={id => sceneModelFor(sourceModels, id, CELESTIAL_REGISTRY.get(id)?.name, 'Spacecraft')}
      modelRadius={id => spacecraftRadius(id, true, 0)} modelId={!telescope && selectedCraft ? selected : null} />}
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
    <Tracks orbitDate={orbitDate} moonScale={moonScale} selected={selected} hovered={hovered}
      show={body => (hasTail(body) ? layers.Trails : layers.Orbits) && show(body) && body.id !== extra?.body.id}
      raycast={orbitRaycast} select={select} hover={hover} register={(id, node) => { paths.current[id] = node; }} />
    {extra && <line ref={catalogPath} geometry={extraGeometry}
      visible={layers.Trails && show(extra.body) && extra.path.length > 0} raycast={orbitRaycast} frustumCulled={false}
      onClick={event => { event.stopPropagation(); select(extra.body.id); }}
      onPointerOver={event => { event.stopPropagation(); hover(extra.body.id); }}
      onPointerOut={() => hover(null)}>
      <lineBasicMaterial color="#b4aabf" vertexColors transparent opacity={0.85} depthWrite={false} />
    </line>}
    <Suspense fallback={null}>
      <Bodies tier={tier} largeMaps={largeMaps} motion={stateRef} studio={studio} sunPosition={sunPosition} sceneBodies={sceneBodies} register={(id, node) => { nodes.current[id] = node; }} radius={radius}
        select={id => {
          const body = id === extra?.body.id ? extra.body : bodiesById[id];
        if (show(body) && (!telescope || (id !== selected && relativeRef.current?.relative[id]?.clone()
          .sub(camera.position).dot(surface.zenith) >= 0 && surface.data.get(id)?.visibility>0))) select(id);
        }} hover={hover} show={body => (!telescope || body.id !== selected || !!ringSizes[body.id]) && show(body)} lighting={lighting} earthTexture={earthTexture} highDefinition={highDefinition} detailId={telescope?site.target:studio?(studio.mode===0?'Earth':studio.a):selected} parentId={detailParent} sourceModels={sourceModels} />
    </Suspense>
  </>;
}

const labelSelector = [
  '.fly-labels:not(.fly-spacecraft-labels) > :not([hidden])',
  '.fly-spacecraft-labels > :not([hidden])',
  '.fly-voyager-labels > :not([hidden])',
  '.fly-cosmic-labels > :not([hidden])',
  '.fly-constellation-labels > :not([hidden])',
].join(',');

function DeclutterLabels({ selected }) {
  const last=useRef(-Infinity);
  useFrame(({ gl }) => {
    const now=performance.now();
    if(now-last.current<65)return;
    last.current=now;
    const hud = gl.domElement.closest('.fly-hud-root');
    if (!hud || hud.dataset.uiHidden === 'true') return;
    const labels = Array.from(hud.querySelectorAll(labelSelector));
    const priority = label => selected && bodiesById[label.textContent]?.parent === selected ? -1 : label.dataset.selected === 'true' || label.getAttribute('aria-pressed') === 'true'
      || label.textContent === selected ? 0 : label.dataset.world==='Planets' || label.textContent==='Sun'?1:label.matches('.fly-constellation-labels > *') ? 4 : label.dataset.world?2:3;
    labels.sort((a, b) => priority(a) - priority(b));
    const viewport = hud.getBoundingClientRect();
    const boxes = labels.map(label => label.getBoundingClientRect());
    const accepted = Array.from(hud.querySelectorAll('.fly-rail,.flight-command,.flight-views,.fly-time-arc,.fly-inspector,.fly-breadcrumb')).map(el=>el.getBoundingClientRect());
    labels.forEach((label, index) => {
      const box = boxes[index];
      const overlap = box.left < viewport.left || box.right > viewport.right || accepted.some(other => box.left < other.right + 4 && box.right > other.left - 4
        && box.top < other.bottom + 3 && box.bottom > other.top - 3);
      label.toggleAttribute('data-overlap', overlap);
      if (!overlap && box.width && box.height) accepted.push(box);
    });
  });
  return null;
}

function InspectorTelemetry({ id, dateRef, telemetry, stateRef, localView, extra, elements }) {
  const reading = useRef({ id: null, time: null, speed: null });
  useFrame(() => {
    if (!id) return;
    const time = +dateRef.current;
    const vectors = localView && stateRef.current.telemetryVectors
      ? stateRef.current.telemetryVectors : ephemerisAt(julianDate(dateRef.current)).vectors;
    const point = catalogPosition(id, time, vectors, elements);
    const current = reading.current;
    if (current.id !== id || current.time !== time || current.extra !== extra || current.elements !== elements) {
      current.id = id;
      current.time = time;
      current.extra = extra;
      current.elements = elements;
      const at = offset => {
        const sample = time + offset * 1000;
        const sampleDate = new Date(sample), jd = julianDate(sampleDate);
        if (id === extra?.body.id) {
          const local = catalogVector(catalogState(extra.result, catalogEpoch(sampleDate)));
          const parent = heliocentricPosition(bodiesById[extra.body.parent], jd);
          return local?.map((value, index) => value + parent[index]);
        }
        const body = bodiesById[id];
        if (body) return heliocentricPosition(body, jd, bodiesById[body.parent]);
        const mission = missionById.get(id);
        const parent = satellitesById.has(id) ? bodiesById.Earth : mission?.modeled ? bodiesById[mission.parent] : null;
        const vectors = parent ? { [parent.id]: heliocentricPosition(parent, jd) } : {};
        return catalogPosition(id, sample, vectors, elements);
      };
      const before = at(-30), after = at(30);
      const a = before ?? point, b = after ?? point;
      const seconds = (before ? 30 : 0) + (after ? 30 : 0);
      current.speed = a && b && seconds ? Math.hypot(...b.map((value, index) => value - a[index])) * au / seconds : null;
    }
    paintTelemetry(telemetry.current, point, vectors.Earth, current.speed);
  });
  return null;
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

const formatAu = value => value.toLocaleString('en', { maximumSignificantDigits: 5 });
const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
function lightTime(seconds) {
  if (seconds >= 3600) return (seconds / 3600).toFixed(2) + ' hr';
  const rounded = Math.round(seconds);
  return Math.floor(rounded / 60) + ' min ' + rounded % 60 + ' sec';
}

const parameters = new URLSearchParams(location.search);
const startOutlook = outlookSteps.find(step => step.id === parameters.get('view'))?.id ?? 'system';
const deepMode = parameters.get('mode') ?? (location.hash === '#map-timeline' ? 'timeline' : '');
const initialMode = ['timeline', 'date', 'demo'].includes(deepMode) ? deepMode : '';
const defaultRange = date => ({ start: +date, end: clampDate(+date + day * 365) });

const marks={
  camera:'M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  model:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  time:'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
  find:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
  measure:'M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4M3 4v2m18-2v2M3 18v2m18-2v2',
  reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5',
  layers:'M2 8l10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
  light:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18m3-16v14m3-12v10',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  settings:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M7 4h4v4H7zm7 6h4v4h-4zm-6 6h4v4H8z',
  menu:'M3 6h18M3 12h14M3 18h18',
  play:'M7 4v16l13-8L7 4Z',
  scale:'M3 8v8h18V8H3Zm5 0v4m4-4v2m4-2v4'
};
function Mark({name}){
 return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={marks[name]}/></svg>
}
function Viewer() {
  const [studio,setStudio]=useState(null);
  const [replay,setReplay] = useState(false);
  const [nasaLibrary, setNasaLibrary] = useState(null);
  const sourceModels = useSceneCatalog();
  const [outlookScale, setOutlookScale] = useState(startOutlook);
  const cosmicLabels = useRef({});
  const voyagerLabels = useRef({});
  const [voyager, setVoyager] = useState(null);
  const helioView = outlookScale === 'heliosphere';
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
  const [spinPreview, setSpinPreview] = useState(() => !reducedSpaceMotion.matches);
  const [fullMoonOrbits, setFullMoonOrbits] = useState(() => {
    try { return localStorage.getItem('orbit.map.moonScale') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('orbit.map.moonScale', fullMoonOrbits ? '1' : '0.5'); } catch {}
  }, [fullMoonOrbits]);
  const [toolsOpen, setToolsOpen] = useState(Boolean(initialMode));
  const [lighting, setLighting] = useState('Natural');
  const [venus,setVenus]=useState('Natural');
  const [dust,setDust]=useState('Regional');
  const [reduced,setReduced]=useState(reducedSpaceMotion.matches);
  useEffect(()=>{
    const onChange=()=>{
      setReduced(reducedSpaceMotion.matches);
      if(reducedSpaceMotion.matches) setSpinPreview(false);
    };
    onChange();
    reducedSpaceMotion.addEventListener('change',onChange);
    return ()=>reducedSpaceMotion.removeEventListener('change',onChange);
  },[]);
  const [activity, setActivity] = useState(() => Object.fromEntries(
    Object.keys(effects).map(key=>[key, readPreference(key)!=='off'])));
  function enableEffect(key,enabled) {
    setActivity(previous=>({...previous,[key]:enabled}));
    savePreference(key,enabled ? 'on' : 'off');
  }
  const [shadows, setShadows] = useState(true);
  const [adapt, setAdapt] = useState(true);
  const [adaptSky,setAdaptSky] = useState(()=>readPreference('star-exposure')!=='off');
  const [shot,setShot] = useState(null);
  const [cinematic, setCinematic] = useState(() => readPreference('camera') !== 'direct');
  useEffect(() => savePreference('camera',cinematic ? 'cinematic' : 'direct'), [cinematic]);
  const [galaxy, setGalaxy] = useState(true);
  const [interfaceVisible, setInterfaceVisible] = useState(true);
  const [photo, setPhoto] = useState(false);
  const [photoPaths, setPhotoPaths] = useState(false);
  function openPhoto() {
    setTour(false);
    setPhotoPaths(!selectedBodyId);
    setPhoto(true);
  }
  const [instrument, setInstrument] = useState(null);
  const [objectPanel, setObjectPanel] = useState(null);
  const [compare, setCompare] = useState(false);
  const [telescope, setTelescope] = useState(false);
  const [site, setSite] = useState(initialTelescope);
  const [identified, setIdentified] = useState(null);
  const telemetry = useRef({});
  const telescopeBodies = useMemo(() => [...telescopeWorlds, ...telescopeMoons,
    ...(selectedBodyId?.startsWith('belt-') ? [CELESTIAL_REGISTRY.get(selectedBodyId)] : []),
    ...(extra && ![...telescopeWorlds, ...telescopeMoons].some(body => body.id === extra.body.id) ? [extra.body] : []),
  ].filter(Boolean), [selectedBodyId, extra]);
  const savedSites=useRef(new Map());
  const adjustSite = change => setSite(previous => {
    const sky=stateRef.current.scopeFrame;
    const start=previous.target && sky ? {...previous,az:sky.az,alt:sky.alt} : previous;
    const next=typeof change==='function'?change(start):change;
    const pan=next.az!=null || next.alt!=null;
    return {...start,...(pan?{target:''}:{}),...next};
  });
  useEffect(()=>{
    if(telescope && selectedBodyId)savedSites.current.set(selectedBodyId,{lat:site.lat,lon:site.lon});
  },[selectedBodyId,telescope,site.lat,site.lon]);

  const [cameraView, setCameraView] = useState('System');
  const [mapVisible, setMapVisible] = useState(true);
  const mapCanvas = useRef();
  const timeBar = useRef();
  useEffect(() => {
    const bar = timeBar.current;
    if (!bar) return;
    const hud = bar.closest('.fly-hud-root');
    const header = document.querySelector('.orbit-bar');
    const watch = new ResizeObserver(() => {
      hud?.closest('#system')?.style.setProperty('--flight-header', (header?.offsetHeight || 0) + 'px');
      if (bar.offsetHeight) hud?.style.setProperty('--hud-time-height', bar.offsetHeight + 'px');
    });
    watch.observe(bar);
    if (header) watch.observe(header);
    return () => watch.disconnect();
  }, []);
  const [surface, setSurface] = useState('default');
  const [surfaceStatus, setSurfaceStatus] = useState('');
  const [highDefinition, setHighDefinition] = useState(true);
  const [graphics, setGraphics] = useState(() => {
    const saved = readPreference('quality');
    return modes.includes(saved) ? saved : 'Auto';
  });
  // Keep Canvas in sync. A fixed dpr prop overrides R3F's store on re-render.
  const [renderDpr, setRenderDpr] = useState(1);
  const [autoTier, setAutoTier] = useState(initialTier);
  const tier = graphics === 'Auto' ? autoTier : graphics;
  const detailTier = highDefinition ? tier : 'Low';
  useEffect(() => savePreference('quality',graphics),[graphics]);
  const [missionNote, setMissionNote] = useState(null);
  const [skyNote, setSkyNote] = useState(null);
  const spacecraftLabels = useRef({});
  const [activeSatellite, setActiveSatellite] = useState(null);
  const [earthElements, setEarthElements] = useState({});
  const [orbitLoading, setOrbitLoading] = useState(false);
  const constellationLabels = useRef({});
  const earthTexture = useEarthImagery(surface, highDefinition && (graphics === 'Auto' ? initialTier : graphics) !== 'Low', setSurfaceStatus);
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
  const wantsEarthOrbits = mapVisible && (selectedBodyId === 'Earth' || satellitesById.has(selectedBodyId)) && layers['Earth Orbiters'];
  const wantsHubble = mapVisible && layers.Spacecraft;
  useEffect(() => {
    if (!wantsEarthOrbits && !wantsHubble) return;
    const controller = new AbortController();
    let active = true;
    async function refresh() {
      setOrbitLoading(true);
      // A small pool prevents a close-up from starting nine upstream requests at once.
      const queue = earthSatellites.filter(sat => wantsEarthOrbits || sat.id === 20580);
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
  }, [wantsEarthOrbits, wantsHubble]);
  const [measuring, setMeasuring] = useState(false);
  const [pair, setPair] = useState(['', '']);
  const [unit, setUnit] = useState('AU');
  const badge = useRef();
  const date = useRef(simDate);
  const stateRef = useRef({ date, focused, seekRevision: 0 });
  stateRef.current.focused = focused;
  stateRef.current.reducedMotion = reduced;
  stateRef.current.venus = selectedBodyId==='Venus' && !studio ? venus : 'Natural';
  stateRef.current.dust = dust;
  stateRef.current.enterOutlook = switchOutlook;
  stateRef.current.cameraView = cameraView;
  stateRef.current.spinPreview = spinPreview;
  stateRef.current.shadows = shadows;
  stateRef.current.effects = activity;
  stateRef.current.telescopeView = telescope;
  stateRef.current.adapt = adapt;
  stateRef.current.adaptSky = adaptSky;
  stateRef.current.photo = photo;
  const run = shot && shot.id===selectedBodyId && localView && focused && !telescope && !studio && !replay && !nasaLibrary ? shot : null;
  function endShot() {
    if(shot) { shot.cancelled=true; setShot(null); }
  }
  stateRef.current.endShot = shot ? endShot : null;
  useEffect(()=>{if(shot && !run) setShot(null);},[shot,run]);
  function playShot(kind) {
    setTour(false);
    setFocused(true);
    const next=newShot(selectedBodyId,kind,reduced);
    next.command=stateRef.current.cameraCommand;
    setShot(next);
  }
  stateRef.current.cinematic = cinematic;
  stateRef.current.galaxy = galaxy;
  stateRef.current.playing = playing;
  const labels = useRef({});
  const sceneBodies = extra ? [...bodies.filter(body => body.id !== extra.body.id), extra.body] : bodies;
  const selected = sceneBodies.find(body => body.id === selectedBodyId);
  const inspectorId = helioView ? voyager?.name : telescope && identified ? identified : selectedBodyId;
  const inspected = CELESTIAL_REGISTRY.get(inspectorId) ?? (selected?.catalog ? {
    id: selected.id, name: selected.id, category: 'moon', parentId: selected.parent,
    radiusKm: selected.radius, orbitalPeriodDays: selected.period, trailColor: selected.color,
    description: selected.id + ' orbits ' + selected.parent + '.', approximate: false,
  } : null);
  const objectTab = objectPanel?.id === inspectorId ? objectPanel?.tab ?? 'Info' : 'Info';
  const setObjectTab = (tab, compareOpen = false) => setObjectPanel({ id: inspectorId, tab, compareOpen });
  const objectSpan = inspected?.category === 'spacecraft' ? spacecraftSpanMeters(inspected.id) : null;
  const comparisonRadius = inspected?.radiusKm ?? (objectSpan ? objectSpan / 2000 : null);
  const canObserveSurface = telescopeBodies.some(body => body.id === inspectorId);

  function openTelescope(id) {
    const body = telescopeBodies.find(item => item.id === id) ?? telescopeBodies.find(item => item.id === 'Earth');
    if (!localView) switchOutlook('system');
    if (telescopeMoons.includes(body) && extra?.body.id !== body.id) {
      locateMoon(body);
      return;
    }
    choose(body.id);
    setIdentified(null);
    setSite({...initialTelescope,...savedSites.current.get(body.id)});
    setTelescope(true);
    if (!telescope) setInstrument(null);
  }
  function closeInspector() {
    if (helioView) setVoyager(null);
    else if (telescope && identified) setIdentified(null);
    else if (telescope) setTelescope(false);
    else if (localView) survey('System');
    else choose('');
  }
  useEffect(() => {
    function escape(event) {
      if(studio||replay||document.querySelector('dialog[open]')||event.ctrlKey||event.altKey||event.metaKey)return;
      if (photo) {
        if (event.key==='Escape') { event.preventDefault(); setPhoto(false); }
        return;
      }
      if(event.key==='/' && !event.target.closest?.('input,select,textarea,[contenteditable]')){
        event.preventDefault();setToolsOpen(false);setInstrument('Explore');return;
      }
      if(event.key!=='Escape')return;
      if (stateRef.current.endShot) stateRef.current.endShot();
      else if (!interfaceVisible) setInterfaceVisible(true);
      else if (instrument) setInstrument(null);
      else if(toolsOpen||measuring){setToolsOpen(false);setMeasuring(false)}
      else if (telescope) setTelescope(false);
      else if(selectedBodyId && localView)closeInspector();
      else if (!localView) switchOutlook('system');
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [photo, interfaceVisible, instrument, telescope, localView, studio, replay, toolsOpen, measuring, selectedBodyId]);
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
        if(stateRef.current.telescopeView)setSite({...initialTelescope,...savedSites.current.get(requestedMoon.id)});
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
    if (!inspected && !measureActive) return null;
    const positions = distancesAt(simDate);
    if (extra) {
      const local = catalogVector(catalogState(extra.result, catalogEpoch(simDate))) ?? extra.vector;
      positions[extra.body.id] = local.map((value, index) => value + positions[extra.body.parent][index]);
    }
    for (const id of pair) {
      if (id && !positions[id]) positions[id] = catalogPosition(id, +simDate, positions, earthElements);
    }
    return positions;
  }, [simDate, inspected?.id, measureActive, extra, pair, earthElements]);
  const waitingForMeasurement = measureActive && !catalogCurrent && pair.includes(extra?.body.id);
  const measurement = measureActive && !waitingForMeasurement && pair.every(id => vector?.[id]) ? measureDistance(vector, ...pair) : null;
  const distanceText = measurement && (unit === 'AU' ? formatAu(measurement.distanceAU) + ' AU' : whole.format(measurement.distanceKm) + ' km');
  const travelText = measurement && lightTime(measurement.lightTimeSeconds);

  useEffect(() => {
    if (!playing || replay) return;
    const range = mode === 'timeline' ? timeline : null;
    const signedRate = range ? (range.end - range.start) / 20000 * speed
      : simulationRate(rate) * (mode === 'demo' ? speed : 1);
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
  }, [playing, rate, live, timeline, mode, speed, replay]);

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
      setToolsOpen(true); setTimeOptions(true);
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
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) clearFullscreen();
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
    setVoyager(null);
    setInstrument(null);
    setTelescope(false);
    const returnToSun = helioView && target === 'system';
    choose(returnToSun ? 'Sun' : '');
    if (!returnToSun) setCameraView('Sky');
  }

  function cameraCommand(type) {
    if (telescope && (type === 'dollyIn' || type === 'dollyOut')) {
      adjustSite(previous => ({ fov: zoomTelescope(previous.fov, type === 'dollyIn' ? -0.22 : 0.22) }));
      return;
    }
    if (!localView && (type === 'dollyIn' || type === 'dollyOut')) {
      cosmicCommand.current = { direction: type === 'dollyIn' ? 'in' : 'out' };
      return;
    }
    if (type === 'reset' && localView && !telescope) return survey('System');
    if (type === 'reset' || type === 'sky') {
      choose('');
      if (type === 'sky') setCameraView('Sky');
      setTelescope(false);
    }
    stateRef.current.cameraCommand = { type };
  }

  function choose(id, tourStep = false) {
    endShot();
    setToolsOpen(false);
    setObjectPanel(null);
    pendingFocus.current = null;
    setMissionNote(null);
    setSkyNote(null);
    setActiveSatellite(null);
    if (!tourStep) setTour(false);
    setIdentified(null);
    if(bodiesById[id] && id!=='Sun'){
      setCategory('All objects');
      const layer=bodiesById[id].layer;
      if(layer)setLayers(prev=>prev[layer]?prev:{...prev,[layer]:true});
    }
    if (bodiesById[id]?.parent) setLayers(prev=>({...prev, 'Major Moons':true}));
    if (satellitesById.has(id)) setLayers(previous => previous['Earth Orbiters'] ? previous
      : { ...previous, 'Earth Orbiters': true });
    setSelected(id || null);
    setFocused(Boolean(id));
    setCameraView(id ? 'Nearby' : 'System');
  }

  function showHighlight(id) {
    const [key] = highlights[id];
    setTelescope(false);
    setMode('');
    setInstrument(null);
    setLighting('Natural');
    enableEffect(key,true);
    if (id === 'Moon') seek(Date.parse('2024-04-12T04:00Z'));
    choose(id);
    stateRef.current.cameraCommand = {type:'highlight',target:id};
  }

  function featureView(type) {
    const target=inspectorId;
    if (type==='rings') enableEffect('rings',true);
    if (type==='storms') enableEffect('lightning',true);
    if(type!=='parent') setLighting('Natural');
    setFocused(true);
    setInstrument(null);
    stateRef.current.cameraCommand={type,target};
  }

  function cometExample(id, nucleus = false) {
    setTelescope(false);
    setMode('');
    setInstrument(null);
    if (!nucleus) seek(Date.parse(encounters[id].date));
    choose(id);
    stateRef.current.cameraCommand = { type:nucleus ? 'nucleus' : 'plumes', target:id };
  }

  function shadowExample(id, utc) {
    setTelescope(false);
    setMode('');
    setInstrument(null);
    setLighting('Natural');
    setShadows(true);
    setSpinPreview(false);
    setLayers(prev => ({ ...prev, Planets:true, 'Major Moons':true }));
    seek(Date.parse(utc));
    choose(id);
    stateRef.current.cameraCommand = { type: 'sunlit', target: id };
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

  function survey(view) {
    choose('');
    setToolsOpen(false);
    setInstrument(null);
    setCameraView(view);
    stateRef.current.cameraCommand = { type: 'survey', view };
  }

  function toggleInstrument(name) {
    setToolsOpen(false);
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
    if (photo) return;
    if (telescope || measuring) {
      pick(mission.name);
      return;
    }
    setLayers(previous => ({ ...previous, Spacecraft: true, Icons: true }));
    setCategory('All objects');
    if (!localView) switchOutlook('system');
    choose(mission.name);
    setMissionNote(mission);
    setInstrument(null);
  }

  function showSatellite(satellite) {
    if (photo) return;
    const id = satelliteCatalogId(satellite);
    if (telescope || measuring) { pick(id); return; }
    if (!localView) switchOutlook('system');
    choose(id);
    setActiveSatellite(satellite);
    setLayers(previous => ({ ...previous, 'Earth Orbiters': true }));
    setInstrument(null);
  }

  function showConstellation(constellation) {
    cameraCommand('sky');
    stateRef.current.cameraCommand = { type: 'constellation', constellation };
    setLayers(previous => ({ ...previous, Constellations: true, Labels: true }));
    setSkyNote(constellation);
    setInstrument('Info');
  }

  function pick(id) {
    if (photo) return;
    if (telescope && !measuring) { setIdentified(id); return; }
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
    setPlaying(true);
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

  const phenomena = localView && !studio && !telescope && inspected && <>
    {bodiesById[inspectorId]?.parent && <div className="fly-tool-actions">
      <button onClick={()=>featureView('parent')} title="Track the parent-facing hemisphere. Drag or zoom to release.">
        {bodiesById[inspectorId].parent}-facing view
      </button>
    </div>}
    {inspectorId==='Venus' && <div role="group" aria-label="Venus explorer">
      <strong style={{fontSize:13}}>Venus explorer</strong>
      <div className="fly-tool-actions">{['Natural','Ultraviolet','Radar'].map(mode=>
        <button key={mode} aria-pressed={venus===mode} onClick={()=>setVenus(mode)}>{mode}</button>)}</div>
      <p className="fly-data-note">{venus==='Radar'
        ? 'False-colour surface with Magellan relief in HD. Use Natural lighting to see slopes.'
        : venus==='Ultraviolet' ? 'False colour · simulated UV absorption and accelerated cloud motion, inspired by Akatsuki.'
        : 'Visible light · simulated sulphuric acid clouds hide the surface. A cloud turn represents about four Earth days.'}</p>
    </div>}
    {inspectorId==='Mars' && <div role="group" aria-label="Mars dust storms">
      <strong style={{fontSize:13}}>Dust storms</strong>
      <div className="fly-tool-actions">{['Off','Regional','Global'].map(mode=>
        <button key={mode} aria-pressed={(activity.dust ? dust : 'Off')===mode} onClick={()=>{
          enableEffect('dust',mode!=='Off');
          if(mode!=='Off') setDust(mode);
        }}>{mode}</button>)}
        <button onClick={()=>featureView('sunlit')}>Sunlit view</button>
      </div>
      <p className="fly-data-note">Accelerated simulation. Storms grow and dissipate during playback.</p>
    </div>}
    {(gasGiants.has(inspectorId)||lightningWorlds.has(inspectorId)) && <div className="fly-tool-actions">
      {gasGiants.has(inspectorId) && <button onClick={()=>featureView('rings')}>Ring view</button>}
      {lightningWorlds.has(inspectorId) && !reduced && <button onClick={()=>featureView('storms')}>Lightning view</button>}
    </div>}
    {lightningWorlds.has(inspectorId) && <p className="fly-data-note">{reduced
      ? 'Lightning is hidden for reduced motion.' : 'Simulated cloud flashes are easiest to see at night during playback.'}</p>}
  </>;
  const viewOptions = <>
        {phenomena}
        <fieldset><legend>Distance scale</legend><div className="fly-tool-actions fly-scale-options">
          {outlookSteps.map(step => <button key={step.id} type="button" aria-pressed={step.id === outlookScale}
            onClick={() => {
              if (step.id !== outlookScale) switchOutlook(step.id);
              setInstrument(null);
            }}>{step.name}</button>)}
        </div></fieldset>
        <fieldset><legend>Camera View</legend><div className="fly-tool-actions">
          {['Sky', 'Nearby', 'System', 'Follow'].map(view => <button type="button" key={view} aria-pressed={cameraView === view}
            onClick={() => switchCamera(view)}>{view}</button>)}
        </div></fieldset>
        {localView && !studio && !telescope && <button type="button" onClick={openPhoto}>Photo mode</button>}
        <fieldset><legend>Graphics</legend>
          <div className="fly-tool-actions">{modes.map(choice =>
            <button type="button" key={choice} aria-pressed={choice === graphics} onClick={()=>{
              if (choice === 'Auto') setAutoTier(initialTier);
              setGraphics(choice);
            }}>{choice}</button>)}</div>
          <p className="fly-data-note">{!highDefinition ? 'Preview textures · Low detail' :
            (graphics === 'Auto' ? 'Auto · ' : '') + tier + ' detail'} · Resolution adapts to frame rate.</p>
        </fieldset>
        <label><input type="checkbox" checked={cinematic} onChange={e=>setCinematic(e.target.checked)} /> Cinematic camera</label>
        <SurfaceSettings surface={surface} setSurface={value => { setSurface(value); if (value === 'daily') choose('Earth'); }}
          surfaceStatus={surfaceStatus} highDefinition={highDefinition} setHighDefinition={setHighDefinition} />
        <fieldset><legend>Local layers</legend>
          {['Earth Orbiters', 'Major Moons'].map(name => <label key={name}>
            <input type="checkbox" checked={layers[name]} onChange={event => toggleLayer(name, event.target.checked)} /> {name}
          </label>)}
          {layers['Earth Orbiters'] && <p>Satellite trails appear near Earth when recent elements are available. <a href="satellites.html">Live satellite tracking ↗</a></p>}
        </fieldset>
      </>;

  const shooting = photo && localView && !telescope && !studio && !replay && !nasaLibrary;
  const visibleLayers = useMemo(()=>telescope && !site.guides ? {
    ...layers, Labels:false, Icons:false, Orbits:false, Trails:false, Spacecraft:false,
    'Earth Orbiters':false, 'Gentle Star Drift':false, Constellations:false, 'Constellation boundaries':false,
  } : shooting || run ? {
    ...layers, Labels:false, Icons:false, Orbits:shooting && photoPaths, Trails:shooting && photoPaths,
    'Gentle Star Drift':false, Constellations:false, 'Constellation boundaries':false, 'Oort Cloud':false,
  } : layers,[shooting,photoPaths,layers,run,telescope,site.guides]);
  stateRef.current.showPanel = !shooting && interfaceVisible && inspected && !instrument;
  stateRef.current.showHud = !shooting && interfaceVisible;
  const inspectedModel=inspected&&sceneModelFor(sourceModels,inspected.id,inspected.name,sourceCategory(inspected));
  const navigationVisible = localView && interfaceVisible && !telescope && !instrument;
  // The telescope has its own optics and location drawers. Opening the
  // general controls here would cover the eyepiece on narrow screens.
  const routeOpen = (toolsOpen || measuring) && !instrument;
  const moonScale = fullMoonOrbits || telescope || studio ? 1 : 0.5;
  const scaleHint = moonScale === 1
    ? 'Actual distances. Switch to half-distance moon orbits.'
    : 'Only moon orbits are shown at half distance. Measurements always use actual positions.';
  return <div className="fly-hud-root" data-physical="true" data-photo={shooting} data-moon-scale={moonScale} data-route-open={routeOpen} data-ui-hidden={!interfaceVisible || shooting} data-outlook={outlookScale} data-inspector-collapsed={['Toolbox', 'View Options', 'Layers', 'Observing Location'].includes(instrument)}>
    <div id="orbit-map" className="fly-canvas" ref={mapCanvas}>
    <ViewerBoundary>
      <Canvas frameloop={mapVisible && !nasaLibrary && !replay && studio?.mode!==4 && instrument !== 'Explore' ? "always" : "never"} dpr={renderDpr} gl={{ antialias: false, logarithmicDepthBuffer: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
        camera={{ fov: 48, near: 0.05, far: localView ? 1000 : 700, position: skyOverview.toArray() }}
        fallback={<p className="fly-message">WebGL is unavailable. Browse the <a href="#catalog">Solar System atlas</a>.</p>}>
        <AdaptiveResolution detailed={highDefinition} mode={graphics} tier={tier} onTier={setAutoTier} setDpr={setRenderDpr} shooting={shooting} />
        {localView ? <Scene run={run} tier={detailTier} largeMaps={detailTier === 'High'} studio={studio} stateRef={stateRef} moonScale={moonScale} selected={selectedBodyId} hovered={hovered}
          select={pick} hover={setHovered} layers={studio?{Asteroids:false,Orbits:false,Trails:false}:visibleLayers} lighting={telescope?'Natural':lighting} labels={labels} orbitDate={orbitDate}
          pair={measurement && !shooting ? pair : []} badge={badge} category={category} zoomReadout={zoomReadout} extra={extra} telescope={telescope} site={site} adjustSite={adjustSite}
          earthTexture={earthTexture} highDefinition={highDefinition}
          missionNote={missionNote} selectMission={showMission} spacecraftLabels={spacecraftLabels} constellationLabels={constellationLabels}
          earthElements={earthElements} activeSatellite={activeSatellite} selectSatellite={showSatellite} sourceModels={sourceModels} />
          : <CosmicScene key={outlookScale} scale={outlookScale} command={cosmicCommand}
            onScale={switchOutlook} voyager={voyager} selectVoyager={setVoyager} layers={layers} stateRef={stateRef} labels={cosmicLabels} dateRef={date} voyagerLabels={voyagerLabels}
            motion={playing && !matchMedia('(prefers-reduced-motion: reduce)').matches} />}
        {studio?.story?<StoryView s={studio}/>:studio?.deep?<DeepView s={studio}/>:studio?.nature?<NatureView s={studio}/>:studio&&<StudioCamera settings={studio} stateRef={stateRef} radii={studioRadii}/>}
        <DeclutterLabels selected={selectedBodyId} />
        <InspectorTelemetry id={inspectorId} dateRef={date} telemetry={telemetry}
          stateRef={stateRef} localView={localView} extra={extra} elements={earthElements} />
      </Canvas>
    </ViewerBoundary>
    </div>
    {!localView && <>{helioView ? <VoyagerLabels labels={voyagerLabels} selected={voyager} onSelect={setVoyager} />
      : <CosmicLabels scale={outlookScale} labels={cosmicLabels} />}
      <OutlookCard scale={outlookScale} onScale={switchOutlook} /></>}
    {visibleLayers.Constellations && visibleLayers.Labels && <ConstellationLabels labels={constellationLabels} />}
    <div className="fly-labels" aria-hidden="true">
      {sceneBodies.map(body => <button key={body.id} type="button" tabIndex={-1} className="fly-label"
        ref={node => { labels.current[body.id] = node; }} hidden
        data-world={body.layer} data-primary={textureIds.has(body.id)} style={{ "--orbit-tint": body.color }} data-selected={body.id === selectedBodyId} aria-label={body.id} onClick={() => pick(body.id)}
        onPointerEnter={() => setHovered(body.id)} onPointerLeave={() => setHovered(null)}>{body.id}</button>)}
    </div>
    {visibleLayers.Spacecraft && visibleLayers.Labels && visibleLayers.Icons &&
      <div className="fly-labels fly-spacecraft-labels">{catalogMissions.map(mission => <button key={mission.name}
        type="button" className="fly-label" hidden onClick={() => showMission(mission)}
        onPointerEnter={() => setHovered(mission.name)} onPointerLeave={() => setHovered(null)}
        ref={node => { spacecraftLabels.current[mission.name] = node; }}>{mission.name}</button>)}</div>}
    {measurement && <div className="fly-measure-badge" ref={badge} hidden aria-hidden="true">
      <strong>{distanceText}</strong><span> · {travelText} light time</span>
    </div>}
    {shooting && <PhotoMode target={mapCanvas} name={selectedBodyId || 'Solar System'} motion={stateRef}
      paths={photoPaths} onPaths={setPhotoPaths} close={()=>setPhoto(false)}/>}
    {!interfaceVisible && <button type="button" className="fly-restore" onClick={() => setInterfaceVisible(true)}>Show interface</button>}
    {telescope && <TelescopeHud key={selectedBodyId} site={site} motion={stateRef} body={selectedBodyId}
      surface={gasGiants.has(selectedBodyId) ? 'Cloud tops' : textureIds.has(selectedBodyId) || selectedBodyId==='Moon' ? 'Surface' : 'Illustrative surface'}
      change={adjustSite} location={() => toggleInstrument('Observing Location')} locationOpen={instrument === 'Observing Location'}
      exit={() => { setTelescope(false); setInstrument(null); }} />}
    {inspected && (!telescope || identified) && <nav className="fly-breadcrumb fly-controls" aria-label="Object hierarchy" hidden={!interfaceVisible}>
      <button type="button" onClick={() => { setTelescope(false); if (!localView) switchOutlook('system'); else survey('System'); }}>Solar System</button>
      {inspected.parentId && <><span aria-hidden="true">›</span><button type="button" onClick={() => {
        setTelescope(false); if (!localView) switchOutlook('system'); choose(inspected.parentId);
      }}>{inspected.parentId}</button></>}
      <span aria-hidden="true">›</span><span aria-current="location">{inspected.name}</span>
    </nav>}
    <nav className="fly-rail" aria-label="Map tools">
      <button type="button" title="3D Model Library" aria-label="NASA 3D Model Library" onClick={() => setNasaLibrary({})}><Mark name="model"/></button>
      <button type="button" title="Event timeline · NASA replays" aria-label="Event timeline" onClick={() => {setTour(false);setReplay(true)}}><Mark name="time"/></button>
      <button type="button" title="Search" aria-label="Search" aria-expanded={instrument === 'Explore'} onClick={() => toggleInstrument('Explore')}><Mark name="find"/></button>
      <button type="button" title="Measure Distance" aria-label="Measure Distance from toolbar" aria-pressed={measuring}
        onClick={() => { if (!localView) switchOutlook('system'); setMeasuring(!measuring); }}><Mark name="measure"/></button>
      <button type="button" title="Reset View" aria-label="Reset View from toolbar" onClick={() => {
        setTelescope(false); if (!localView) switchOutlook('system'); else cameraCommand('reset');
      }}><Mark name="reset"/></button>
      <button type="button" data-local-only title="Info" aria-label="Info" aria-expanded={instrument === 'Info'} onClick={() => toggleInstrument('Info')}><Mark name="info"/></button>
      <button type="button" title="Layers" aria-label="Layers" aria-expanded={instrument === 'Layers'} onClick={() => toggleInstrument('Layers')}><Mark name="layers"/></button>
      <button type="button" title="Zoom in" aria-label="Quick zoom in" onClick={() => cameraCommand('dollyIn')}><Mark name="plus"/></button>
      <button type="button" title="Zoom out" aria-label="Quick zoom out" onClick={() => cameraCommand('dollyOut')}><Mark name="minus"/></button>
      <button type="button" data-local-only title="Lighting" aria-label="Lighting options" aria-expanded={instrument === 'Lighting'} onClick={() => toggleInstrument('Lighting')}><Mark name="light"/></button>
      <button type="button" title={fullscreen ? 'Exit full screen' : 'Full screen'}
        aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} aria-pressed={fullscreen} onClick={toggleFullscreen}><Mark name="expand"/></button>
      <button type="button" title="Toolbox and view options" aria-label="Toolbox and view options"
        aria-expanded={['Toolbox', 'View Options'].includes(instrument)}
        onClick={() => setInstrument(['Toolbox', 'View Options'].includes(instrument) ? null : 'View Options')}><Mark name="settings"/></button>
    </nav>
    {instrument === 'Explore' && <ExploreCatalog choose={id => { if (!localView) switchOutlook('system'); if (telescope) pick(id); else choose(id); setInstrument(null); }}
      showMission={showMission} showSatellite={showSatellite} showConstellation={showConstellation} close={() => setInstrument(null)} />}
    {instrument && instrument !== 'Explore' && <aside className="fly-instruments fly-controls" aria-label={instrument}
      style={telescope ? {maxHeight:'calc(100% - var(--hud-time-height, 114px) - 164px)'}
        : ['Lighting','View Options'].includes(instrument) ? {maxHeight:'calc(100% - var(--hud-time-height, 114px) - 44px)'} : undefined}>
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
        {localView && !studio && <label><input type="checkbox" checked={activity.rings}
          onChange={e=>enableEffect('rings',e.target.checked)}/> Planetary rings</label>}
        <p>Trails follow planets, moons, spacecraft and satellites. Orbits trace dwarf planets, asteroids and comets. Zoom in to see local trails.</p>
        {localView && !studio && <>
          <h3 style={{fontSize:15,margin:'9px 0 4px'}}>Comets near the Sun</h3>
          <div className="fly-tool-actions">
            {Object.entries(encounters).map(([id, row]) =>
              <button key={id} onClick={() => cometExample(id)}>{row.label}</button>)}
          </div>
          <p className="fly-data-note">Jump to perihelion and pause. Choose Live to return to today.</p>
        </>}
        <label>Lighting <select value={lighting} onChange={event => setLighting(event.target.value)}>
          {lightingModes.map(([mode, name]) => <option value={mode} key={mode}>{name}</option>)}
        </select></label>
        {(layers.Spacecraft || layers['Earth Orbiters']) && <p>Earth satellites use recent orbital elements. Selected spacecraft use JPL Horizons trajectories. Historical transfers are marked as illustrations.</p>}
      </>}
      {instrument === 'Lighting' && <fieldset>
        <legend>Illumination</legend>
        {lightingModes.map(([mode, name, description]) => <label key={mode} title={description}>
          <input type="radio" name="map-lighting" checked={lighting === mode} onChange={() => setLighting(mode)} /> {name}
        </label>)}
        <hr style={{border:0,borderTop:"1px solid #ffffff26",margin:"8px 0"}} />
        <label><input type="checkbox" checked={adapt} onChange={e => setAdapt(e.target.checked)} /> Auto exposure</label>
        <label><input type="checkbox" checked={adaptSky} disabled={!adapt || lighting==='Flood' || !!studio}
          onChange={e=>{setAdaptSky(e.target.checked);savePreference('star-exposure',e.target.checked?'on':'off');}} /> Adaptive star exposure</label>
        <label><input type="checkbox" checked={galaxy} onChange={e => setGalaxy(e.target.checked)} /> Milky Way</label>
        <label><input type="checkbox" checked={shadows} disabled={lighting === 'Flood'}
          onChange={e => setShadows(e.target.checked)} /> Eclipse shadows</label>
        {lighting === 'Flood' && <small>Flood lighting removes surface shadows.</small>}
        {!studio && localView && <>
          <h3 style={{fontSize:15,margin:'12px 0 5px'}}>Close-up effects</h3>
          {Object.entries(effects).map(([key,name])=><label key={key}>
            <input type="checkbox" checked={activity[key] && !(key==='lightning' && reduced)}
              disabled={key==='lightning' && reduced} onChange={e=>enableEffect(key,e.target.checked)}/> {name}
          </label>)}
          <p className="fly-data-note">Weather effects are simulations, not current observations. {reduced && 'Reduced motion hides lightning and stops cloud motion.'}</p>
          <div className="fly-tool-actions">
            {['Earth','Jupiter','Saturn','Io','Enceladus','Moon'].map(id=>
              <button type="button" key={id} onClick={()=>showHighlight(id)}>
                {highlights[id][0]==='aurora' ? id+' aurora' : id==='Moon' ? 'Earthshine · Apr 2024' : id==='Io' ? 'Io plumes' : 'Enceladus jets'}
              </button>)}
          </div>
          <p className="fly-data-note">These views enable natural lighting and the selected effect. Colour, scale and motion are illustrative. Earthshine pauses time.</p>
          <h3 style={{fontSize:15,margin:"10px 0 4px"}}>Explore eclipses</h3>
          <div className="fly-tool-actions">
            <button onClick={() => shadowExample('Earth','2024-04-08T18:17Z')}>Solar · 8 Apr 2024</button>
            <button onClick={() => shadowExample('Moon','2025-03-14T06:59Z')}>Lunar · 14 Mar 2025</button>
            <button onClick={() => shadowExample('Jupiter','2021-08-15T15:20Z')}>Jupiter · 15 Aug 2021</button>
          </div>
          <p className="fly-data-note">Examples pause time and inspection spin. Press Play to follow the shadow or Live to return to now. Shadows use true distances even at half moon spacing.</p>
        </>}
        <details><summary>Sky & shadow data</summary>
          <p className="fly-data-note"><a href="https://svs.gsfc.nasa.gov/4851/" target="_blank" rel="noreferrer">NASA SVS · Deep Star Maps 2020 ↗</a> · 5,044 stars from XHIP via <a href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noreferrer">D3-Celestial ↗</a>. Brightness is illustrative.</p>
          <p className="fly-data-note">Shadows use orbital positions and spherical bodies. Some moon orbits are estimates. Eclipse timing and colors are approximate.</p>
        </details>
      </fieldset>}
      {instrument === 'Toolbox' && <>
        <div className="fly-tool-actions">
          <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare Size</button>
          <button type="button" aria-pressed={measuring} onClick={() => { setMeasuring(!measuring); setInstrument(null); }}>Distance Tool</button>
          {(telescope || !selectedBodyId || telescopeBodies.some(body => body.id === selectedBodyId)) &&
            <button type="button" aria-pressed={telescope} onClick={() => telescope ? setTelescope(false) : openTelescope(selectedBodyId)}>Telescope Mode</button>}
        </div>
        {compare && <SizeComparison selected={selectedBodyId} />}
        <label><input type="checkbox" checked={layers['Gentle Star Drift']} onChange={event =>
          toggleLayer('Gentle Star Drift', event.target.checked)} /> Camera Drift</label>
        {telescope && <TelescopeControls body={selectedBodyId} bodies={telescopeBodies} site={site}
          onBody={openTelescope} change={adjustSite} exit={() => setTelescope(false)} /> }
        {telescope && moonStatus && <p role="status">{moonStatus}</p>}
      </>}
      {instrument === 'Observing Location' && telescope && <>
        <TelescopeControls body={selectedBodyId} bodies={telescopeBodies} site={site}
          onBody={openTelescope} change={adjustSite}
          apply={() => setInstrument(null)}
          exit={() => { setTelescope(false); setInstrument(null); }} />
        {moonStatus && <p role="status">{moonStatus}</p>}
      </>}
      {instrument === 'View Options' && viewOptions}
      {instrument === 'Info' && (activeSatellite
        ? <SatelliteDetails satellite={activeSatellite} elements={earthElements[activeSatellite.id]} date={simDate} loading={orbitLoading} />
        : skyNote ? <ConstellationDetails constellation={skyNote} />
        : missionNote?.waypoints ? <SpacecraftDetails mission={missionNote} date={simDate}
          earth={distancesAt(simDate).Earth} />
          : selected ? <p>{selected.id} is focused. Its distances and profile appear in the body panel.</p>
            : <p>Select a world to see its distances and profile. Drag to orbit the camera and scroll to zoom.</p>)}

    </aside>}
    {navigationVisible && <>
      <nav className="flight-command" aria-label="Flight navigation">
        <button aria-expanded={routeOpen} aria-controls="flight-options" onClick={() => {
          if (measuring) setMeasuring(false);
          setToolsOpen(!routeOpen);
        }}><Mark name="menu"/> Controls</button>
        <button onClick={() => toggleInstrument('Explore')} aria-label="Find a destination"><Mark name="find"/> Explore <kbd>/</kbd></button>
        {inspected && !studio && <button type="button" aria-label="Photo mode" title="Photo mode" onClick={openPhoto}><Mark name="camera"/> Photo</button>}
        {!inspected&&!routeOpen&&<button className="quick-stories" onClick={()=>{setTour(false);setReplay('stories')}}><Mark name="play"/> Stories</button>}
        {tour && <button onClick={() => setTour(false)}>Pause tour</button>}
        {!inspected && <button onClick={() => setFullMoonOrbits(v => !v)} aria-pressed={moonScale === 1}
          className="scale-mode" aria-label="Full moon distances" title={scaleHint} disabled={telescope || !!studio}><Mark name="scale"/><span>{moonScale === 1 ? 'True scale' : 'Moons ½×'}</span></button>}
      </nav>
      {!inspected && !routeOpen && <nav className="flight-views" aria-label="Solar viewing angles">
        {['System','Inner','Polar','Edge'].map(view => <button key={view} aria-pressed={cameraView===view} onClick={() => survey(view)}
          title={{System:'Full system',Inner:'Inner planets',Polar:'Above the orbital plane',Edge:'Along the orbital plane'}[view]}>{view}</button>)}
      </nav>}
    </>}
    <div id="flight-options" className="fly-tools" onToggle={event => {
      if (event.target.tagName === 'DETAILS' && event.target.open && event.target.parentElement === event.currentTarget) {
        for (const panel of event.currentTarget.querySelectorAll(':scope > details[open]')) {
          if (panel !== event.target) panel.open = false;
        }
      }
    }}>
      <section className="fly-controls fly-location" aria-label="Solar System navigation">
        <h2>Solar System</h2>
        {localView&&!telescope&&<button type="button" style={{display:'block',marginBottom:6}} onClick={()=>{
          setTour(false);setToolsOpen(false);setMeasuring(false);setStudio(deepStart(+simDate));
        }}>Deep space</button>}
        {localView&&!telescope&&<button type="button" style={{display:'block',marginBottom:6}} onClick={()=>{
          setTour(false);setToolsOpen(false);setMeasuring(false);setStudio(makeStudio(selectedBodyId));
        }}>Flight studio</button>}
        {localView&&!telescope&&<button type="button" style={{display:"block",marginBottom:6}} onClick={()=>{setTour(false);setToolsOpen(false);setMeasuring(false);setStudio(natureStart())}}>Space phenomena</button>}
        <button type="button" style={{display:'block',marginBottom:6}} onClick={()=>{setTour(false);setToolsOpen(false);setReplay('desk')}}>Mission desk</button>
        <button type="button" onClick={()=>{setTour(false);setReplay('tracking')}}>Tracking &amp; events</button>
        <button style={{display:"block",marginBlock:6}} type="button" onClick={() => {setTour(false);setReplay(true)}}>Event timeline</button>
        <button style={{marginRight:4,marginBottom:8}} type="button" onClick={()=>{setTour(false);setReplay('Moon')}}>Surface explorer</button>
        <button type="button" onClick={()=>{setTour(false);setReplay('Sun')}}>Solar observatory</button>
        <div className="fly-location-controls">
        <label htmlFor="fly-target">Locate</label>
        <select id="fly-target" value={selectedBodyId ?? ''} onChange={event => { setTelescope(false); choose(event.target.value); }}>
          <option value="">Solar System</option>
          {[...CELESTIAL_REGISTRY.values()].filter(item => !item.id.startsWith('belt-') || item.id === selectedBodyId)
            .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button type="button" aria-pressed={moonScale === 1} title={scaleHint} disabled={telescope || !!studio}
          onClick={() => setFullMoonOrbits(v => !v)}>{moonScale === 1 ? 'True scale' : 'Moons ½×'}</button>
        </div>
      </section>
      <button className="fly-controls fly-distance-toggle" type="button" aria-pressed={measuring}
        onClick={() => setMeasuring(!measuring)}>Measure Distance</button>
      {measuring && <section className="fly-controls fly-measure" aria-label="Distance measurement">
        <div className="fly-measure-fields">
          {pair.map((id, index) => <label key={index}>{index === 0 ? 'From' : 'To'}
            <select aria-label={index === 0 ? 'From body' : 'To body'} value={id} onChange={event => setEndpoint(index, event.target.value)}>
              <option value="">Pick a body</option>
              {[...CELESTIAL_REGISTRY.values()].filter(item => !item.id.startsWith('belt-') || pair.includes(item.id))
                .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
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
        {moonScale !== 1 && pair.some(id => bodiesById[id]?.parent || id === extra?.body.id) &&
          <p>Moon paths are drawn at half distance. Readings and light time use actual distances.</p>}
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
    {inspected && (!telescope || identified) && <aside className="fly-details fly-inspector fly-controls" aria-label={inspected.id + ' details'}
      style={{ '--body-accent': inspected.trailColor }}>
      <div className="fly-body-heading">
        <h3><span aria-hidden="true" />{inspected.name}</h3>
        <button type="button" onClick={closeInspector} aria-label="Close body details">×</button>
      </div>
      <div className="fly-object-tabs" role="group" aria-label="Object panels">
        {['Info', 'Toolbox', 'View Options'].map(tab => <button type="button" key={tab}
          aria-pressed={objectTab === tab} onClick={() => setObjectTab(tab)}>{tab}</button>)}
      </div>
      {objectTab === 'Toolbox' && <div className="fly-object-toolbox">
        {comparisonRadius > 0 && <button type="button" aria-expanded={Boolean(objectPanel?.id === inspectorId && objectPanel.compareOpen)}
          onClick={() => setObjectTab('Toolbox', !(objectPanel?.id === inspectorId && objectPanel.compareOpen))}>
          <span aria-hidden="true">◫</span><strong>Compare Size</strong><span aria-hidden="true">›</span>
        </button>}
        {comparisonRadius > 0 && objectPanel?.id === inspectorId && objectPanel.compareOpen &&
          <SizeComparison key={inspectorId} selected={inspectorId}
            object={{ id: inspectorId, name: inspected.name, radius: comparisonRadius, spanMeters: objectSpan }} />}
        <button type="button" onClick={() => {
          if (!localView) switchOutlook('system');
          setEndpoint(0, inspected.id); setMeasuring(true);
        }}><span aria-hidden="true">↔</span><strong>Distance Tool</strong><span aria-hidden="true">›</span></button>
        {canObserveSurface && <button type="button" onClick={() => openTelescope(inspected.id)}>
          <span aria-hidden="true">⊙</span><strong>Telescope Mode</strong><span aria-hidden="true">›</span>
        </button>}
      </div>}
      {objectTab === 'View Options' && viewOptions}
      {objectTab === 'Info' && <>
      {localView && !studio && !telescope && <DirectorPanel id={inspected.id} powered={!!missionById.get(inspected.id)?.waypoints}
        ready={Boolean(selected || inspected.id?.startsWith('belt-') || (inspected.category==='spacecraft' &&
          (stateRef.current.telemetryVectors?.[inspected.id] || catalogPosition(inspected.id,+simDate,distancesAt(simDate),earthElements))))}
        run={run} play={playShot} stop={endShot}/>}
      <div className="object-feature">
      <button type="button" onClick={() => setNasaLibrary({name:inspectedModel?.name??''})}><Mark name="model"/>{inspectedModel?'Inspect 3D model':'Model library'}</button>
      {inspectedModel?.illustration&&<small>Illustration</small>}
      {localView && !studio && !telescope && highlights[inspected.id] &&
        <button type="button" onClick={()=>showHighlight(inspected.id)} title={highlights[inspected.id][2]}>
          {highlights[inspected.id][1]}</button>}
      {['Voyager 1','Voyager 2','Cassini–Huygens','Parker Solar Probe'].includes(inspected.id)&&
       <button type="button" onClick={()=>{setTour(false);setTelescope(false);setStudio(startStory(inspected.id==='Parker Solar Probe'?3:inspected.id==='Cassini–Huygens'?6:7))}}><Mark name="play"/>Story</button>}
      </div>
      {phenomena}
      {localView && !telescope && bodies.some(b=>b.parent===inspected.id) &&
        <div className="moon-jumps" style={{display:'flex',flexWrap:'wrap',gap:5,marginBlock:10}}>
          <button onClick={()=>{
            setCategory('All objects');
            setLayers(prev=>({...prev,'Major Moons':true,Labels:true,Planets:true}));
            cameraCommand('moons');
          }}>Moon system</button>
          {bodies.filter(b=>b.parent===inspected.id).map(b=>
            <button key={b.id} onClick={()=>{setCategory('All objects');choose(b.id)}}>{b.id}</button>)}
        </div>}
      {localView && !telescope && bodiesById[inspected.id]?.parent &&
        <button onClick={()=>{setCategory('All objects');choose(bodiesById[inspected.id].parent);cameraCommand('moons')}}>← {bodiesById[inspected.id].parent} moons</button>}
      {(moonRanges[inspected.id] || inspected.id==='Moon') && <MoonStatus id={inspected.id}/>}
      {['Sun','Earth','Mars','Moon'].includes(inspected.id)&&<button style={{display:'block',marginBottom:10}} onClick={()=>{setTour(false);setReplay(inspected.id)}}>{inspected.id==='Sun'?'Solar observatory':'Surface explorer'}</button>}
      {airFacts[inspected.id]&&<details style={{marginBlock:10}}>
        <summary style={{cursor:'pointer'}}>{gasGiants.has(inspected.id)?'Atmosphere & rings':'Atmosphere'}</summary>
        <p>{airFacts[inspected.id]} Limb colour and thickness are illustrative.</p>
        <a href={'https://science.nasa.gov/'+inspected.id.toLowerCase()+'/facts/'} target="_blank" rel="noreferrer">NASA · Planet facts</a>
        {gasGiants.has(inspected.id)&&<>
          <p>{{Jupiter:'Halo, main ring and overlapping Amalthea and Thebe gossamer rings. Dust extends to 221,900 km.',
            Saturn:'C ring begins at 74,491 km, B at 91,975 km. The Cassini Division separates B from A. Pan orbits in the Encke Gap. Look beyond A for the thin F ring.',
            Uranus:'Ten narrow bands from ring 6 to the eccentric epsilon ring at 51,149 km.',
            Neptune:'Galle, Le Verrier, Lassell, Arago and Adams. Four bright arcs mark the outer ring at 62,933 km.'}[inspected.id]}</p>
          <p className="fly-data-note">Radii from the planet’s centre. Fine widths and brightness are enhanced. Arc positions and particles are illustrative.</p>
          <a href={'https://pds-rings.seti.org/'+inspected.id.toLowerCase()+'/'+inspected.id.toLowerCase()+'_tables.html'} target="_blank" rel="noreferrer">NASA PDS · Ring tables ↗</a>
        </>}
        {inspected.id==='Venus' && <p>UV features trace the fast cloud tops, not the slow rocky surface. <a href="https://global.jaxa.jp/projects/sas/planet_c/" target="_blank" rel="noreferrer">JAXA · Akatsuki ↗</a></p>}
        {inspected.id==='Mars' && <p>Most storms stay local. Occasionally dust spreads around the planet. <a href="https://www.nasa.gov/solar-system/the-fact-and-fiction-of-martian-dust-storms/" target="_blank" rel="noreferrer">NASA · Martian dust ↗</a></p>}
      </details>}
      {localView && (highlights[inspected.id] || cloudJets[inspected.id] || inspected.category==='moon') &&
        <details style={{marginBlock:10}}>
          <summary style={{cursor:'pointer'}}>Light & motion</summary>
          {inspected.category==='moon' && <p className="fly-data-note">{rotationNote(inspected.id)}</p>}
          {lightningWorlds.has(inspected.id) && <p className="fly-data-note">{{Earth:'Brief flashes illuminate tropical storm clouds.',Jupiter:'Galileo observed lightning in temperate storms. Juno also saw it at high latitudes.',Saturn:'The broad northern storm belt recalls Cassini’s 2011 images.'}[inspected.id]} Flash sizes and intervals are illustrative.</p>}
          {highlights[inspected.id] && <p className="fly-data-note">{highlights[inspected.id][2]} <a href={'https://science.nasa.gov/'+highlights[inspected.id][3]+'/'} target="_blank" rel="noreferrer">NASA ↗</a></p>}
          {cloudJets[inspected.id] && <p className="fly-data-note">Cloud belts drift at different rates by latitude. {inspected.id==='Saturn'?'The broad equatorial jet moves eastward.':inspected.id==='Jupiter'?'Adjacent jets can flow in opposite directions.':'Equatorial winds reverse at higher latitudes.'}</p>}
          {bodiesById[inspected.id]?.parent && <p className="fly-data-note">Natural lighting estimates light reflected by {bodiesById[inspected.id].parent} from its phase, reflectivity and true distance. Brightness is enhanced to show faint detail.</p>}
          <p className="fly-data-note">Adjust these illustrations in Lighting options. Pause time to stop the animation.</p>
        </details>}
      {inspected.id==='Perseverance' && <p>Jezero landing site marker · not the rover’s current traverse.</p>}
      {inspected.id==='Mars Reconnaissance Orbiter' && <p>High-resolution Mars-relative track Dec 2026 through 30 Jan 2027. Earlier samples only illustrate the transfer or Mars vicinity.</p>}
      {inspected.id==='Hubble Space Telescope' && !catalogPosition(inspected.id,+simDate,distancesAt(simDate),earthElements) && <p>{orbitLoading?'Loading Hubble orbit…':'No recent orbital elements for this date.'}</p>}
      {(inspected.id === 'Earth' || closeupRanges[inspected.id]) && <p className="fly-data-note">{inspected.id === 'Earth' ? 'Cloud' : 'Close-up'} texture adapted from <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>}
      {inspected.id === 'Sun' && <p className="fly-data-note">NASA STEREO and SDO · 30 Dec 2011 · 304 Å. This ultraviolet map uses false color. The corona, flare timing and plasma loops are illustrative.</p>}
      {localView && !studio && bodiesById[inspected.id] && <span key={inspected.id} style={{display:'block'}} className="fly-data-note"
        ref={node => {stateRef.current.shadowLabel = node;}} />}
      {localView && !studio && encounters[inspected.id] && <>
        <div className="fly-tool-actions">
          <button onClick={() => cometExample(inspected.id)}>Tails · {encounters[inspected.id].label}</button>
          <button onClick={() => cometExample(inspected.id,true)}>Nucleus</button>
        </div>
        <p className="fly-data-note">The blue ion tail points away from the Sun. Slower dust curves behind the comet. Both fade far from the Sun. Orbit from JPL elements · tail length and brightness are illustrative.</p>
      </>}
      <LightingCredit id={inspected.id} />
      <InspectorData item={inspected} telemetry={telemetry} sourceModel={textureIds.has(inspected.id) && inspected.id !== 'Sun' ? null : inspectedModel} />

      {activeSatellite && <button type="button" onClick={() => setInstrument('Info')}>Earth ground track</button>}
      {missionById.get(inspected.id)?.waypoints && !positionOnMission(missionById.get(inspected.id), +simDate) &&
        <button type="button" onClick={() => {
          const stops = missionById.get(inspected.id).waypoints;
          const nearest = +simDate < stops[0].time ? stops[0].time : stops.at(-1).time;
          showDate(nearest);
        }}>Jump to available trajectory</button>}
      <div className="fly-body-actions">
        {inspected.id === 'Sun' && <button type="button" className="fly-open-heliosphere"
          onClick={() => switchOutlook('heliosphere')}>Heliosphere</button>}
        {atlasIds.has(inspected.id.toLowerCase()) && <button type="button" data-object={inspected.id.toLowerCase()}>Full profile ↗</button>}
        {helioView && voyager && <button type="button" onClick={() => {
          const id = voyager.name;
          switchOutlook('system');
          choose(id);
        }}>Open in Solar System</button>}
        {!telescope && <button type="button" onClick={() => cameraCommand('dollyIn')}>Zoom in</button>}
        {focused && orientations[inspected.id] && !telescope && <button type="button" onClick={() => setSpinPreview(!spinPreview)}>
          {spinPreview ? 'Pause planet spin' : 'Play planet spin'}
        </button>}
      </div>
      </>}
    </aside>}
    {nasaLibrary && <NasaModelLibrary initialName={nasaLibrary.name} close={() => setNasaLibrary(null)} />}
    {studio?.story?<StoryPanel s={studio} change={setStudio} close={()=>{setStudio(null);setReplay("stories")}}/>:studio?.deep?<DeepPanel s={studio} change={setStudio} close={()=>setStudio(null)}/>:studio?.nature?<NaturePanel s={studio} change={setStudio} close={()=>setStudio(null)}/>:studio&&<FlightPanel settings={studio} change={setStudio} close={()=>setStudio(null)}/>}
    {(replay==='desk'||replay==='stories')?<MissionDesk storiesOpen={replay==='stories'} fly={m=>{setReplay(false);setTelescope(false);setMeasuring(false);if(!localView)switchOutlook('system');setStudio(startStory(m))}} date={+simDate} close={()=>setReplay(false)} jump={(id,time)=>{setReplay(false);setTelescope(false);setMeasuring(false);if(!localView)switchOutlook('system');setInstrument(null);setCategory('All objects');setLayers(old=>({...old,Spacecraft:true,Icons:true}));showDate(time);choose(id);setMissionNote(missionById.get(id))}}/>:replay==='tracking'?<Tracking date={+simDate} close={()=>setReplay(false)}
      jump={(id,time)=>{setReplay(false);setTelescope(false);setMeasuring(false);showDate(time);choose(id)}}/>:replay && <Replay tool={replay} close={() => setReplay(false)} />}
    <TimeArc barRef={timeBar} date={simDate} live={live} playing={playing} rate={rate} mode={mode} speed={speed}
      onLive={goLive} onRate={setRateControl} onStep={step} onPlay={() => {
        if (playing) setLive(false);
        else if (mode === 'timeline' && timeline && +date.current >= timeline.end) seek(timeline.start);
        setPlaying(!playing);
      }} />
  </div>;
}

const mount = document.querySelector('#solar-flight-viewer');
if (mount) createRoot(mount).render(<Viewer />);
