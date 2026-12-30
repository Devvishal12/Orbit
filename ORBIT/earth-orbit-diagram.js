const panel = document.querySelector('#earth-orbit-control');
const plot = panel.querySelector('canvas');
const context = plot.getContext('2d');
const orbit = panel.querySelector('#earth-orbit-day');
const spin = panel.querySelector('#earth-spin-hour');
const orbitReadout = panel.querySelector('#earth-orbit-readout');
const spinReadout = panel.querySelector('#earth-spin-readout');
const year = 365.26;
const eccentricity = 0.0167;
const revolution = 2 * Math.PI;
let drag;

function circle(x, y, radius, color) {
  context.beginPath();
  context.arc(x, y, radius, 0, revolution);
  context.fillStyle = color;
  context.fill();
}

function text(label, x, y) {
  context.fillStyle = '#d7e1ef';
  context.fillText(label, x, y);
}

function draw() {
  const day = orbit.valueAsNumber;
  const hours = spin.valueAsNumber;
  const meanAnomaly = revolution * day / year;
  let eccentricAnomaly = meanAnomaly;
  for (let i = 0; i < 4; i++) eccentricAnomaly = meanAnomaly + eccentricity * Math.sin(eccentricAnomaly);
  const distance = 149.5978707 * (1 - eccentricity * Math.cos(eccentricAnomaly));
  orbitReadout.textContent = `Day ${day.toFixed(1)} · ${distance.toFixed(2)} million km`;
  spinReadout.textContent = `${hours.toFixed(2)} h`;

  context.clearRect(0, 0, plot.width, plot.height);
  context.font = '20px system-ui';
  context.textAlign = 'center';
  text('Orbit around the Sun', 182, 35);
  text('Spin about a tilted axis', 482, 35);

  context.beginPath();
  context.ellipse(182, 145, 137, 73, 0, 0, revolution);
  context.strokeStyle = '#8399b5';
  context.lineWidth = 2;
  context.stroke();
  circle(222, 145, 20, '#ffc084');
  text('Sun', 222, 188);
  const x = 182 + 137 * Math.cos(eccentricAnomaly);
  const y = 145 + 73 * Math.sin(eccentricAnomaly);
  circle(x, y, 10, '#81c4ff');
  text('Earth', x, y + (Math.sin(eccentricAnomaly) < 0 ? -18 : 30));

  context.save();
  context.translate(482, 145);
  context.rotate(23.4 * Math.PI / 180);
  context.setLineDash([5, 6]);
  context.beginPath();
  context.moveTo(0, -76);
  context.lineTo(0, 76);
  context.strokeStyle = '#d7e1ef';
  context.stroke();
  context.setLineDash([]);
  circle(0, 0, 48, '#416a91');

  const phase = hours / 23.9345 * revolution;
  context.strokeStyle = '#a3cbea';
  context.beginPath();
  context.ellipse(0, 0, 48, 14, 0, 0, Math.PI);
  context.stroke();
  const markerX = 48 * Math.sin(phase);
  const markerY = 14 * Math.cos(phase);
  if (markerY >= 0) circle(markerX, markerY, 6, '#ffbd8b');
  context.restore();
  text('Axial tilt ≈ 23.4°', 482, 248);
}

if (context) {
  panel.hidden = false;
  orbit.addEventListener('input', draw);
  spin.addEventListener('input', draw);

  plot.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const bounds = plot.getBoundingClientRect();
    const control = event.clientX - bounds.left < bounds.width * .58 ? orbit : spin;
    drag = { start: event.clientX, value: control.valueAsNumber, control, width: bounds.width };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointermove', event => {
    if (!drag || !plot.hasPointerCapture(event.pointerId)) return;
    const { control, value, start, width } = drag;
    const limit = Number(control.max);
    const shift = (event.clientX - start) / (width * .5) * limit;
    control.value = ((value + shift) % limit + limit) % limit;
    draw();
  });
  plot.addEventListener('lostpointercapture', () => { drag = null; });
  draw();
}
