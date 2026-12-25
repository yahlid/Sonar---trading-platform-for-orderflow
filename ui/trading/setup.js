/* What the trading panel is set to. */

import { market } from '../market/data.js';
import { MICRO, TICK_VALUE } from '../market/markets.js';
import { settings } from '../state.js';

export const UNITS = [
  ['ticks', 'Ticks'],
  ['points', 'Points'],
  ['money', 'Money'],
];

const START = {
  by: 'lots',
  n: 1,
  risk: 250,
  diffOn: false,
  diff: 4,
  oco: true,
  linked: false,
  sl: { on: true, by: 'ticks', v: 40 },
  tp: { on: true, by: 'ticks', v: 80 },
  be: { on: false, by: 'ticks', v: 20, w: 1 },
  trail: { on: false, by: 'ticks', v: 20, w: 20 },
};

const count = (v, usual, least = 0, most = 1e6) => (Number.isFinite(v) && v >= least && v <= most ? v : usual);
const cleanRule = (r, was) => ({
  on: typeof r?.on === 'boolean' ? r.on : was.on,
  by: UNITS.some(([k]) => k === r?.by) ? r.by : was.by,
  v: count(r?.v, was.v),
  ...('w' in was && { w: count(r?.w, was.w) }),
});

export const cleanDesk = d => ({
  by: d?.by === 'risk' ? 'risk' : 'lots',
  n: Math.round(count(d?.n, START.n, 1, 9999)),
  risk: count(d?.risk, START.risk),
  diffOn: !!d?.diffOn,
  diff: Math.round(count(d?.diff, START.diff, 0, 1000)),
  oco: d?.oco !== false,
  linked: !!d?.linked,
  as: Object.fromEntries(Object.entries(d?.as || {}).filter(([k, v]) => partners(k).includes(v))),
  ...Object.fromEntries(['sl', 'tp', 'be', 'trail'].map(k => [k, cleanRule(d?.[k], START[k])])),
});

/* A market and its small or large twin: the chart can show NQ while you trade MNQ. Both have the same prices. */
export function partners(root) {
  const large = Object.keys(MICRO).find(k => MICRO[k] === root);
  return [root, MICRO[root] || large].filter(Boolean);
}
export const tradedRoot = () => settings.desk.as[market.root] || market.root;
export const worth = () => TICK_VALUE[tradedRoot()] || 0;

/* A distance in ticks, whatever it was typed in. Money is for all n contracts together. */
export const toTicks = (by, v, n) =>
  Math.round(by === 'ticks' ? v : by === 'points' ? v / market.tick : v / ((worth() || 1) * n));
