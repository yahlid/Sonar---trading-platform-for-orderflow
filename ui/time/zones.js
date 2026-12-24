/* Times in the time zone you chose. */

import { two } from '../common/math.js';
import { market } from '../market/data.js';
import { chart, settings } from '../state.js';

export const TIME = 24;
/* Every time on screen is in the time zone chosen at the bottom right. */
const zoneCache = new Map();

const zoneFmt = {};
export function zoneShift(ms) {
  if (settings.zone === 'local') return -new Date(ms).getTimezoneOffset() * 6e4;
  const h = Math.floor(ms / 9e5),
    key = settings.zone + h;
  let o = zoneCache.get(key);
  if (o === undefined) {
    const f = (zoneFmt[settings.zone] ||= new Intl.DateTimeFormat('en-US', {
        timeZone: settings.zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      })),
      p = {};
    f.formatToParts(h * 9e5).forEach(x => (p[x.type] = +x.value));
    if (zoneCache.size > 2e4) zoneCache.clear();
    zoneCache.set(key, (o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 9e5));
  }
  return o;
}

export const inZone = ms => new Date(ms + zoneShift(ms));

export const dateText = (ms, o) => inZone(ms).toLocaleDateString([], { timeZone: 'UTC', ...o });

export const clock = (ms, sec) => {
  const d = inZone(ms);
  const h = d.getUTCHours(),
    rest = `:${two(d.getUTCMinutes())}${sec ? ':' + two(d.getUTCSeconds()) : ''}`;
  return settings.time.h12 ? `${h % 12 || 12}${rest} ${h < 12 ? 'AM' : 'PM'}` : two(h) + rest;
};

export const nowMs = () => Math.max(market.ms, chart.last ? chart.last[0] : 0);

export const weekOf = b => Math.floor((b.day + 3) / 7);

const monthOf = ms => dateText(ms, { month: 'short' });

const dayParts = ms => {
  const d = inZone(ms);
  return [d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()];
};

/* name: [whole date, without the year] */
export const DATES = {
  dMy: [(d, m, y, mon) => `${d} ${mon} '${two(y % 100)}`, (d, m, mon) => `${d} ${mon}`],
  dMY: [(d, m, y, mon) => `${d} ${mon} ${y}`, (d, m, mon) => `${d} ${mon}`],
  Mdy: [(d, m, y, mon) => `${mon} ${d}, ${y}`, (d, m, mon) => `${mon} ${d}`],
  ymd: [(d, m, y) => `${y}-${two(m)}-${two(d)}`, (d, m) => `${two(m)}-${two(d)}`],
  dmy: [(d, m, y) => `${two(d)}/${two(m)}/${two(y % 100)}`, (d, m) => `${two(d)}/${two(m)}`],
  mdy: [(d, m, y) => `${two(m)}/${two(d)}/${two(y % 100)}`, (d, m) => `${two(m)}/${two(d)}`],
};

export const fullDate = (ms, kind = settings.time.date) => {
  const [d, m, y] = dayParts(ms);
  return (settings.time.day ? dateText(ms, { weekday: 'short' }) + ' ' : '') + DATES[kind][0](d, m, y, monthOf(ms));
};

export const dayName = ms => {
  const [d, m] = dayParts(ms);
  return DATES[settings.time.date][1](d, m, monthOf(ms));
};
