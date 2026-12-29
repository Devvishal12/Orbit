import { indiaWallClock } from './india-time.mjs';
import React from 'react';

const day = 86400000;
const rates = [1, 60, 3600, day / 1000, 7 * day / 1000, 30 * day / 1000, 365.25 * day / 1000, 3 * 365.25 * day / 1000];
const calendar = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: '2-digit', year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
const round = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

export function simulationRate(value) {
  const magnitude = Math.min(7, Math.abs(value));
  const low = Math.floor(magnitude);
  const next = rates[Math.min(low + 1, 7)];
  const speed = rates[low] * (next / rates[low]) ** (magnitude - low);
  return value < 0 ? -speed : speed;
}

function rateLabel(rate) {
  if (!rate) return 'Real rate';
  const speed = Math.abs(simulationRate(rate));
  const divisions = [[365.25 * day / 1000, 'yr'], [day / 1000, 'days'], [3600, 'hr'], [60, 'min'], [1, 'sec']];
  const [unit, name] = divisions.find(([amount]) => speed >= amount) ?? divisions.at(-1);
  return (rate < 0 ? '−' : '') + round.format(speed / unit) + ' ' + name + '/sec';
}

export function TimeArc({ barRef, date, live, playing, rate, mode, speed, onLive, onRate, onPlay, onStep }) {
  const position = (rate + 7) / 14;
  const label = mode === 'timeline' ? speed + '× time-lapse' : rateLabel(rate);
  return <div className="fly-time fly-time-arc" ref={barRef} role="group" aria-label="Simulation time">
    <div className="fly-time-arc-info">
      <button className="fly-live" type="button" aria-pressed={live} onClick={onLive}>LIVE</button>
      <time dateTime={date.toISOString()}>{calendar.format(indiaWallClock(date))}</time>
      <button className="fly-real-rate" type="button" onClick={() => onRate(0)}
        title="Set real rate" aria-label={rate === 0 && mode !== 'timeline' ? 'Real Rate' : 'Reset to real rate, currently ' + label}>{label}</button>
      <time dateTime={date.toISOString()} title="Simulation time in India Standard Time (UTC+05:30)">{clock.format(indiaWallClock(date))} IST</time>
    </div>
    <div className="fly-arc-slider" style={{ '--arc-x': position * 100 + '%', '--arc-y': 5 + 80 * position * (1 - position) + 'px' }}>
      <svg viewBox="0 0 1000 33" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 5 Q500 45 1000 5" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="fly-arc-knob" aria-hidden="true" />
      <input type="range" min="-7" max="7" step="0.05" value={rate} aria-label="Simulation rate"
        aria-valuetext={rateLabel(rate)} onChange={event => onRate(Number(event.target.value))} />
    </div>
    <div className="fly-transport" role="group" aria-label="Time controls">
      <button type="button" aria-label="Reverse one day per second" title="Reverse one day per second"
        aria-pressed={playing && rate === -3 && mode !== 'timeline'} onClick={() => onRate(-3)}>«</button>
      <button type="button" onClick={() => onStep(-1)} aria-label="Step backward one day">−1 day</button>
      <button className="fly-play" type="button" onClick={onPlay}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" onClick={() => onStep(1)} aria-label="Step forward one day">+1 day</button>
      <button type="button" aria-label="Forward one day per second" title="Forward one day per second"
        aria-pressed={playing && rate === 3 && mode !== 'timeline'} onClick={() => onRate(3)}>»</button>
    </div>
  </div>;
}
