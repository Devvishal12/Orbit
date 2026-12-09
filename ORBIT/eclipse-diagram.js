import {Body, GeoMoon, GeoVector, KM_PER_AU} from './vendor/astronomy.js';

export const sunRadius = 695700;
export const moonRadius = 1737.4;
// Match Astronomy Engine's lunar eclipse model, including the effective atmosphere.
const earthShadowRadius = 6371 + 88;
export const vector = ({x, y, z}) => [x, y, z];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalize = v => v.map(value => value / Math.hypot(...v));

export function shadowAxes(forward) {
  const right = normalize([-forward[1], forward[0], 0]);
  const up = [-forward[2] * right[1], forward[2] * right[0], forward[0] * right[1] - forward[1] * right[0]];
  return {right, up};
}

export function lunarShadow(time) {
  const sun = vector(GeoVector(Body.Sun, time, true));
  const moon = vector(GeoMoon(time));
  const forward = normalize(sun).map(component => -component);
  const {right, up} = shadowAxes(forward);
  const along = dot(moon, forward);
  const depth = along / Math.hypot(...sun);
  return {
    x: dot(moon, right) * KM_PER_AU,
    y: -dot(moon, up) * KM_PER_AU,
    offset: moon.map((value, index) => (along * forward[index] - value) * KM_PER_AU),
    umbra: earthShadowRadius - depth * (sunRadius - earthShadowRadius),
    penumbra: earthShadowRadius + depth * (sunRadius + earthShadowRadius)
  };
}

export function lunarPhase({x, y, umbra, penumbra}) {
  const separation = Math.hypot(x, y);
  if (separation + moonRadius <= umbra) return 'total';
  if (separation < umbra + moonRadius) return 'partial';
  if (separation < penumbra + moonRadius) return 'penumbral';
  return 'outside';
}

export function circle(ctx, x, y, radius, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function drawLunarShadow(canvas, current, track) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const centerX = canvas.width / 2, centerY = canvas.height / 2;
  // Keep one scale for the complete slider range, including before first contact.
  const fitX = Math.max(...track.map(point => Math.max(Math.abs(point.x) + moonRadius, point.penumbra)));
  const fitY = Math.max(...track.map(point => Math.max(Math.abs(point.y) + moonRadius, point.penumbra)));
  const scale = Math.min((centerX - 25) / fitX, (centerY - 17) / fitY);
  const screen = point => [centerX + point.x * scale, centerY + point.y * scale];
  const [x, y] = screen(current);
  const radius = moonRadius * scale;
  const edge = current.penumbra * scale;
  const core = current.umbra * scale;

  circle(ctx, centerX, centerY, edge, '#2e2237', '#8c739e');
  circle(ctx, centerX, centerY, core, '#291720', '#d28481');
  ctx.beginPath();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = '#a99fb8';
  track.forEach((point, index) => index ? ctx.lineTo(...screen(point)) : ctx.moveTo(...screen(point)));
  ctx.stroke();
  ctx.setLineDash([]);

  const light = ctx.createRadialGradient(x - radius * .28, y - radius * .34, 0, x, y, radius);
  light.addColorStop(0, '#f9e8cd');
  light.addColorStop(1, '#a69a98');
  circle(ctx, x, y, radius, light);
  ctx.save();
  ctx.clip();
  circle(ctx, centerX, centerY, edge, '#59455b60');
  const copper = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, core);
  copper.addColorStop(0, '#582e35');
  copper.addColorStop(1, '#9f5144');
  circle(ctx, centerX, centerY, core, copper);
  ctx.restore();
  circle(ctx, x, y, radius, null, '#f5cbbb');
  return lunarPhase(current);
}
