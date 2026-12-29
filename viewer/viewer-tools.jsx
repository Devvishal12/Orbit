import React, { useState } from 'react';
import { au, bodies } from './ephemeris.mjs';
import { missionTrack } from './scene-overlays.jsx';
import { catalogMissions, CELESTIAL_REGISTRY } from './celestial-registry.mjs';
import { objectName } from './map-controls.jsx';
import { earthSatellites, satellitePosition } from './earth-satellites.mjs';
import { constellations, constellationInfo, positionOnMission } from './scene-overlays.jsx';

export const lightingModes = [
  ['Natural', 'Natural Lighting', 'Sunlight with a little ambient fill.'],
  ['Shadow', 'Shadow Lighting', 'Sunlight with the night side in darkness.'],
  ['Flood', 'Flood Lighting', 'Even illumination for surface inspection.'],
];

const compareBodies = bodies;
const compareById = Object.fromEntries(compareBodies.map(body => [body.id, body]));
const planetTextures = new Set(['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);

export function SizeComparison({ selected, object }) {
  const [first, setFirst] = useState(object?.id ?? compareById[selected]?.id ?? 'Earth');
  const [second, setSecond] = useState(first === 'Jupiter' ? 'Earth' : 'Jupiter');
  const options = object && !compareById[object.id] ? [object, ...compareBodies] : compareBodies;
  const a = compareById[first] ?? object, b = compareById[second];
  const larger = Math.max(a.radius, b.radius);
  return <section className="fly-compare" aria-label="Compare Size">
    <div className="fly-compare-fields">
      <label>First body <select value={first} onChange={event => setFirst(event.target.value)}>
        {options.map(body => <option key={body.id} value={body.id}>{body.name ?? body.id}</option>)}
      </select></label>
      <label>Second body <select value={second} onChange={event => setSecond(event.target.value)}>
        {compareBodies.map(body => <option key={body.id}>{body.id}</option>)}
      </select></label>
    </div>
    <div className="fly-compare-worlds">
      {[a, b].map((body, index) => <div key={index}>
        <div className="fly-compare-disc" style={{
          '--disc-size': (body.radius / larger * 100) + 'px', '--disc-color': body.color,
          backgroundImage: planetTextures.has(body.id) ? `url(assets/${body.id.toLowerCase()}.webp)` : undefined,
        }} />
        <strong>{body.name ?? body.id}</strong>
        <span>{body.spanMeters ? `${body.spanMeters} m span` : `${(body.radius * 2).toLocaleString('en')} km`}</span>
      </div>)}
    </div>
    <p>{a.spanMeters ? 'Spacecraft span compared with mean body diameter.' : a.radius === b.radius ? 'Equal mean diameters.' :
      `${a.radius > b.radius ? a.id : b.id} is ${(larger / Math.min(a.radius, b.radius)).toLocaleString('en', { maximumSignificantDigits: 4 })}× wider by mean diameter.`}</p>
  </section>;
}

const previews=new Set('moon io europa ganymede callisto titan enceladus phobos deimos titania triton charon ceres eris haumea makemake pluto psyche vesta ryugu bennu 67p halley'.split(' '));
const exploreGroups = [
  ['Stories', [
    ['Today in space history', 'index.html#story'],
    ['Spaceflight milestones', 'missions.html#chronicle'],
    ['Mission gallery', 'solar-system.html#space-lab'],
  ]],
  ['Planets & Sun', bodies.filter(body => body.layer === 'Planets' && !body.parent)],
  ['Moons',bodies.filter(body=>body.parent)],
  ['Dwarf Planets & Asteroids', bodies.filter(body => ['Dwarf Planets','Asteroids'].includes(body.layer))],
  ['Comets', bodies.filter(body => body.layer === 'Comets')],
  ['Spacecraft', catalogMissions],
  ['Earth Satellites', earthSatellites],
  ['Constellations', constellations.map(constellation => ({ ...constellation, skyFigure: true }))],
];

export function ExploreCatalog({ choose, showMission, showSatellite, showConstellation, close }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const [group,setGroup]=useState('All');
  const entryName=entry=>(entry.earthSatellite||entry.skyFigure)?entry.name:entry.id?(CELESTIAL_REGISTRY.get(entry.id)?.name??objectName(entry.id)):entry.name??entry[0];
  const groups=exploreGroups.filter(([heading])=>group==='All'||heading===group)
    .map(([heading,entries])=>[heading,entries.filter(entry=>entryName(entry).toLowerCase().includes(term))])
    .filter(([,entries])=>entries.length);
  const count=groups.reduce((n,[,entries])=>n+entries.length,0);
  return <section className="fly-explore fly-controls" aria-label="Explore catalog">
    <header>
      <h2>Explore the Solar System</h2>
      <button type="button" aria-label="Close Explore" onClick={close}>×</button>
    </header>
    <div className="find-line">
      <input autoFocus type="search" aria-label="Search Explore" placeholder="Search planets, moons, missions…" value={query}
        onKeyDown={event=>{if(event.key==='Enter'&&count===1)event.currentTarget.closest('.fly-explore').querySelector('.fly-explore-grid :is(button,a)')?.click()}}
        onChange={event=>setQuery(event.target.value)}/>
      <select aria-label="Search category" value={group} onChange={e=>setGroup(e.target.value)}>
        <option value="All">All categories</option>
        {exploreGroups.map(([heading])=><option key={heading}>{heading}</option>)}
      </select>
    </div>
    {!count&&<p role="status">No results. Try a different name or category.</p>}
    <div className="fly-explore-grid" key={group}>
      {groups.map(([heading,matches]) => {
        return <section key={heading} data-group={heading}>
          <h3>{heading} <span>{matches.length}</span></h3>

          {matches.map(entry => entry.skyFigure
            ? <button type="button" key={entry.id} onClick={() => showConstellation(entry)}>{entry.name}</button>
            : entry.earthSatellite
            ? <button type="button" key={entry.id} onClick={() => showSatellite(entry)}>{entry.name}</button>
            : entry.id
            ? <button type="button" key={entry.id} onClick={() => choose(entry.id)}><span className="fly-result-icon" style={{ '--body-color': entry.color, backgroundImage:planetTextures.has(entry.id)||previews.has(entry.id.toLowerCase())?'url(assets/'+entry.id.toLowerCase()+'.webp)':undefined }} aria-hidden="true" />
                {CELESTIAL_REGISTRY.get(entry.id)?.name ?? objectName(entry.id)}</button>
            : entry.waypoints || entry.modeled
              ? <button type="button" key={entry.name} onClick={() => showMission(entry)}>{entry.name}</button>
              : <a key={entry[1]} href={entry[1]}>{entry[0]} →</a>)}
          {heading === 'Moons' && <a href="solar-system.html#moon-directory">Moon directory →</a>}
          {heading === 'Spacecraft' && <a href="missions.html">All mission records →</a>}
          {heading === 'Earth Satellites' && <a href="satellites.html">Ground tracks and passes →</a>}
        </section>;
      })}
    </div>
  </section>;
}

export function SurfaceSettings({ surface, setSurface, surfaceStatus, highDefinition, setHighDefinition }) {
  return <>
    <fieldset>
      <legend>Earth surface</legend>
      <label><input type="radio" name="surface-map" value="default" checked={surface === 'default'}
        onChange={() => setSurface('default')} /> Default map</label>
      <label><input type="radio" name="surface-map" value="daily" checked={surface === 'daily'}
        onChange={() => setSurface('daily')} /> Yesterday’s satellite imagery</label>
      {surface === 'daily' && <p role="status">{surfaceStatus}</p>}
    </fieldset>
    <label><input type="checkbox" checked={highDefinition} onChange={event => setHighDefinition(event.target.checked)} /> High Definition</label>
  </>;
}

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const read = value => number.format(value);
const utcDate = value => new Date(value).toISOString().slice(0, 10);
const side = (radians, positive, negative) => read(Math.abs(radians) * 180 / Math.PI) + '° ' + (radians < 0 ? negative : positive);

export function SatelliteDetails({ satellite, elements, date, loading }) {
  const state = satellitePosition(elements, date, false);
  return <section className="fly-tracking-details" aria-label={satellite.name + ' tracking'}>
    <h3>{satellite.name}</h3>
    <p>{satellite.description} · NORAD {satellite.id}</p>
    {state ? <dl>
      <dt>Altitude</dt><dd>{read(state.height)} km</dd>
      <dt>Speed</dt><dd>{read(state.speed)} km/s</dd>
      <dt>Orbital period</dt><dd>{read(elements.period)} min</dd>
      <dt>Sub-satellite latitude</dt><dd>{side(state.latitude, 'N', 'S')}</dd>
      <dt>Sub-satellite longitude</dt><dd>{side(state.longitude, 'E', 'W')}</dd>
    </dl> : <p role="status">{loading ? 'Fetching orbital elements…' : elements
      ? 'This date is outside the supported window of the recent orbital elements.'
      : 'Recent orbital elements are unavailable from the tracking service.'}</p>}
    {elements && <p>{elements.source} · TLE epoch {new Date(elements.epoch).toISOString().slice(0, 16).replace('T', ' ')} UTC · SGP4 prediction</p>}
    <a href={`satellites.html?sat=${satellite.id}`}>Earth ground track and passes →</a>
  </section>;
}

export function SpacecraftDetails({ mission, date, earth, fullDistance = false }) {
  const position = positionOnMission(mission, +date);
  const distance = position && Math.hypot(...position.map((value, index) => value - earth[index]));
  const sunDistance = position && Math.hypot(...position);
  const unitDistance = value => read(value) + ' AU' + (fullDistance ? ' · ' + Math.round(value * au).toLocaleString('en-US') + ' km' : '');
  const track = missionTrack(mission, +date);
  const fromJpl = mission.samples && track === mission.waypoints;
  const first = track[0].time;
  const last = track.at(-1).time;
  const before = Math.max(first, +date - 60000);
  const after = Math.min(last, +date + 60000);
  const a = position && positionOnMission(mission, before);
  const b = position && positionOnMission(mission, after);
  const speed = a && b && after > before ? Math.hypot(...b.map((value, index) => value - a[index])) * au * 1000 / (after - before) : null;
  return <section className="fly-tracking-details" aria-label={mission.name + ' tracking'}>
    <h3>{mission.name}</h3>
    <p>{fromJpl ? 'JPL Horizons trajectory prediction' : 'Historical transfer illustration'}</p>
    {mission.name.startsWith('Pioneer') && <p>Projected trajectory after the mission ended.</p>}
    {fromJpl && position ? <dl>
      <dt>Distance from Sun</dt><dd>{unitDistance(sunDistance)}</dd>
      <dt>Distance from Earth</dt><dd>{unitDistance(distance)}</dd>
      {speed !== null && <><dt>Heliocentric speed</dt><dd>{read(speed)} km/s</dd></>}
      <dt>{fullDistance ? 'Light time from Earth' : 'One-way light time'}</dt><dd>{read(distance * au / 299792.458 / 60)} min</dd>
      {fullDistance && <><dt>Light time from Sun</dt><dd>{read(sunDistance * au / 299792.458 / 60)} min</dd></>}
    </dl> : fromJpl && <p>Position unavailable for this date.</p>}
    {mission.transfer && fromJpl && <p>Launch illustration {utcDate(mission.transfer[0].time)} – {utcDate(mission.transfer.at(-1).time)} UTC</p>}
    <p>Trajectory coverage {utcDate(first)} – {utcDate(last)} UTC</p>
    <a href={mission.href}>Mission details →</a>
  </section>;
}

export function ConstellationDetails({ constellation }) {
  const info = constellationInfo(constellation);
  const [ra, dec] = constellation.label;
  return <section className="fly-tracking-details" aria-label={constellation.name + ' sky details'}>
    <h3>{constellation.name}</h3>
    <dl>
      <dt>Figure span</dt><dd>{read(info.angularSpan)}°</dd>
      <dt>Connected stars</dt><dd>{info.directions}</dd>
      <dt>Sky label (J2000)</dt><dd>{read((ra + 360) % 360 / 15)} h · {side(dec * Math.PI / 180, 'N', 'S')}</dd>
    </dl>
    {info.stars.length > 0 && <p>Familiar stars include {info.stars.join(', ')}.</p>}
    <p>The figure follows the catalogued star directions. Enable Constellation boundaries to see the region.</p>
    <a href="https://spaceplace.nasa.gov/constellations/en/">About constellations · NASA →</a>
  </section>;
}
