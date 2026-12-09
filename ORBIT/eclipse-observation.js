import {AngleBetween, Body, Equator, KM_PER_AU} from './vendor/astronomy.js';
import {moonRadius, sunRadius} from './eclipse-diagram.js';

function diskCoverage(target, cover, separation) {
  if (separation >= target + cover) return 0;
  if (separation <= Math.abs(target - cover)) return Math.min(1, (cover / target) ** 2);
  const a = (target ** 2 - cover ** 2 + separation ** 2) / (2 * separation);
  const b = separation - a;
  const height = Math.sqrt(Math.max(0, target ** 2 - a ** 2));
  const area = target ** 2 * Math.acos(Math.max(-1, Math.min(1, a / target)))
    + cover ** 2 * Math.acos(Math.max(-1, Math.min(1, b / cover))) - separation * height;
  return Math.max(0, Math.min(1, area / (Math.PI * target ** 2)));
}

export function solarDisks(time, observer) {
  const sun = Equator(Body.Sun, time, observer, false, true).vec;
  const moon = Equator(Body.Moon, time, observer, false, true).vec;
  const sunAngularRadius = Math.asin(sunRadius / (sun.Length() * KM_PER_AU));
  // Astronomy Engine models the Moon as a disk with its polar radius for solar eclipses.
  const moonAngularRadius = Math.asin(1736 / (moon.Length() * KM_PER_AU));
  const separation = AngleBetween(sun, moon) * Math.PI / 180;
  return {sun, moon, sunAngularRadius, moonAngularRadius, separation,
    coverage: diskCoverage(sunAngularRadius, moonAngularRadius, separation)};
}

export function lunarDiskCoverage({x, y, umbra, penumbra}, umbraOverride) {
  const distance = Math.hypot(x, y);
  const umbral = umbraOverride ?? diskCoverage(moonRadius, umbra, distance);
  return {umbra: umbral, penumbraOnly: Math.max(0, diskCoverage(moonRadius, penumbra, distance) - umbral)};
}
