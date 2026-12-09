import {tr} from './lab-language.js';

const clocks = new Map();
const percentage = new Intl.NumberFormat('en', {style:'percent', maximumFractionDigits:2});

function clockParts(date, zone, seconds) {
  const india = zone === 'Asia/Kolkata' || zone === 'Asia/Calcutta';
  const key = `${zone}:${seconds}`;
  if (!clocks.has(key)) clocks.set(key, new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined,
    hourCycle: 'h23', timeZoneName: india ? 'shortOffset' : 'short'
  }));
  const fields = Object.fromEntries(clocks.get(key).formatToParts(new Date(date)).map(({type, value}) => [type, value]));
  return {
    day: `${fields.year}-${fields.month}-${fields.day}`,
    time: `${fields.hour}:${fields.minute}${seconds ? ':' + fields.second : ''}`,
    zone: india && fields.timeZoneName === 'GMT+5:30' ? 'IST' : fields.timeZoneName
  };
}

export function eclipseClock(date, zone = 'UTC', seconds = false) {
  const parts = clockParts(date, zone, seconds);
  return `${parts.day} ${parts.time} ${parts.zone}`;
}

export function phaseName(phase) {
  return {
    'partial-in': tr('Partial ingress', 'आंशिक चरण की शुरुआत'),
    'partial-out': tr('Partial egress', 'आंशिक चरण की वापसी'),
    'penumbral-in': tr('Penumbral ingress', 'हल्की छाया में प्रवेश'),
    'penumbral-out': tr('Penumbral egress', 'हल्की छाया से निकास'),
    partial: tr('Partial phase', 'आंशिक चरण'),
    penumbral: tr('Penumbral phase', 'उपच्छायात्मक चरण'),
    annular: tr('Annularity', 'वलयाकार चरण'),
    total: tr('Totality', 'पूर्ण ग्रहण')
  }[phase];
}

const durationMs = intervals => intervals.reduce((sum, [from, to]) => sum + Date.parse(to) - Date.parse(from), 0);

function duration(ms) {
  const seconds = Math.round(ms / 1000);
  if (!seconds && ms > 0) return tr('<1 s', '<1 से');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  const units = [
    [hours, tr('h', 'घं')], [minutes, tr('m', 'मि')], [rest, tr('s', 'से')]
  ];
  return units.filter(([amount]) => amount > 0).map(([amount, unit]) => `${amount} ${unit}`).join(' ')
    || tr('0 s', '0 से');
}

export function percent(value) {
  if (value > 0 && value < .00005) return '<0.01%';
  if (value < 1 && value >= .99995) return '>99.99%';
  return percentage.format(value);
}

export function renderEclipseCoverage(container, entry) {
  container.replaceChildren();
  container.hidden = !entry?.coverage;
  if (container.hidden) return;
  const block = document.createElement('div');
  block.className = 'eclipse-coverage';
  const heading = document.createElement('strong');
  heading.textContent = tr('Coverage at local maximum', 'स्थानीय अधिकतम पर ढका हिस्सा');
  block.append(heading);
  const metrics = document.createElement('dl');
  const lunar = entry.type === 'lunar';
  const values = lunar ? [
    [tr('Moon in umbra', 'गहरी छाया में चंद्रमा'), percent(entry.coverage.umbra)],
    [tr('Moon in penumbra only', 'केवल हल्की छाया में चंद्रमा'), percent(entry.coverage.penumbraOnly)]
  ] : [[tr('Sun’s disk covered', 'सूर्य का ढका हुआ भाग'), percent(entry.coverage.solar)]];
  values.push([tr('Total visible duration', 'कुल दृश्य अवधि'), duration(durationMs(entry.visible))]);
  for (const [name, value] of values) {
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = value;
    metrics.append(dt, dd);
  }
  block.append(metrics);
  if (lunar || !entry.peakVisible) {
    const note = document.createElement('p');
    note.className = 'lab-note';
    note.textContent = lunar
      ? tr('Percent of the Moon’s disk in each shadow.', 'हर छाया में चंद्रमा के चक्र का प्रतिशत।')
      : tr('Coverage is measured over the whole disk. The horizon may hide part of it.', 'प्रतिशत पूरे सौर चक्र के लिए है। उसका कुछ हिस्सा क्षितिज से नीचे हो सकता है।');
    block.append(note);
  }
  container.append(block);
}

function contactTime(iso, parts, showDay, showZone) {
  const element = document.createElement('time');
  element.dateTime = iso;
  element.textContent = [showDay && parts.day, parts.time, showZone && parts.zone].filter(Boolean).join(' ');
  return element;
}

function phaseRange(start, end, zone) {
  const a = clockParts(start, zone, true);
  const b = clockParts(end, zone, true);
  const range = document.createElement('p');
  range.className = 'eclipse-phase-range';
  const sameDay = a.day === b.day;
  range.append(contactTime(start, a, true, a.zone !== b.zone), ' → ', contactTime(end, b, !sameDay, true));
  return range;
}

export function renderEclipsePhases(container, entry, zone, heading = 'h4') {
  container.replaceChildren();
  container.hidden = !entry?.phases;
  if (container.hidden) return;
  const title = document.createElement(heading);
  title.textContent = tr('Local eclipse phases', 'स्थानीय ग्रहण चरण');
  const list = document.createElement('ol');
  for (const {phase, start, end, visible} of entry.phases) {
    const item = document.createElement('li');
    const header = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = phaseName(phase);
    const length = document.createElement('span');
    length.textContent = visible.length ? duration(durationMs(visible)) : tr('Below horizon', 'क्षितिज से नीचे');
    header.append(name, length);
    item.append(header, ...(visible.length ? visible : [[start, end]]).map(([a, b]) => phaseRange(a, b, zone)));
    if (!visible.length) item.classList.add('eclipse-phase-hidden');
    list.append(item);
  }
  const note = document.createElement('p');
  note.className = 'lab-note';
  note.textContent = tr('Durations count the part above the horizon. Times for hidden phases are shown for reference.',
    'अवधि में केवल क्षितिज के ऊपर का भाग शामिल है। छिपे हुए चरणों का समय संदर्भ के लिए दिया गया है।');
  container.append(title, list, note);
}
