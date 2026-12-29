import { indiaDateInput, parseIndiaDateInput } from './india-time.mjs';
import React, { useEffect, useState } from 'react';
import { bodies } from './ephemeris.mjs';
import { bodies as atlas, categories } from '../ORBIT/data.js';
import { moonsByPlanet } from '../ORBIT/moons.js';

const dateMin = indiaDateInput(Date.UTC(1900, 0, 1));
const dateMax = indiaDateInput(Date.UTC(2100, 11, 31, 23, 59, 59));
const pageSize = 12;
export const tourPlanets = bodies.filter(body => body.layer === 'Planets' && body.id !== 'Sun');
const atlasById = Object.fromEntries(atlas.map(body => [body.id, body]));
export const objectName = id => atlasById[id.toLowerCase()]?.name ?? id;
const categoryOf = body => body.parent ? 'Moons' : body.id === 'Sun' ? 'Sun' : atlasById[body.id.toLowerCase()]?.category ?? body.layer;

export function MapTimeOptions({ initialOpen, mode, date, timeline, showDate, setRange, scrub, demo }) {
  const [from, setFrom] = useState(() => indiaDateInput(date));
  const [to, setTo] = useState(() => indiaDateInput(Math.min(+date + 86400000 * 365, parseIndiaDateInput(dateMax))));
  const [timelineOpen, setTimelineOpen] = useState(mode === 'timeline');
  const [error, setError] = useState('');
  useEffect(() => { if (mode === 'timeline') setTimelineOpen(true); }, [mode]);
  const progress = timeline ? Math.max(0, Math.min(1, (+date - timeline.start) / (timeline.end - timeline.start))) : 0;
  return <details className="fly-controls fly-map-panel" open={initialOpen || undefined} id="map-time-options">
    <summary>Date &amp; time-lapse</summary>
    <form className="fly-date-form" onSubmit={event => {
      event.preventDefault();
      showDate(parseIndiaDateInput(new FormData(event.currentTarget).get('date')));
    }}>
      <label>Date and time (IST)
        <input id="map-date" name="date" type="datetime-local" min={dateMin} max={dateMax}
          step="1" defaultValue={indiaDateInput(date)} required />
      </label>
      <button type="submit">Show date</button>
    </form>
    <div className="fly-map-actions">
      <button type="button" aria-pressed={timelineOpen} onClick={() => setTimelineOpen(!timelineOpen)}>Time-lapse</button>
      <button type="button" aria-pressed={mode === 'demo'} onClick={demo}>Demo motion</button>
    </div>
    <section id="map-timeline" hidden={!timelineOpen} aria-label="Time-lapse timeline">
      <form className="fly-date-form" onSubmit={event => {
        event.preventDefault();
        const start = parseIndiaDateInput(from), end = parseIndiaDateInput(to);
        if (end <= start) {
          setError('End time must be after start time.');
          return;
        }
        setError('');
        setRange({ start, end });
      }}>
        <label>Start (IST)<input type="datetime-local" min={dateMin} max={dateMax} step="1" value={from} onChange={event => setFrom(event.target.value)} required /></label>
        <label>End (IST)<input type="datetime-local" min={dateMin} max={dateMax} step="1" value={to} onChange={event => setTo(event.target.value)} required /></label>
        <button type="submit">Set range</button>
        {error && <span role="alert">{error}</span>}
      </form>
      <label className="fly-scrub">Timeline
        <input type="range" min="0" max="10000" step="1" value={Math.round(progress * 10000)}
          disabled={!timeline} onChange={event => scrub(Number(event.target.value) / 10000)} />
        <output>{Math.round(progress * 100)}%</output>
      </label>
      <p>At 1×, a timeline range takes 20 seconds to play.</p>
    </section>
  </details>;
}

export function ObjectBrowser({ category, setCategory, choose, locateMoon }) {
  const [query, setQuery] = useState('');
  const [parent, setParent] = useState('earth');
  const [page, setPage] = useState(0);
  const normalized = query.trim().toLowerCase();
  const isMoons = category === 'Moons';
  const rows = isMoons ? (parent === 'pluto' ? [['Charon', '']] : moonsByPlanet[parent] ?? [])
    .map(([name, designation], index) => ({ name: name || designation, designation, index }))
    .filter(row => [row.name, row.designation].some(value => value?.toLowerCase().includes(normalized)))
    : bodies.filter(body => (category === 'All objects' || categoryOf(body) === category)
      && objectName(body.id).toLowerCase().includes(normalized)).map(body => ({ id: body.id, name: objectName(body.id) }));
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const cursor = Math.min(page, last);
  return <details className="fly-controls fly-map-panel">
    <summary>Objects</summary>
    <label>Category <select value={category} onChange={event => {
      setCategory(event.target.value);
      setPage(0);
      setQuery('');
    }}>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
    {isMoons && <label>Parent world <select value={parent} onChange={event => {
      setParent(event.target.value);
      setPage(0);
    }}>{['earth','mars','jupiter','saturn','uranus','neptune','pluto'].map(id => <option value={id} key={id}>{atlasById[id].name}</option>)}</select></label>}
    <label>{isMoons ? 'Find a moon' : 'Find an object'} <input type="search" value={query} onChange={event => {
      setQuery(event.target.value);
      setPage(0);
    }} /></label>
    <div className="fly-object-list">
      {rows.slice(cursor * pageSize, (cursor + 1) * pageSize).map(row => {
        const modeled = row.id ?? bodies.find(body => body.id === row.name && body.parent?.toLowerCase() === parent)?.id;
        const profile = isMoons && parent !== 'pluto'
          ? { 'data-moon-planet': parent, 'data-moon-index': row.index }
          : { 'data-object': (modeled ?? row.name).toLowerCase() };
        const hasProfile = isMoons || Boolean(atlasById[modeled?.toLowerCase()]);
        return <div key={row.id ?? row.index}>
          {modeled || isMoons ? <button type="button" onClick={() => modeled ? choose(modeled)
            : locateMoon({ name: row.name, designation: row.designation, parent, index: row.index })}>{row.name}</button> : row.name}
          {hasProfile && <button type="button" {...profile} aria-label={row.name + ' profile'}>Profile ↗</button>}
        </div>;
      })}
    </div>
    <div className="fly-map-actions">
      <button type="button" disabled={!cursor} onClick={() => setPage(cursor - 1)}>Previous</button>
      <output>{rows.length ? cursor * pageSize + 1 : 0}–{Math.min(rows.length, (cursor + 1) * pageSize)} of {rows.length}</output>
      <button type="button" disabled={cursor >= last} onClick={() => setPage(cursor + 1)}>Next</button>
    </div>
  </details>;
}
