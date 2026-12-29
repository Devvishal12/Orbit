import { Vector4 } from 'three';

const from = new Vector4(), to = new Vector4();
const intersection = new Vector4();
const tenth = n => Math.round(n * 10) / 10;

// Clip before the perspective divide. A probe can be metres away while the
// other end is hundreds of AU away. Interpolate from the nearer plane crossing
// to avoid losing the small offset when the interpolation factor rounds to 1.
function clip(a, b) {
  if (a >= 0 && b >= 0) return true;
  if (a < 0 && b < 0) return false;
  if (Math.abs(a) < Math.abs(b)) intersection.copy(from).lerp(to, a / (a - b));
  else intersection.copy(to).lerp(from, b / (b - a));
  (a < 0 ? from : to).copy(intersection);
  return true;
}

function onScreen(p, camera) {
  return p.w >= camera.near && p.w <= camera.far && Math.abs(p.x) <= p.w && Math.abs(p.y) <= p.w;
}

export function projectMeasurement(a, b, camera, { width, height }) {
  if (!a || !b || width <= 0 || height <= 0) return null;
  from.set(a.x, a.y, a.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  to.set(b.x, b.y, b.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  const start = onScreen(from, camera), end = onScreen(to, camera);
  // For a perspective camera w is view depth. Using it directly also works
  // when the near/far ratio is too small to recover depth from projected z.
  if (!clip(from.w - camera.near, to.w - camera.near) ||
      !clip(camera.far - from.w, camera.far - to.w) ||
      !clip(from.w + from.x, to.w + to.x) || !clip(from.w - from.x, to.w - to.x) ||
      !clip(from.w + from.y, to.w + to.y) || !clip(from.w - from.y, to.w - to.y)) return null;

  const x1 = tenth((1 + from.x / from.w) * width / 2);
  const y1 = tenth((1 - from.y / from.w) * height / 2);
  const x2 = tenth((1 + to.x / to.w) * width / 2);
  const y2 = tenth((1 - to.y / to.w) * height / 2);
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 3) return null;
  const scale = Math.min(4, length * .18) / length;
  return { x1, y1, x2, y2, start, end, tickX: tenth(-dy * scale), tickY: tenth(dx * scale) };
}

function setPath(node, value) {
  if (node.getAttribute('d') !== value) node.setAttribute('d', value);
}

export function drawMeasurement(pair, relative, camera, size, marks, closeToCraft) {
  const segment = marks.segment.current, ticks = marks.ticks.current, badge = marks.badge.current;
  if (!segment || !ticks || !badge) return;
  // A stable dash origin keeps Swap from moving the connector.
  const [a,b] = pair;
  const line = a && b && a !== b && projectMeasurement(
    relative[a < b ? a : b], relative[a < b ? b : a], camera, size);
  if (!line) {
    setPath(segment, '');
    setPath(ticks, '');
    badge.hidden = true;
    return;
  }
  const {x1,y1,x2,y2,tickX,tickY,start,end} = line;
  const tick = (x,y) => `M${tenth(x-tickX)} ${tenth(y-tickY)}l${2*tickX} ${2*tickY}`;
  // Anchor dashes to the visible endpoint when the other is offscreen.
  setPath(segment, !start && end ? `M${x2} ${y2}L${x1} ${y1}` : `M${x1} ${y1}L${x2} ${y2}`);
  setPath(ticks, (start ? tick(x1,y1) : '') + (end ? tick(x2,y2) : ''));
  const x = (x1+x2)/2, y = (y1+y2)/2;
  badge.hidden = closeToCraft || !start || !end || x < 100 || x > size.width - 100 || y < 40 || y > size.height - 16;
  if (!badge.hidden) {
    badge.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,calc(-100% - 8px))`;
  }
}
