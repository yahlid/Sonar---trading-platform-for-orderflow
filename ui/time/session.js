/* Trading days and regular hours, which follow New York. */

import { chart, options } from '../state.js';

export const DAY = 864e5;
/* ---- New York clock (exchange sessions follow it, including daylight saving) ---- */
const nyFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

const nyCache = new Map();
export function nyOffset(ms) {
  const h = Math.floor(ms / 36e5);
  let o = nyCache.get(h);
  if (o === undefined) {
    const p = {};
    nyFmt.formatToParts(h * 36e5).forEach(x => (p[x.type] = +x.value));
    nyCache.set(h, (o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 36e5));
  }
  return o;
}

// The full futures day runs from 18:00 to 17:00 New York time.
export const fullDay = ms => Math.floor((ms + nyOffset(ms) + 216e5) / DAY);

export const fullStart = ms => fullDay(ms) * DAY - 216e5 - nyOffset(ms);

export function startOf(ms) {
  const n = chart.frame.n;
  if (n <= 18e5) return Math.floor(ms / n) * n;
  const s = fullStart(ms);
  return s + Math.floor((ms - s) / n) * n;
}

/* Is this moment inside the day session? With RTH the bars show only that. */
const inDay = ms => {
  const m = Math.floor(((ms + nyOffset(ms)) % DAY) / 6e4);
  return m >= chart.day[0] && m < chart.day[1];
};

export const shown = ms => options.hours === 'eth' || inDay(ms);

export const dayStart = to => {
  let i = to;
  while (i > 0 && chart.bars[i - 1].day === chart.bars[to].day) i--;
  return i;
};

export const HOURS = { eth: ['ETH', 'All trading hours'], rth: ['RTH', 'Day session only, 9:30 to 16:00 New York'] };

export const hoursNow = () =>
  options.view === 'tpo' ? (options.tpoDay === 'rth' ? 'rth' : 'eth') : options.view === 'flow' ? 'eth' : options.hours;
