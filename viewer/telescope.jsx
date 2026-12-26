import React from 'react';
import { BackSide, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export const optics = [['Naked Eye', 60], ['Binoculars', 8], ['Backyard Scope', 1.5], ['Deep Telescope', 0.35]];
export const initialTelescope = { lat: 0, lon: 0, az: 90, alt: 25, fov: 60, reticle: true };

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
  camera.position.copy(frame.zenith).multiplyScalar(radius * 1.004);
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

export const surfaceFrame = () => ({
  meridian: new Vector3(), pole: new Vector3(), west: new Vector3(),
  basis: new Matrix4(), rotation: new Quaternion(),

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
          float edge = max(fwidth(altitude), 0.00001);
          float ground = 1.0 - smoothstep(-edge, edge, altitude);
          float limb = exp(-55.0 * abs(altitude)) * step(0.0, altitude);
          gl_FragColor = vec4(mix(vec3(0.012, 0.015, 0.022), tint, limb), max(ground, limb * length(tint) * 0.42));
        }`} />
  </mesh>;
}

export function TelescopeControls({ body, bodies, site, onBody, change, exit }) {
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
      {bodies.map(item => <option key={item.id}>{item.id}</option>)}
    </select></label>
    {coordinate('Latitude', 'lat', -90, 90, 0.01)}
    {coordinate('Longitude', 'lon', -180, 180, 0.01)}
    {sites[body] && <div className="fly-tool-actions">{sites[body].map(([name, lat, lon]) =>
      <button type="button" key={name} onClick={() => change({ lat, lon })}>{name}</button>)}</div>}
    <label>Field of view <select value={site.fov} onChange={event => change({ fov: Number(event.target.value) })}>
      {optics.map(([name, value]) => <option key={value} value={value}>{name} ({value}°)</option>)}
    </select></label>
    {coordinate('Azimuth', 'az', 0, 360, 0.01)}
    {coordinate('Altitude', 'alt', 0, 90, 0.01)}
    <label><input type="checkbox" checked={site.reticle} onChange={event => change({ reticle: event.target.checked })} /> Eyepiece reticle</label>
    <button type="button" onClick={exit}>Exit Telescope Mode</button>
  </section>;
}
