/* What happened to large orders: pulled, filled, refilled. */

import { levelSeen, setCounted } from '../alerts/alerts.js';
import { two } from '../common/math.js';
import { market } from './data.js';

export const KINDS = {
  add: 'Placed',
  stay: 'Still there after 5 min',
  pull: 'Pulled',
  fill: 'Filled',
  ice: 'Possible iceberg',
};

export const SURE = ['', 'low', 'medium', 'high'];
export let ranks = new Map();
export let eventsDue = true;
/* An event stands out when it is among the 30 largest of its kind in the hour before it. This is decided once, when it
   happens, so a mark never appears or disappears later. Orders pulled far from the price are compared separately. */
export function standsOut(e) {
  if (e.k === 'ice') return true;
  const key = e.k + (e.k === 'pull' && e.b > 20 ? 'far' : ''),
    n = e.k === 'fill' ? e.f : e.n;
  let r = ranks.get(key);
  if (!r) ranks.set(key, (r = []));
  let from = 0;
  while (from < r.length && r[from][0] < e.s - 36e5) from++;
  if (from) r.splice(0, from);
  let above = 0;
  for (const [, m] of r) if (m >= n) above++;
  r.push([e.s, n]);
  return above < Math.max(6, 30 * Math.min(1, (e.s - r[0][0]) / 36e5));
}

export function putEvent(e) {
  if (!KINDS[e.k]) return null;
  eventsDue = true;
  e = { ...e, loud: standsOut(e) };
  if (e.k === 'ice') {
    const old = market.ices.get(e.i);
    if (old) market.events.splice(market.events.lastIndexOf(old), 1);
    market.ices.set(e.i, e);
  } // the same one, now more certain
  market.events.push(e);
  if (market.events.length > 20000) market.events.splice(0, 2000);
  return e;
}

export function loadEvents(list) {
  setCounted({});
  levelSeen.clear();
  market.events = [];
  market.ices = new Map();
  ranks = new Map();
  eventsDue = true;
  market.log = [...list];
  list.forEach(putEvent);
}

export const lasted = ms =>
  ms < 9950
    ? (ms / 1000).toFixed(1) + ' s'
    : ms < 6e4
      ? Math.round(ms / 1000) + ' s'
      : `${Math.floor(ms / 6e4)} min ${two(Math.floor(ms / 1000) % 60)} s`;

export const sizeOf = e => (e.k === 'fill' || e.k === 'ice' ? e.f : e.n);

export function setEventsDue(value) {
  return (eventsDue = value);
}

export function setRanks(value) {
  return (ranks = value);
}
