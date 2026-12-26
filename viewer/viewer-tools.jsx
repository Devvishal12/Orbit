import React, { useState } from 'react';
import { bodies } from './ephemeris.mjs';
import { objectName } from './map-controls.jsx';
import { missions } from './scene-overlays.jsx';

export const lightingModes = [
  ['Natural', 'Natural Lighting', 'Sunlight with a little ambient fill.'],
  ['Shadow', 'Shadow Lighting', 'Sunlight with the night side in darkness.'],
  ['Flood', 'Flood Lighting', 'Even illumination for surface inspection.'],
];

const compareBodies = bodies;
const compareById = Object.fromEntries(compareBodies.map(body => [body.id, body]));
const planetTextures = new Set(['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);

export function SizeComparison({ selected }) {
  const [first, setFirst] = useState(compareById[selected]?.id ?? 'Earth');
  const [second, setSecond] = useState(first === 'Jupiter' ? 'Earth' : 'Jupiter');
  const a = compareById[first], b = compareById[second];
  const larger = Math.max(a.radius, b.radius);
  return <section className="fly-compare" aria-label="Compare Size">
    <div className="fly-compare-fields">
      <label>First body <select value={first} onChange={event => setFirst(event.target.value)}>
        {compareBodies.map(body => <option key={body.id}>{body.id}</option>)}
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
        <strong>{body.id}</strong>
        <span>{(body.radius * 2).toLocaleString('en')} km</span>
      </div>)}
    </div>
    <p>{a.radius === b.radius ? 'Equal mean diameters.' :
      `${a.radius > b.radius ? a.id : b.id} is ${(larger / Math.min(a.radius, b.radius)).toLocaleString('en', { maximumSignificantDigits: 4 })}× wider by mean diameter.`}</p>
  </section>;
}

const exploreGroups = [
  ['Stories', [
    ['Today in space history', 'index.html#story'],
    ['Spaceflight milestones', 'missions.html#chronicle'],
    ['Mission gallery', 'solar-system.html#space-lab'],
  ]],
  ['Planets & Moons', bodies.filter(body => (body.layer === 'Planets' && body.id !== 'Sun') || body.parent)],
  ['Dwarf Planets & Asteroids', bodies.filter(body => ['Dwarf Planets','Asteroids'].includes(body.layer))],
  ['Comets', bodies.filter(body => body.layer === 'Comets')],
  ['Spacecraft', missions],
];

export function ExploreCatalog({ choose, showMission, close }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  return <section className="fly-explore fly-controls" aria-label="Explore catalog">
    <header>
      <h2>Explore the Solar System</h2>
      <button type="button" aria-label="Close Explore" onClick={close}>×</button>
    </header>
    <label>Search Explore <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="fly-explore-grid">
      {exploreGroups.map(([heading, entries]) => {
        const matches = entries.filter(entry => (entry.id ? objectName(entry.id) : entry.name ?? entry[0]).toLowerCase().includes(term));
        return <section key={heading}>
          <h3>{heading}</h3>
          {matches.length === 0 && <p>No matches</p>}
          {matches.map(entry => entry.id
            ? <button type="button" key={entry.id} onClick={() => choose(entry.id)}><span className="fly-result-icon" style={{ '--body-color': entry.color }} aria-hidden="true" />
                {objectName(entry.id)}</button>
            : entry.waypoints
              ? <button type="button" key={entry.name} onClick={() => showMission(entry)}>{entry.name}</button>
              : <a key={entry[1]} href={entry[1]}>{entry[0]} ↗</a>)}
          {heading === 'Planets & Moons' && <a href="solar-system.html#moon-directory">Moon directory ↗</a>}
          {heading === 'Spacecraft' && <a href="missions.html">All mission records ↗</a>}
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
