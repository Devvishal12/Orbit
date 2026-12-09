import {Body, Equator, Horizon, KM_PER_AU, SearchLocalSolarEclipse, SearchRiseSet} from './vendor/astronomy.js';
import {lunarShadow} from './eclipse-diagram.js';
import {lunarDiskCoverage, solarDisks} from './eclipse-observation.js';

const iso = time => time.date.toISOString();
const radius = {[Body.Sun]: 695700, [Body.Moon]: 1738.1};
const day = 86400000;

function aboveHorizon(body, time, observer) {
  const equ = Equator(body, time, observer, true, true);
  const {altitude} = Horizon(time, observer, equ.ra, equ.dec);
  const angularRadius = Math.asin(radius[body] / (equ.dist * KM_PER_AU)) * 180 / Math.PI;
  // Use the same standard refraction and upper limb as SearchRiseSet for a sea-level observer.
  return altitude + angularRadius + 34 / 60 >= 0;
}

function visibleWindow(body, observer, begin, end) {
  const visibleStart = aboveHorizon(body, begin, observer)
    ? begin : SearchRiseSet(body, observer, 1, begin, end.ut - begin.ut);
  if (!visibleStart) return null;
  const visibleEnd = aboveHorizon(body, end, observer)
    ? end : SearchRiseSet(body, observer, -1, visibleStart, end.ut - visibleStart.ut);
  return visibleEnd && visibleEnd.ut > visibleStart.ut ? [visibleStart, visibleEnd] : null;
}

function visibleIntervals(body, observer, begin, end) {
  const intervals = [];
  let from = begin;
  let visible = aboveHorizon(body, from, observer);
  while (from.ut < end.ut) {
    const crossing = SearchRiseSet(body, observer, visible ? -1 : 1, from, end.ut - from.ut);
    const to = crossing ?? end;
    if (visible && to.ut > from.ut) intervals.push([from, to]);
    if (!crossing) break;
    from = crossing.ut > from.ut ? crossing : from.AddDays(1 / 86400);
    visible = !visible;
  }
  return intervals;
}

function coverageAtPeak(solar, event, observer, visiblePeak, peakVisible) {
  if (solar) return {solar: peakVisible ? event.obscuration : solarDisks(visiblePeak, observer).coverage};
  return lunarDiskCoverage(lunarShadow(visiblePeak), peakVisible ? event.obscuration : undefined);
}

// Each pair of contacts encloses the deeper phases until the central interval.
function phaseContacts(solar, event, contacts, aroundPeak) {
  const layers = solar ? [['partial', contacts]] : [['penumbral', contacts]];
  if (solar && event.total_begin) {
    layers.push([event.kind, [event.total_begin.time, event.total_end.time]]);
  }
  if (!solar) {
    if (event.sd_partial) layers.push(['partial', aroundPeak(event.sd_partial)]);
    if (event.sd_total) layers.push(['total', aroundPeak(event.sd_total)]);
  }
  const phases = [];
  const exits = [];
  layers.forEach(([kind, [start, end]], index) => {
    const inner = layers[index + 1]?.[1];
    if (inner) {
      phases.push([`${kind}-in`, start, inner[0]]);
      exits.unshift([`${kind}-out`, inner[1], end]);
    } else {
      phases.push([kind, start, end]);
    }
  });
  return phases.concat(exits);
}

export function localEclipseEntry(type, event, observer, includeDetails = false) {
  const solar = type === 'solar';
  const peak = solar ? event.peak.time : event.peak;
  const aroundPeak = minutes => [peak.AddDays(-minutes / 1440), peak.AddDays(minutes / 1440)];
  const contacts = solar ? [event.partial_begin.time, event.partial_end.time] : aroundPeak(event.sd_penum);
  const body = solar ? Body.Sun : Body.Moon;
  const windows = includeDetails ? visibleIntervals(body, observer, ...contacts)
    : [visibleWindow(body, observer, ...contacts)].filter(Boolean);
  if (!windows.length) return null;

  const start = windows[0][0];
  const end = windows.at(-1)[1];
  const visiblePeak = windows.map(([from, to]) => peak.ut < from.ut ? from : peak.ut > to.ut ? to : peak)
    .reduce((best, candidate) => Math.abs(peak.ut - candidate.ut) < Math.abs(peak.ut - best.ut) ? candidate : best);
  const overlaps = ([from, to]) => windows.some(([rise, set]) => from.ut < set.ut && to.ut > rise.ut);
  let kind = event.kind;
  if (solar) {
    if (event.total_begin && !overlaps([event.total_begin.time, event.total_end.time])) kind = 'partial';
  } else if (event.sd_total && overlaps(aroundPeak(event.sd_total))) {
    kind = 'total';
  } else {
    kind = event.sd_partial && overlaps(aroundPeak(event.sd_partial)) ? 'partial' : 'penumbral';
  }

  const entry = {
    type, kind, time: iso(visiblePeak), start: iso(start), end: iso(end),
    peakVisible: visiblePeak === peak
  };
  if (!includeDetails) return entry;

  const visible = windows.map(([from, to]) => [iso(from), iso(to)]);
  const phases = phaseContacts(solar, event, contacts, aroundPeak).map(([phase, from, to]) => ({
    phase, start: iso(from), end: iso(to),
    visible: windows.map(([rise, set]) => [rise.ut > from.ut ? rise : from, set.ut < to.ut ? set : to])
      .filter(([a, b]) => b.ut > a.ut).map(([a, b]) => [iso(a), iso(b)])
  }));
  return {...entry, phases, visible, coverage: coverageAtPeak(solar, event, observer, visiblePeak, entry.peakVisible)};
}

export function solarEclipseAt(peak, observer, includeDetails = false) {
  const event = SearchLocalSolarEclipse(new Date(peak - day), observer);
  // The next eclipse visible here can be years later than the selected event.
  if (Math.abs(event.peak.time.date - peak) > day / 2) return null;
  return localEclipseEntry('solar', event, observer, includeDetails);
}
