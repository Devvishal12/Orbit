import { Quaternion, Vector3 } from 'three';
import { earthSatellites, satellitePosition } from './earth-satellites.mjs';
import { bodies as atlas } from '../ORBIT/data.js';
import { au, bodies, day, julianDate, j2000, orientations } from './ephemeris.mjs';
import { missions, positionOnMission } from './scene-overlays.jsx';

const descriptions = new Map(atlas.map(item => [item.id, item.description]));
const dwarf = new Set(['Pluto', 'Ceres', 'Eris', 'Makemake', 'Haumea']);
const extraSpins = {
  Sun: [7.25, 609.12], Moon: [6.68, 655.72], Ceres: [4, 9.074], Eris: [null, 25.9],
  Makemake: [null, 22.83], Haumea: [null, 3.9155], Vesta: [27.5, 5.342], Pallas: [84, 7.813],
  Bennu: [175, 4.296], Ryugu: [171.6, 7.6326], Apophis: [null, null], Halley: [null, null],
};

const nasaPreviews = {
  "Eris": "https://images-assets.nasa.gov/image/PIA17307/PIA17307~medium.jpg",
  "Vesta": "https://images-assets.nasa.gov/image/PIA14778/PIA14778~small.jpg",
  "67P": "https://images-assets.nasa.gov/image/PIA18423/PIA18423~thumb.jpg",
  "Rhea": "https://images-assets.nasa.gov/image/PIA11630/PIA11630~small.jpg",
  "Dione": "https://images-assets.nasa.gov/image/PIA12751/PIA12751~small.jpg",
  "James Webb Space Telescope": "https://images-assets.nasa.gov/image/GSFC_20161102_2016-21507_012/GSFC_20161102_2016-21507_012~medium.jpg",
  "Perseverance": "https://images-assets.nasa.gov/image/PIA24542/PIA24542~medium.jpg",
  "Sun": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0171.jpg",

  "Moon": "https://images-assets.nasa.gov/image/as17-152-23311/as17-152-23311~medium.jpg",
  "Phobos": "https://images-assets.nasa.gov/image/PIA10368/PIA10368~medium.jpg",
  "Deimos": "https://images-assets.nasa.gov/image/PIA11826/PIA11826~small.jpg",
  "Oberon": "https://images-assets.nasa.gov/image/PIA00034/PIA00034~thumb.jpg",
  "Titania": "https://images-assets.nasa.gov/image/PIA00039/PIA00039~small.jpg",
  "Triton": "https://images-assets.nasa.gov/image/PIA02246/PIA02246~thumb.jpg",
  "Charon": "https://images-assets.nasa.gov/image/PIA19968/PIA19968~medium.jpg",
  "Halley": "https://images-assets.nasa.gov/image/PIA17485/PIA17485~small.jpg",
  "Apophis": "https://images-assets.nasa.gov/image/PIA23195/PIA23195~small.jpg",
  "Voyager 1": "https://images-assets.nasa.gov/image/PIA04927/PIA04927~thumb.jpg",
  "Voyager 2": "https://images-assets.nasa.gov/image/PIA22915/PIA22915~small.jpg",
  "Hubble Space Telescope": "https://images-assets.nasa.gov/image/PIA18165/PIA18165~medium.jpg",
  "Juno": "https://images-assets.nasa.gov/image/PIA16869/PIA16869~medium.jpg",
  "Europa Clipper": "https://images-assets.nasa.gov/image/PIA26433/PIA26433~medium.jpg",
  "New Horizons": "https://images-assets.nasa.gov/image/PIA22190/PIA22190~small.jpg",
  "Mars Reconnaissance Orbiter": "https://images-assets.nasa.gov/image/PIA07245/PIA07245~medium.jpg"
};

const missionSummaries = {
  'Psyche spacecraft': 'The spacecraft uses solar electric propulsion to reach asteroid 16 Psyche. A magnetometer, imagers and a spectrometer will help reveal how this metal-rich world formed.',
  Lucy: 'Lucy visits asteroids that travel along Jupiter’s orbit. These Trojan swarms preserve clues to the early migration of the giant planets.',
  BepiColombo: 'Two orbiters travel together to Mercury. One will map its surface and interior while the other studies its magnetic environment.',
  'Solar Orbiter': 'Repeated encounters with Venus tilt the spacecraft’s orbit, giving its telescopes a view of the Sun’s polar regions.',
  'Pioneer 10': 'The first spacecraft to cross the asteroid belt and visit Jupiter, Pioneer 10 measured the planet’s intense radiation belts.',
  'Pioneer 11': 'A Jupiter gravity assist sent Pioneer 11 toward Saturn, where it crossed the ring plane and measured the magnetic field.',
  'Voyager 1': 'After flying past Jupiter and Saturn, Voyager 1 crossed the heliopause in 2012. It samples particles and fields in interstellar space.',
  'Voyager 2': 'Voyager 2 flew past all four giant planets and crossed the heliopause in 2018.',
  'James Webb Space Telescope': 'An infrared observatory near Sun–Earth L2 that studies the early universe, star formation and exoplanet atmospheres.',
  'Parker Solar Probe': 'Repeated Venus flybys lower the spacecraft’s perihelion so it can sample the solar corona and young solar wind.',
  'Juno': 'Juno uses a polar orbit to investigate Jupiter’s interior, magnetic field and atmosphere.',
  'Europa Clipper': 'Europa Clipper will make repeated flybys of Europa to investigate whether its subsurface ocean could support life.',
  'New Horizons': 'The spacecraft flew past Pluto in 2015 and Arrokoth in 2019, then continued through the Kuiper Belt.',
  'Mars Reconnaissance Orbiter': 'The orbiter examines Mars from orbit and relays data for missions on the surface.',
};
const flightMetadata = {
  'Psyche spacecraft': ['2023-10-13','Psyche','Asteroid mission'],
  Lucy: ['2021-10-16','Sun','Trojan asteroid mission'],
  BepiColombo: ['2018-10-20','Mercury','Mercury mission',null,'ESA / JAXA'],
  'Solar Orbiter': ['2020-02-10','Sun','Solar observations',null,'ESA / NASA'],
  'Pioneer 10': ['1972-03-03','Sun','Contact ended in 2003'],
  'Pioneer 11': ['1973-04-06','Sun','Contact ended in 1995'],
  'Voyager 1': ['1977-09-05', 'Sun', 'Interstellar mission', 'PIA17046'],
  'Voyager 2': ['1977-08-20', 'Sun', 'Interstellar mission', 'PIA17046'],
  'James Webb Space Telescope': ['2021-12-25', 'Earth', 'Operating at Sun–Earth L2', 'PIA24492', 'NASA / ESA / CSA'],
  'Hubble Space Telescope': ['1990-04-24', 'Earth', 'Operational', 'PIA01906', 'NASA / ESA'],
  'Parker Solar Probe': ['2018-08-12', 'Sun', 'Solar observations', 'PIA22944'],
  'Juno': ['2011-08-05', 'Jupiter', 'Jupiter mission', 'PIA19635'],
  'Europa Clipper': ['2024-10-14', 'Europa', 'Cruise to Jupiter', 'PIA26408'],
  'New Horizons': ['2006-01-19', 'Pluto', 'Kuiper Belt mission', 'PIA09113'],
  'Perseverance': ['2020-07-30', 'Mars', 'Exploring Jezero Crater', 'PIA24420'],
  'Mars Reconnaissance Orbiter': ['2005-08-12', 'Mars', 'Mars orbital science and relay', 'PIA04246'],
};

export const supplementalMissions = [
  { name: 'Hubble Space Telescope', parent: 'Earth', modeled: 'earthOrbit', start: '1990-04-25', description: 'An Earth-orbiting observatory that studies the universe in ultraviolet, visible and near-infrared light.' },
  { name: 'Perseverance', parent: 'Mars', modeled: 'surface', start: '2021-02-18', description: 'A rover exploring Jezero Crater and collecting Martian rock samples.' },
];

export const catalogMissions = [...missions, ...supplementalMissions];

/**
 * @typedef {{id:string,name:string,category:'sun'|'planet'|'dwarf'|'moon'|'asteroid'|'comet'|'spacecraft',
 * parentId:string|null,description:string,agency:string|null,launchDate:string|null,status:string|null,
 * radiusKm:number|null,axialTiltDeg:number|null,siderealRotationHours:number|null,orbitalPeriodDays:number|null,
 * imageUrl:string|null,localImage:string|null,trailColor:string,approximate:boolean}} CelestialItem
 */

/** @type {Map<string, CelestialItem>} */
export const CELESTIAL_REGISTRY = new Map();
for (const body of bodies) {
  const category = body.id === 'Sun' ? 'sun' : body.parent ? 'moon' : dwarf.has(body.id) ? 'dwarf'
    : body.layer === 'Asteroids' ? 'asteroid' : body.layer === 'Comets' ? 'comet' : 'planet';
  const spin = orientations[body.id];
  const [tilt, period] = extraSpins[body.id] ?? [];
  const name = body.id === 'Halley' ? 'Halley’s Comet' : body.id;
  const image = { Earth: 'PIA18033', Mars: 'PIA04304', Jupiter: 'PIA22946', Saturn: 'PIA11141',
    Neptune: 'PIA01492', Uranus: 'PIA18182', Venus: 'PIA00271', Mercury: 'PIA15160', Pluto: 'PIA19948',
    Europa: 'PIA19048', Titan: 'PIA14913', Io: 'PIA02308', Ganymede: 'PIA00716', Callisto: 'PIA03456',
    Bennu: 'PIA22920', Ceres: 'PIA19562', Vesta: 'PIA14734', Enceladus: 'PIA17202' }[body.id];
  CELESTIAL_REGISTRY.set(body.id, {
    id: body.id, name, category, parentId: body.parent ?? (category === 'sun' ? null : 'Sun'),
    description: descriptions.get(body.id.toLowerCase()) ?? (body.parent
      ? `${name} is a natural satellite of ${body.parent}.` : `${name} orbits the Sun.`),
    agency: null, launchDate: null, status: null,
    radiusKm: body.radius, axialTiltDeg: spin?.tilt ?? tilt ?? null,
    siderealRotationHours: spin?.hours ?? period ?? (body.parent ? body.period * 24 : null),
    orbitalPeriodDays: body.period || null, trailColor: body.color,
    imageUrl: nasaPreviews[body.id] ?? (image ? `https://photojournal.jpl.nasa.gov/jpeg/${image}.jpg` : null),
    localImage: ['Pallas', 'Apophis', 'Oberon', 'Rhea', 'Dione'].includes(body.id) ? null : `./assets/${body.id.toLowerCase()}.webp`,
    approximate: Boolean(body.smallBody || body.parent === 'Saturn' || body.modeled),
  });
}

for (const [index, mission] of catalogMissions.entries()) {
  const [launchDate, target, status, image, agency] = flightMetadata[mission.name] ?? [];
  CELESTIAL_REGISTRY.set(mission.name, {
    id: mission.name, name: mission.name, category: 'spacecraft', parentId: target ?? 'Sun',
    description: missionSummaries[mission.name] ?? mission.description ?? mission.summary ?? `${mission.name} trajectory through the Solar System.`,
    agency: agency ?? (launchDate ? 'NASA' : null),
    launchDate: launchDate ?? (mission.waypoints?.[0] ? new Date(mission.waypoints[0].time).toISOString().slice(0, 10) : null),
    status: status ?? 'Trajectory archive', radiusKm: null, axialTiltDeg: null,
    siderealRotationHours: null, orbitalPeriodDays: null, localImage: null,
    imageUrl: nasaPreviews[mission.name] ?? (image ? `https://photojournal.jpl.nasa.gov/jpeg/${image}.jpg` : null),
    trailColor: ['#92def1', '#ecd989', '#bda3f1', '#f495a7', '#85e2ba'][index % 5],
    approximate: Boolean(mission.modeled || !mission.samples || mission.name === 'Mars Reconnaissance Orbiter'),
  });
}

const satelliteData = {
  25544: ['NASA / Roscosmos / ESA / JAXA / CSA', '1998-11-20'],
  48274: ['CMSA', '2021-04-29'],
  39084: ['NASA / USGS', '2013-02-11'],
  40697: ['ESA', '2015-06-23'],
  43013: ['NOAA / NASA', '2017-11-18'],
  25994: ['NASA', '1999-12-18'],
  27424: ['NASA', '2002-05-04'],
  37849: ['NASA / NOAA', '2011-10-28'],
};

export const satelliteCatalogId = satellite => satellite.id === 20580 ? 'Hubble Space Telescope' : 'sat-' + satellite.id;
export const satellitesById = new Map(earthSatellites.map(satellite => [satelliteCatalogId(satellite), satellite]));

for (const [id, satellite] of satellitesById) {
  if (CELESTIAL_REGISTRY.has(id)) continue;
  const [agency, launchDate] = satelliteData[satellite.id];
  CELESTIAL_REGISTRY.set(id, {
    id, name: satellite.name, category: 'spacecraft', parentId: 'Earth', description: satellite.description,
    agency, launchDate, status: 'Recent orbital elements required', radiusKm: null,
    axialTiltDeg: null, siderealRotationHours: null, orbitalPeriodDays: null,
    imageUrl: null, localImage: null, trailColor: '#7eddfa', approximate: false,
  });
}

export const missionById = new Map(catalogMissions.map(mission => [mission.name, mission]));

export function registerBeltAsteroid(index) {
  const id = 'belt-' + index;
  if (!CELESTIAL_REGISTRY.has(id)) {
    CELESTIAL_REGISTRY.set(id, {
      ...CELESTIAL_REGISTRY.get('Vesta'), id, name: 'Belt particle ' + (index + 1), localImage: null, imageUrl: null,
      radiusKm: null, axialTiltDeg: null, siderealRotationHours: null,
      orbitalPeriodDays: asteroidBelt[index].period,
      description: 'A simulated main-belt particle on an illustrative circular orbit.', approximate: true,
    });
  }
  return CELESTIAL_REGISTRY.get(id);
}

let beltSeed = 38;
function beltRandom() {
  beltSeed = (Math.imul(1664525, beltSeed) + 1013904223) >>> 0;
  return beltSeed / 4294967296;
}

export const asteroidBelt = Array.from({ length: 1800 }, () => {
  const angle = beltRandom() * 2 * Math.PI, radius = 2.15 + beltRandom() * 1.15;
  return { angle, radius, height: (beltRandom() - 0.5) * 0.35, size: 0.4 + beltRandom(), period: 365.256 * radius ** 1.5 };
});

const spinUp = new Vector3(0, 1, 0);
const marsOrientation = orientations.Mars;
const [mx, my, mz] = marsOrientation.pole;
const marsTilt = new Quaternion().setFromUnitVectors(spinUp, new Vector3(mx, mz, -my));
const roverVector = new Vector3();

export function beltPosition(index, time) {
  const particle = asteroidBelt[index];
  if (!particle) return null;
  const angle = particle.angle + (time / day % particle.period) * 2 * Math.PI / particle.period;
  return [Math.cos(angle) * particle.radius, Math.sin(angle) * particle.radius, particle.height];
}

export function catalogPosition(id, time, vectors, elements) {
  if (vectors[id]) return vectors[id];
  if (id?.startsWith('belt-')) return beltPosition(Number(id.slice(5)), time);
  const satellite = satellitesById.get(id);
  if (satellite) {
    const state = satellitePosition(elements?.[satellite.id], new Date(time));
    if (state) return state.ecliptic.map((value, index) => value / au + vectors.Earth[index]);
    return null; // Never substitute a synthetic orbit when the TLE is unavailable.
  }
  const mission = missionById.get(id);
  if (!mission) return null;
  if (!mission.modeled) return positionOnMission(mission, time);
  if (time < Date.parse(mission.start)) return null;
  if (mission.modeled !== 'surface') return null;
  const lat = 18.45 * Math.PI / 180;
  const angle = -77.45 * Math.PI / 180 - marsOrientation.phase
    - ((julianDate(new Date(time)) - j2000) * 24 / marsOrientation.hours % 1) * Math.PI * 2;
  roverVector.set(Math.cos(lat) * Math.cos(angle), Math.sin(lat), Math.cos(lat) * Math.sin(angle))
    .applyQuaternion(marsTilt).multiplyScalar(3389.5 / au);
  return [vectors.Mars[0] + roverVector.x, vectors.Mars[1] - roverVector.z, vectors.Mars[2] + roverVector.y];
}
