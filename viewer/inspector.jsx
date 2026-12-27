import React, { useEffect, useMemo, useRef, useState } from 'react';
import { au } from './ephemeris.mjs';
import { modelSource, observationPhoto } from './closeup-model.jsx';

const distance = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const precise = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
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

function thumbnail(item) {
  const canvas = document.createElement('canvas');
  canvas.width = 800; canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#050913'; ctx.fillRect(0, 0, 800, 400);
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = i % 4 ? '#616f86' : '#dceaff';
    ctx.fillRect((i * 293 + i * i * 13) % 800, (i * 433 + i * i * 19) % 400, i % 8 ? 1 : 2, i % 8 ? 1 : 2);
  }
  ctx.translate(400, 185);
  if (item.category === 'spacecraft') {
    ctx.rotate(-0.27);
    ctx.fillStyle = '#314d76'; ctx.strokeStyle = '#90aec8'; ctx.lineWidth = 2;
    for (const x of [-168, 43]) {
      ctx.fillRect(x, -35, 125, 70); ctx.strokeRect(x, -35, 125, 70);
      for (let offset = 25; offset < 125; offset += 25) {
        ctx.beginPath(); ctx.moveTo(x + offset, -35); ctx.lineTo(x + offset, 35); ctx.stroke();
      }
    }
    ctx.fillStyle = '#cebb83'; ctx.fillRect(-43, -31, 86, 62);
    ctx.fillStyle = '#e4edf4'; ctx.beginPath(); ctx.ellipse(0, -40, 53, 15, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    const gradient = ctx.createRadialGradient(-35, -41, 5, 20, 17, 134);
    gradient.addColorStop(0, '#fff9e4'); gradient.addColorStop(0.45, item.trailColor); gradient.addColorStop(1, '#070a15');
    ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(0, 0, 113, 0, Math.PI * 2); ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

export function InspectorImage({ item }) {
  const observed = observationPhoto(item.id);
  const sources = [...new Set([observed?.url, item.localImage, item.imageUrl].filter(Boolean))];
  const [source, setSource] = useState(sources[0] ?? null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const dialog = useRef();
  const fallback = useMemo(() => thumbnail(item), [item.id]);
  const photographic = source && loaded === source;
  const image = photographic ? source : fallback;
  const credit = source === observed?.url ? observed?.credit
    : source === item.localImage ? 'Orbit atlas image' : 'NASA / JPL imagery';
  const caption = photographic ? `${item.name} · ${credit}`
    : `${item.name} · procedural illustration`;
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  const onError = () => setSource(sources[sources.indexOf(source) + 1] ?? null);
  return <figure className="fly-inspector-image" data-category={item.category}>
    <button type="button" aria-label={'Enlarge image of ' + item.name} onClick={() => setOpen(true)}>
      {source && <img key={source} className="fly-image-source" src={source} data-loaded={Boolean(photographic)}
        onLoad={() => setLoaded(source)} onError={onError} alt={photographic ? item.name : ''} />}
      {!photographic && <img src={fallback} alt={item.name + ' illustration'} />}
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
    {sourceModel ? <p className="fly-data-note">Scene model · <a href={sourceModel.source} target="_blank" rel="noreferrer">
      {sourceModel.credit ?? 'NASA model archive'}
    </a></p> : modelSource(item.id) ? <p className="fly-data-note">3D model from NASA’s public collection.</p>
      : (['spacecraft', 'asteroid', 'comet'].includes(item.category) &&
        <p className="fly-data-note">The 3D close-up is an illustration. Image credits appear below each photo.</p>)}
    {item.approximate && <p className="fly-data-note">Uses modeled positions. Precision varies with the simulation date.</p>}
    <dl className="fly-telemetry">
      {item.category === 'spacecraft' && <>
        <dt>Agency</dt><dd>{item.agency ?? 'Unavailable'}</dd>
        <dt>Launch date</dt><dd>{item.launchDate ?? 'Unavailable'}</dd>
        <dt>Mission status</dt><dd>{item.status}</dd>
        <dt>Target</dt><dd>{item.parentId}</dd>
      </>}
      {[['sun', 'Distance from Sun'], ['earth', 'Distance from Earth'],
        ['light', 'Light time from Earth'], ['sunLight', 'Light time from Sun'], ['speed', 'Heliocentric speed']].map(([key, label]) =>
        <React.Fragment key={key}><dt>{label}</dt><dd ref={node => { telemetry.current[key] = node; }}>—</dd></React.Fragment>)}
      {item.category !== 'spacecraft' && <>
        <dt>Mean radius</dt><dd>{numeric(item.radiusKm, 'km')}</dd>
        <dt>Orbital period</dt><dd>{numeric(item.orbitalPeriodDays, 'days')}</dd>
        <dt>Axial tilt</dt><dd>{numeric(item.axialTiltDeg, '°')}</dd>
        <dt>Rotation period</dt><dd>{numeric(item.siderealRotationHours, 'h')}</dd>
      </>}
    </dl>
  </>;
}
