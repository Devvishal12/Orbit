import {Body, Equator, KM_PER_AU, MakeTime, Observer, RotateVector, Rotation_HOR_EQJ, Vector} from './vendor/astronomy.js';
import {circle, dot, lunarPhase, lunarShadow, moonRadius, normalize, shadowAxes, vector} from './eclipse-diagram.js';
import {lunarDiskCoverage, solarDisks} from './eclipse-observation.js';
import {eclipseClock, percent, phaseName} from './eclipse-phase-details.js';
import {tr} from './lab-language.js';

const refractionAtHorizon = (34 / 60) * Math.PI / 180;
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

function camera(time, observer, disk) {
  const forward = normalize(vector(disk));
  const zenith = vector(RotateVector(Rotation_HOR_EQJ(time, observer), new Vector(0, 0, 1, time)));
  const horizontal = cross(forward, zenith);
  const altitude = Math.asin(Math.max(-1, Math.min(1, dot(forward, zenith))));
  if (Math.hypot(...horizontal) < 1e-6) return {forward, altitude, ...shadowAxes(forward)};
  const right = normalize(horizontal);
  return {forward, altitude, right, up: cross(right, forward)};
}

function paintSky(ctx, width, height, lunar, darkness) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, lunar ? '#080d19' : '#151a29');
  sky.addColorStop(1, lunar ? '#152539' : '#3e3a47');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  if (darkness > 0) {
    ctx.fillStyle = `rgba(6,10,19,${darkness * .8})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function paintHorizon(ctx, width, height, y) {
  if (y >= height) return;
  ctx.fillStyle = '#0a1220';
  ctx.fillRect(0, Math.max(0, y), width, height);
  if (y > 0) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.strokeStyle = '#8293a7';
    ctx.stroke();
  }
}

function paintSun(ctx, x, y, radius, moonX, moonY, moonRadiusPx, central) {
  if (central) {
    const glow = ctx.createRadialGradient(x, y, radius * .88, x, y, radius * 1.85);
    glow.addColorStop(0, '#f5e9d075');
    glow.addColorStop(.32, '#ffd9a844');
    glow.addColorStop(1, '#ffdfaa00');
    circle(ctx, x, y, radius * 1.85, glow);
  }
  const sun = ctx.createRadialGradient(x - radius*.17, y - radius*.24, 0, x, y, radius);
  sun.addColorStop(0, '#fff1ba');
  sun.addColorStop(.78, '#ffcd76');
  sun.addColorStop(1, '#f89446');
  circle(ctx, x, y, radius, sun);
  ctx.save();
  ctx.clip();
  circle(ctx, moonX, moonY, moonRadiusPx, '#080d16');
  ctx.restore();
  if (central) circle(ctx, moonX, moonY, moonRadiusPx, '#080d16');
}

function paintMoon(ctx, x, y, radius, shadowX, shadowY, umbra, penumbra, image) {
  const surface = ctx.createRadialGradient(x - radius*.3, y - radius*.34, 0, x, y, radius);
  surface.addColorStop(0, '#f4e6cc');
  surface.addColorStop(1, '#958e91');
  circle(ctx, x, y, radius, surface);
  ctx.save();
  ctx.clip();
  if (image.complete && image.naturalWidth) {
    // The bundled disk artwork has a transparent border.
    ctx.drawImage(image, 16, 16, 468, 468, x-radius, y-radius, radius*2, radius*2);
  }
  const outer = ctx.createRadialGradient(shadowX, shadowY, umbra, shadowX, shadowY, penumbra);
  outer.addColorStop(0, '#201c32a8');
  outer.addColorStop(.6, '#25263a55');
  outer.addColorStop(1, '#29243a00');
  circle(ctx, shadowX, shadowY, penumbra, outer);
  const core = ctx.createRadialGradient(shadowX, shadowY, 0, shadowX, shadowY, umbra);
  core.addColorStop(0, '#55251deb');
  core.addColorStop(1, '#8b3929c9');
  circle(ctx, shadowX, shadowY, umbra, core);
  ctx.restore();
}

function solarPhase({separation, sunAngularRadius, moonAngularRadius}) {
  if (separation >= sunAngularRadius + moonAngularRadius) return 'outside';
  if (separation + sunAngularRadius <= moonAngularRadius) return 'total';
  if (separation + moonAngularRadius <= sunAngularRadius) return 'annular';
  return 'partial';
}

const coverageLabels = lunar => lunar ? [
  ['umbra', tr('Moon in umbra', 'गहरी छाया में चंद्रमा')],
  ['penumbraOnly', tr('Moon in penumbra only', 'केवल हल्की छाया में चंद्रमा')]
] : [['solar', tr('Sun’s disk covered', 'सूर्य का ढका हुआ भाग')]];

export function createLocalEclipseView(canvas, readout) {
  const ctx = canvas.getContext('2d');
  const moonImage = new Image();
  let observer, site, lunar, phases, visibility, peak, peakCoverage, values, phaseOutput, clock, lastTime;
  moonImage.onload = () => {
    if (observer && lunar && lastTime !== undefined) {
      const current = lastTime;
      lastTime = undefined;
      draw(current);
    }
  };

  function clear() {
    observer = undefined;
    lastTime = undefined;
    readout.hidden = true;
    delete canvas.dataset.phase;
    delete canvas.dataset.stage;
  }

  function setLocation(type, location, entry) {
    observer = new Observer(location.latitude, location.longitude, 0);
    site = location;
    lunar = type === 'lunar';
    phases = entry?.phases?.map(phase => ({code: phase.phase, start: Date.parse(phase.start), end: Date.parse(phase.end)}));
    visibility = entry?.visible?.map(([start, end]) => [Date.parse(start), Date.parse(end)]);
    peak = entry?.time ? Date.parse(entry.time) : undefined;
    peakCoverage = entry?.coverage;
    lastTime = undefined;
    delete canvas.dataset.stage;
    if (lunar && !moonImage.src) moonImage.src = 'assets/moon.webp';

    clock = document.createElement('time');
    phaseOutput = document.createElement('strong');
    phaseOutput.className = 'eclipse-live-phase';
    const metrics = document.createElement('dl');
    values = coverageLabels(lunar).map(([key, name]) => {
      const label = document.createElement('dt');
      label.textContent = name;
      const value = document.createElement('dd');
      value.dataset.coverage = key;
      metrics.append(label, value);
      return [key, value];
    });
    readout.replaceChildren(clock, phaseOutput, metrics);
    readout.hidden = false;
    canvas.setAttribute('aria-label', lunar
      ? tr('Illustrated lunar eclipse from the selected location', 'चुने गए स्थान से चंद्र ग्रहण का चित्रित दृश्य')
      : tr('Illustrated solar eclipse from the selected location', 'चुने गए स्थान से सूर्य ग्रहण का चित्रित दृश्य'));
  }

  function draw(date) {
    if (!observer || date === lastTime) return;
    lastTime = date;
    const time = MakeTime(new Date(date));
    const width = canvas.width, height = canvas.height;
    const x = width / 2, y = height / 2;
    const radius = Math.min(width, height) * .235;
    let coverage, phase, altitude, angularRadius, visible;
    const knownPhase = phases?.find(item => date >= item.start && date < item.end)?.code;
    const aboveHorizon = (altitude, angularRadius) => knownPhase && visibility
      ? visibility.some(([start, end]) => date >= start && date <= end)
      : altitude + angularRadius >= 0;
    if (lunar) {
      const moon = Equator(Body.Moon, time, observer, false, true).vec;
      const view = camera(time, observer, moon);
      const shadow = lunarShadow(time);
      altitude = view.altitude + refractionAtHorizon;
      angularRadius = Math.asin(moonRadius / (moon.Length() * KM_PER_AU));
      visible = aboveHorizon(altitude, angularRadius);
      phase = knownPhase ?? (phases ? 'outside' : lunarPhase(shadow));
      coverage = lunarDiskCoverage(shadow);
      paintSky(ctx, width, height, true, 0);
      if (visible) {
        const scale = radius / moonRadius;
        paintMoon(ctx, x, y, radius,
          x + dot(shadow.offset, view.right)*scale, y - dot(shadow.offset, view.up)*scale,
          shadow.umbra*scale, shadow.penumbra*scale, moonImage);
      }
    } else {
      const disks = solarDisks(time, observer);
      const view = camera(time, observer, disks.sun);
      altitude = view.altitude + refractionAtHorizon;
      angularRadius = disks.sunAngularRadius;
      visible = aboveHorizon(altitude, angularRadius);
      phase = knownPhase ?? (phases ? 'outside' : solarPhase(disks));
      coverage = {solar: phase === 'total' ? 1 : disks.coverage};
      paintSky(ctx, width, height, false, coverage.solar ** 8);
      if (visible) {
        const moon = normalize(vector(disks.moon));
        const scale = radius / angularRadius;
        const facing = dot(moon, view.forward);
        paintSun(ctx, x, y, radius,
          x + Math.atan2(dot(moon, view.right), facing)*scale,
          y - Math.atan2(dot(moon, view.up), facing)*scale,
          disks.moonAngularRadius*scale, phase === 'total');
      }
    }

    paintHorizon(ctx, width, height, y + altitude*radius/angularRadius);
    if (!visible) phase = 'below';
    if (visible && date === peak && peakCoverage) coverage = peakCoverage;
    if (phase === 'outside') coverage = {solar: 0, umbra: 0, penumbraOnly: 0};

    clock.dateTime = time.date.toISOString();
    const stamp = eclipseClock(date, site.zone, true);
    if (clock.textContent !== stamp) clock.textContent = stamp;
    if (canvas.dataset.stage !== phase) {
      canvas.dataset.stage = phase;
      canvas.dataset.phase = phase.replace(/-(in|out)$/, '');
      phaseOutput.textContent = phase === 'below' ? tr('Below the horizon', 'क्षितिज से नीचे')
        : phase === 'outside' ? tr('No eclipse at this time', 'इस समय ग्रहण नहीं है') : phaseName(phase);
    }
    for (const [key, value] of values) {
      const text = visible ? percent(coverage[key]) : '—';
      if (value.textContent !== text) value.textContent = text;
    }
  }

  return {clear, setLocation, draw};
}
