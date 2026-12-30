import {withButtonFeedback} from './action-feedback.js';
import {tr} from './lab-language.js';

const syncEvery = 60000;
const requestTimeout = 7500;
const zones = [['utc', 'UTC', 'UTC'], ['ist', 'Asia/Kolkata', 'IST']];

export function atomicClockMarkup() {
  return `
    <section id="atomic-clock" class="lab-panel atlas-surface atomic-clock" aria-labelledby="atomic-clock-title">
      <div class="atomic-clock-header">
        <h3 id="atomic-clock-title">${tr('Atomic clock', 'परमाणु घड़ी')}</h3>
        <button id="atomic-clock-sync" class="filter" type="button">${tr('Sync now', 'अभी सिंक करें')}</button>
      </div>
      <div class="atomic-clock-faces">
        ${zones.map(([id, , short]) => `
          <div class="atomic-clock-face">
            <span class="atomic-clock-zone">${short}</span>
            <time id="atomic-clock-${id}" class="atomic-clock-time" aria-live="off"></time>
            <span id="atomic-clock-${id}-date" class="atomic-clock-date"></span>
          </div>
        `).join('')}
      </div>
      <div class="atomic-clock-meta">
        <p id="atomic-clock-status" role="status"></p>
        <a href="https://www.time.gov/" target="_blank" rel="noopener noreferrer">NIST time.gov</a>
      </div>
    </section>`;
}

export function mountAtomicClock(q) {
  const panel = q('atomic-clock');
  const status = q('atomic-clock-status');
  const button = q('atomic-clock-sync');
  const locale = tr('en-GB', 'hi-IN');
  const faces = zones.map(([id, timeZone]) => ({
    clock: q(`atomic-clock-${id}`),
    day: q(`atomic-clock-${id}-date`),
    formatTime: new Intl.DateTimeFormat(locale, {
      timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }),
    formatDay: new Intl.DateTimeFormat(locale, {timeZone, day: 'numeric', month: 'short', year: 'numeric'})
  }));
  let anchor;
  let request;
  let lastSecond;
  let disposed = false;

  function draw() {
    const ms = anchor ? anchor.utcMs + performance.now() - anchor.at : Date.now();
    const second = Math.floor(ms / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    const date = new Date(ms);
    for (const {clock, day, formatTime, formatDay} of faces) {
      clock.dateTime = date.toISOString();
      clock.textContent = formatTime.format(date);
      const text = formatDay.format(date);
      if (day.textContent !== text) day.textContent = text;
    }
  }

  function setStatus(state, text) {
    panel.dataset.source = state;
    status.textContent = text;
  }

  async function sync() {
    if (request || disposed) return;
    const controller = new AbortController();
    request = controller;
    button.disabled = true;
    if (!anchor) setStatus('syncing', tr('Syncing with NIST…', 'NIST के साथ सिंक हो रही है…'));
    const start = performance.now();
    const deadline = setTimeout(() => controller.abort(), requestTimeout);
    try {
      const response = await fetch('/api/atomic-time', {cache: 'no-store', signal: controller.signal});
      if (!response.ok) throw new Error('Reference unavailable');
      const sample = await response.json();
      const end = performance.now();
      if (disposed) return;
      if (sample.source !== 'nist' || !Number.isFinite(sample.utcMs) || sample.utcMs < 0 || sample.utcMs >= 253402300800000 ||
          !Number.isFinite(sample.uncertaintyMs) || sample.uncertaintyMs < 0 ||
          !Number.isFinite(sample.serverWorkMs) || sample.serverWorkMs < 0) {
        throw new Error('Invalid time sample');
      }
      const transit = Math.max(0, end - start - sample.serverWorkMs) / 2;
      anchor = {utcMs: sample.utcMs + transit, at: end};
      const estimate = Math.ceil(sample.uncertaintyMs + transit).toLocaleString(locale);
      setStatus('nist', tr(`Synced with NIST · estimated uncertainty ±${estimate} ms`,
        `NIST से सिंक · नेटवर्क समय का अनुमान ±${estimate} मि.से.`));
      return true;
    } catch {
      if (disposed) return;
      anchor = undefined;
      setStatus('device', tr('Using device time · NIST sync unavailable', 'डिवाइस का समय · NIST सिंक उपलब्ध नहीं है'));
      return false;
    } finally {
      clearTimeout(deadline);
      request = undefined;
      if (!disposed) {
        button.disabled = false;
        draw();
      }
    }
  }

  function onVisible() {
    if (!document.hidden) {
      draw();
      void sync();
    }
  }

  button.addEventListener('click', () => withButtonFeedback(button, sync, {
    loading: tr('Syncing…', 'सिंक हो रहा है…'),
    success: tr('Synced', 'सिंक हो गया'),
    error: tr('Sync failed', 'सिंक नहीं हुआ')
  }));
  document.addEventListener('visibilitychange', onVisible);
  draw();
  void sync();
  const tick = setInterval(() => { if (!document.hidden) draw(); }, 100);
  const resync = setInterval(() => { if (!document.hidden) void sync(); }, syncEvery);

  return () => {
    disposed = true;
    request?.abort();
    clearInterval(tick);
    clearInterval(resync);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
