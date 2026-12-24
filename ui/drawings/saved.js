/* Drawings and tool settings as they are kept. */

import { HAND, cleanStyle } from './fields.js';
import { STARRED, TOOL_GROUPS } from './groups.js';
import { TOOL } from './tools.js';
import { market } from '../market/data.js';
import { settings } from '../state.js';

export const drawingList = () => (settings.drawings[market.root] ||= []);

const OLD = {
  hline: 'hline',
  ray: 'hray',
  vline: 'vline',
  trend: 'trend',
  box: 'rect',
  retrace: 'fib',
  range: 'range',
  note: 'note',
};

export function cleanDrawing(d) {
  const old = d?.a && !d.pts,
    type = old ? OLD[d.type] : d?.type,
    t = Object.hasOwn(TOOL, type) && type !== 'ruler' && TOOL[type];
  if (!t) return null;
  const pts = (old ? (t.n === 1 ? [d.a] : [d.a, d.b]) : Array.isArray(d.pts) ? d.pts : [])
    .slice(0, 600)
    .filter(p => Number.isFinite(p?.t) && Number.isFinite(p?.p))
    .map(p => ({ t: p.t, p: p.p }));
  if (!pts.length || (t.n > 0 && pts.length < t.n)) return null;
  const out = { type, pts, ...cleanStyle(type, d) };
  if (d.locked) out.locked = true;
  if (d.hidden) out.hidden = true;
  if (type === 'long' || type === 'short') {
    if (pts.length < 3) return null;
  }
  if (type === 'barspattern') {
    if (!Array.isArray(d.data)) return null;
    out.data = d.data.slice(0, 301).filter(r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite));
  }
  return out;
}

export function cleanDrawings(all) {
  const out = {};
  for (const [root, list] of Object.entries(all || {}))
    if (/^[A-Z0-9]{1,6}$/.test(root) && Array.isArray(list))
      out[root] = list.slice(0, 500).map(cleanDrawing).filter(Boolean);
  return out;
}

/* What is remembered about the tools: the last look of each, templates, stars, and the switches at the bottom of the bar. */
export function cleanTools(t) {
  const ok = k => Object.hasOwn(TOOL, k) && k !== 'ruler',
    by = (o, f) =>
      Object.fromEntries(
        Object.entries(o || {})
          .filter(([k]) => ok(k))
          .map(([k, v]) => [k, f(k, v)]),
      );
  return {
    look: by(t?.look, cleanStyle),
    sets: by(t?.sets, (k, v) =>
      Object.fromEntries(
        Object.entries(v || {})
          .slice(0, 40)
          .map(([n, s]) => [n.slice(0, 30), cleanStyle(k, s)]),
      ),
    ),
    stars: Array.isArray(t?.stars) ? [...new Set(t.stars.filter(ok))] : [...STARRED],
    last: Object.fromEntries(
      TOOL_GROUPS.map(([g, , rows]) => {
        const all = rows.flatMap(r => r[1]);
        return [g, all.includes(t?.last?.[g]) ? t.last[g] : all[0]];
      }),
    ),
    hand: HAND.has(t?.hand) ? t.hand : 'cross',
    magnet: t?.magnet !== false,
    keep: !!t?.keep,
    lock: !!t?.lock,
    hide: false,
    bar: { on: t?.bar?.on !== false, x: +t?.bar?.x || 0, y: +t?.bar?.y || 0 },
  };
}
