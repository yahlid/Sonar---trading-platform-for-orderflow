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
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${sec ? ':' + two(d.getUTCSeconds()) : ''}`;
};

export const dayName = ms => dateText(ms, { day: 'numeric', month: 'short' });

export const nowMs = () => Math.max(market.ms, chart.last ? chart.last[0] : 0);
