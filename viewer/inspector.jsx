import React, { useEffect, useRef, useState } from 'react';
import { au } from './ephemeris.mjs';
import { modelSource, observationPhoto } from './closeup-model.jsx';

const distance = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const precise = new Intl.NumberFormat('en', { maximumSignificantDigits: 5 });
const headings = { sun: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', moon: 'Moon',
  asteroid: 'Asteroid', comet: 'Comet', spacecraft: 'Spacecraft' };

export function paintTelemetry(nodes, point, earth, speed) {
  const sunAU = point ? Math.hypot(...point) : null;
  const earthAU = point && earth ? Math.hypot(...point.map((value, index) => value - earth[index])) : null;
  const length = value => value == null ? 'Unavailable' : `${precise.format(value)} AU · ${distance.format(value * au)} km`;
  const light = earthAU == null ? 'Unavailable' : `${precise.format(earthAU * au / 299792.458 / 60)} min`;
  for (const [key, value] of Object.entries({
    sun: length(sunAU), earth: length(earthAU), light, sunLight: sunAU == null ? 'Unavailable' : `${precise.format(sunAU * au / 299792.458 / 60)} min`, speed: Number.isFinite(speed) ? precise.format(speed) + ' km/s' : 'Unavailable',
  })) {
    if (nodes[key] && nodes[key].textContent !== value) nodes[key].textContent = value;
  }
}

export function InspectorImage({ item }) {
  const observed = observationPhoto(item.id);
  const sources = [...new Set([observed?.url, item.localImage, item.imageUrl].filter(Boolean))];
  const [source, setSource] = useState(sources[0] ?? null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const dialog = useRef();

  const photographic = source && loaded === source;
  const image = source;
  const credit = source === observed?.url ? observed?.credit
    : source === item.localImage ? 'Orbit atlas image' : 'NASA / JPL imagery';
  const caption = `${item.name} · ${credit}`;
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  const onError = () => setSource(sources[sources.indexOf(source) + 1] ?? null);
  if (!source) return null;
  return <figure hidden={!photographic} className="fly-inspector-image" data-category={item.category}>
    <button type="button" aria-label={'Enlarge image of ' + item.name} onClick={() => setOpen(true)}>
      {source && <img key={source} className="fly-image-source" src={source} data-loaded={Boolean(photographic)}
        onLoad={() => setLoaded(source)} onError={onError} alt={photographic ? item.name : ''} />}

    </button>
    <figcaption>{caption}</figcaption>
    {open && <dialog ref={dialog} onClose={() => setOpen(false)}>
      <button type="button" onClick={() => dialog.current.close()}>Close image</button>
      <img src={image} onError={onError} alt={item.name} />
      <p>{caption}</p>
    </dialog>}
  </figure>;
}

export function InspectorData({ item, telemetry, sourceModel }) {
  const numeric = (value, unit) => value == null ? 'Unavailable' : precise.format(value) + ' ' + unit;
  return <>
    <span className="fly-category-badge">{headings[item.category]}</span>
    <InspectorImage key={item.id} item={item} />
    <p>{item.description}</p>
    {sourceModel?.illustration ? <p className="fly-data-note">ORBIT illustration · approximate shape and surface.</p> : sourceModel ? <p className="fly-data-note">Scene model · <a href={sourceModel.source} target="_blank" rel="noreferrer">
      {sourceModel.credit ?? 'NASA model archive'}
    </a></p> : modelSource(item.id) ? <p className="fly-data-note">3D model from NASA’s public collection.</p>
      : (['spacecraft', 'asteroid', 'comet'].includes(item.category) &&
        <p className="fly-data-note">Illustrative 3D shape.</p>)}
    {item.approximate && <p className="fly-data-note">Uses modeled positions. Precision varies with the simulation date.</p>}
    <dl className="fly-telemetry">
      {item.category === 'spacecraft' && <>
        {item.agency&&<><dt>Agency</dt><dd>{item.agency}</dd></>}
        <dt>Launch date</dt><dd>{item.launchDate ?? 'Unavailable'}</dd>
        <dt>Mission status</dt><dd>{item.status}</dd>
        <dt>Target</dt><dd>{item.parentId}</dd>
      </>}
      {[['sun', 'Distance from Sun'], ['earth', 'Distance from Earth'],
        ['light', 'Light time from Earth'], ['sunLight', 'Light time from Sun'], ['speed', 'Heliocentric speed']].map(([key, label]) =>
        <React.Fragment key={key}><dt>{label}</dt><dd ref={node => { telemetry.current[key] = node; }}>—</dd></React.Fragment>)}
      {item.category !== 'spacecraft' && <>
        {item.radiusKm!=null&&<><dt>Mean radius</dt><dd>{numeric(item.radiusKm, 'km')}</dd></>}
        {item.orbitalPeriodDays!=null&&<><dt>Orbital period</dt><dd>{numeric(item.orbitalPeriodDays, 'days')}</dd></>}
        {item.axialTiltDeg!=null&&<><dt>Axial tilt</dt><dd>{numeric(item.axialTiltDeg, '°')}</dd></>}
        {item.siderealRotationHours!=null&&<><dt>Rotation period</dt><dd>{numeric(item.siderealRotationHours, 'h')}</dd></>}
      </>}
    </dl>
  </>;
}
