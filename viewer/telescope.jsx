import React, { useMemo } from 'react';
import { BackSide, Color, DataTexture, LinearFilter, MathUtils, Matrix4, Quaternion, SRGBColorSpace, Vector3 } from 'three';

export const optics = [['Naked Eye', 60], ['Binoculars', 8], ['Backyard Scope', 1.5], ['Deep Telescope', 0.35]];
export const initialTelescope = { lat: 0, lon: 0, az: 90, alt: 12, fov: 60, reticle: true };

export function zoomTelescope(fov, steps) {
  return MathUtils.clamp(fov * Math.exp(steps), 0.35, 60);
}

const headings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const surfaceCoordinate = (value, positive, negative) =>
  `${Math.abs(value).toFixed(2)}°${value < 0 ? negative : positive}`;

export function TelescopeHud({ site, body, surface, change, location, locationOpen, exit }) {
  const bearing = headings[Math.round(site.az / 45) % headings.length];
  const firstTick = Math.ceil((site.az - 45) / 15) * 15;
  return <>
    <div className="fly-scope-sight">
      <div className="fly-scope-compass" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => firstTick + i * 15).map(tick => {
          const degrees = MathUtils.euclideanModulo(tick, 360);
          return <span key={tick} style={{ left: `${50 + (tick - site.az) * (100 / 90)}%` }}>
            {degrees % 45 === 0 ? headings[degrees / 45] : degrees + '°'}
          </span>;
        })}
      </div>
      {site.reticle && <div className="fly-reticle" aria-hidden="true" />}
      <output className="fly-scope-bearing" aria-label="Azimuth and elevation">
        <span>Azimuth <strong>{site.az.toFixed(1)}° {bearing}</strong></span>
        <span>Elevation <strong>{site.alt.toFixed(1)}°</strong></span>
      </output>
    </div>
    <section className="fly-scope-hud fly-controls" aria-label="Telescope controls">
      <div className="fly-scope-location">
        <strong>{body} <span>· {surface}</span></strong>
        <span>{surfaceCoordinate(site.lat, 'N', 'S')} · {surfaceCoordinate(site.lon, 'E', 'W')}</span>
      </div>
      <label className="fly-scope-optics">Optics <select aria-label="Quick field of view"
        value={optics.some(([, fov]) => fov === site.fov) ? site.fov : 'custom'}
        onChange={event => change({ fov: Number(event.target.value) })}>
        {optics.map(([name, fov]) => <option key={fov} value={fov}>{name} · {fov}°</option>)}
        <option value="custom" disabled>{site.fov.toFixed(2)}° FOV</option>
      </select></label>
      <button type="button" aria-expanded={locationOpen} onClick={location}>Change location</button>
      <button type="button" onClick={exit}>Exit Telescope Mode</button>
    </section>
  </>;
}

const sites = {
  Earth: [['Bengaluru', 12.97, 77.59], ['Mauna Kea', 19.82, -155.47], ['Atacama', -24.63, -70.4]],
  Mars: [['Jezero Crater', 18.38, 77.58], ['Olympus Mons', 18.65, -133.8]],
  Moon: [['Tycho Crater', -43.31, -11.36], ['Shackleton South Pole', -89.9, 0]],
};

export function surfaceCamera(camera, frame, site, tilt, angle, radius) {
  const radians = Math.PI / 180;
  const lat = site.lat * radians, lon = -site.lon * radians - angle;
  const az = site.az * radians, alt = Math.min(89.99999, site.alt) * radians;
  const cosLat = Math.cos(lat), sinLat = Math.sin(lat);
  frame.zenith.set(cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon)).applyQuaternion(tilt);
  frame.east.set(Math.sin(lon), 0, -Math.cos(lon)).applyQuaternion(tilt);
  frame.north.crossVectors(frame.zenith, frame.east).normalize();
  frame.look.copy(frame.north).multiplyScalar(Math.cos(az)).addScaledVector(frame.east, Math.sin(az))
    .multiplyScalar(Math.cos(alt)).addScaledVector(frame.zenith, Math.sin(alt));
  camera.position.copy(frame.zenith).multiplyScalar(radius * 1.00015);
  frame.groundRotation.copy(tilt).multiply(frame.spin.setFromAxisAngle(surfaceUp, angle));
  camera.up.copy(frame.zenith);
  camera.lookAt(frame.look.add(camera.position));
}

export function observationRotation(frame, axes) {
  frame.meridian.fromArray(axes.greenwich).normalize();
  frame.pole.fromArray(axes.north).normalize();
  frame.west.crossVectors(frame.meridian, frame.pole).normalize();
  frame.meridian.crossVectors(frame.pole, frame.west);
  frame.basis.makeBasis(frame.meridian, frame.pole, frame.west);
  return frame.rotation.setFromRotationMatrix(frame.basis);
}

const surfaceUp = new Vector3(0, 1, 0);

export const surfaceFrame = () => ({
  meridian: new Vector3(), pole: new Vector3(), west: new Vector3(),
  basis: new Matrix4(), rotation: new Quaternion(), groundRotation: new Quaternion(), spin: new Quaternion(),

  zenith: new Vector3(), north: new Vector3(), east: new Vector3(), look: new Vector3(),
});

export function Horizon({ meshRef, uniforms }) {
  return <mesh ref={meshRef} frustumCulled={false} renderOrder={10000} raycast={() => null}>
    <sphereGeometry args={[60, 48, 32]} />
    <shaderMaterial uniforms={uniforms} side={BackSide} transparent depthTest={false} depthWrite={false}
      vertexShader={`varying vec3 direction;
        void main(){ direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
      fragmentShader={`varying vec3 direction; uniform vec3 zenith; uniform vec3 tint;
        void main(){
          float altitude = dot(normalize(direction), zenith);
          float limb = exp(-75.0 * abs(altitude)) * step(0.0, altitude);
          gl_FragColor = vec4(tint, limb * min(length(tint), 1.0) * 0.32);
        }`} />
  </mesh>;
}

export function TelescopeSurface({ meshRef, radius, texture, color }) {
  const fallback = useMemo(() => {
    if (texture) return null;
    const base = new Color(color).getRGB({}, SRGBColorSpace);
    const width = 256, height = 128;
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x * Math.PI * 2 / width, v = y * Math.PI / height;
        const grain = Math.sin(x * 91.73 + y * 37.21) * 0.075;
        const relief = 0.88 + grain + 0.10 * Math.sin(13 * u + 6 * Math.cos(11 * v))
          + 0.11 * Math.sin(27 * v + 4 * Math.cos(17 * u));
        const index = (y * width + x) * 4;
        pixels[index] = Math.min(255, base.r * relief * 255);
        pixels[index + 1] = Math.min(255, base.g * relief * 255);
        pixels[index + 2] = Math.min(255, base.b * relief * 255);
        pixels[index + 3] = 255;
      }
    }
    const map = new DataTexture(pixels, width, height);
    map.colorSpace = SRGBColorSpace;
    map.magFilter = LinearFilter;
    map.minFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }, [color, texture]);
  React.useEffect(() => () => fallback?.dispose(), [fallback]);
  return <mesh ref={meshRef} scale={radius} frustumCulled={false} raycast={() => null}>
    <sphereGeometry args={[1, 256, 128]} />
    <meshBasicMaterial map={texture ?? fallback} />
  </mesh>;
}

const mappedWorlds = new Set(['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);

function LocationMap({ body, site, change }) {
  const mapped = mappedWorlds.has(body);
  function pick(event) {
    if (!event.detail) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const fraction = (value, size) => MathUtils.clamp(value / size, 0, 1);
    const round = value => Math.round(value * 100) / 100;
    change({
      lat: round(90 - 180 * fraction(event.clientY - top, height)),
      lon: round(-180 + 360 * fraction(event.clientX - left, width)),
    });
  }
  function nudge(event) {
    const shift = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!shift) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    change({
      lat: MathUtils.clamp(site.lat + step * shift[1], -90, 90),
      lon: MathUtils.clamp(site.lon + step * shift[0], -180, 180),
    });
  }
  return <div className="fly-surface-picker">
    <button type="button" className="fly-surface-map" aria-label={body + ' location map'}
      onClick={pick} onKeyDown={nudge}
      style={mapped ? { backgroundImage: `url(./assets/planet-textures/${body.toLowerCase()}.webp)` } : undefined}>
      <span className="fly-surface-marker" aria-hidden="true"
        style={{ left: `${(site.lon + 180) / 3.6}%`, top: `${(90 - site.lat) / 1.8}%` }} />
    </button>
    <p>{mapped ? 'Select a point on the map or enter coordinates.' : 'Select a point on the coordinate grid or enter coordinates.'}</p>
  </div>;
}

export function TelescopeControls({ body, bodies, site, onBody, change, apply, exit }) {
  function coordinate(label, key, min, max, step) {
    return <label className="fly-coord">{label}
      <input type="range" aria-label={label + ' slider'} min={min} max={max} step={step} value={site[key]}
        onChange={event => change({ [key]: Number(event.target.value) })} />
      <input type="number" aria-label={label} min={min} max={max} step={step} value={Number(site[key].toFixed(2))}
        onChange={event => change({ [key]: MathUtils.clamp(Number(event.target.value), min, max) })} />
    </label>;
  }
  return <section aria-label="Telescope optics" className="fly-scope-settings">
    <label>Observing body <select value={body} onChange={event => onBody(event.target.value)}>
      {bodies.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
    </select></label>
    <LocationMap body={body} site={site} change={change} />
    {coordinate('Latitude', 'lat', -90, 90, 0.01)}
    {coordinate('Longitude', 'lon', -180, 180, 0.01)}
    {sites[body] && <div className="fly-tool-actions">{sites[body].map(([name, lat, lon]) =>
      <button type="button" key={name} onClick={() => change({ lat, lon })}>{name}</button>)}</div>}
    <label>Field of view <select value={optics.some(([, value]) => value === site.fov) ? site.fov : "custom"} onChange={event => change({ fov: Number(event.target.value) })}>
      {optics.map(([name, value]) => <option key={value} value={value}>{name} ({value}°)</option>)}
      <option value="custom" disabled>{site.fov.toFixed(2)}° FOV</option>
    </select></label>
    {coordinate('Azimuth', 'az', 0, 360, 0.01)}
    {coordinate('Altitude', 'alt', 0, 90, 0.01)}
    <label><input type="checkbox" checked={site.reticle} onChange={event => change({ reticle: event.target.checked })} /> Eyepiece reticle</label>
    {apply && <button type="button" onClick={apply}>View sky from here</button>}
    <button type="button" onClick={exit}>Exit Telescope Mode</button>
  </section>;
}
