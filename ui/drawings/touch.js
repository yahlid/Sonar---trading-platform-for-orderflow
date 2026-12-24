/* Which drawing is under the mouse. */

import { clamp } from '../common/math.js';
import { handles } from './draw.js';
import { mouse } from './hand.js';
import { TOOL } from './tools.js';
import { chart } from '../state.js';

/* ---- what is under the pointer ---- */
export const inside = (pts, x, y) => {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = pts[i],
      [c, d] = pts[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
  }
  return r;
};

export const offLine = (a, b, x, y) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    n = dx * dx + dy * dy,
    t = n ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / n, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};

export function touch(x, y) {
  const all = [...(chart.hits || [])].filter(h => h.d !== mouse.measured?.d).reverse(),
    first = all.find(h => h.d === mouse.picked),
    near = (h, r) => handles(h).findIndex(p => Math.hypot(p[0] - x, p[1] - y) < r);
  if (first) {
    const i = near(first, 10);
    if (i >= 0) return { d: first.d, i, part: 'point' };
  }
  for (const h of all) {
    const i = near(h, 8);
    if (i >= 0 && TOOL[h.d.type].n !== 1) return { d: h.d, i, part: 'point' };
    if (
      h.solids.some(p => inside(p, x, y)) ||
      h.segs.some(([p, w]) => p.some((q, n) => n && offLine(p[n - 1], q, x, y) < w / 2 + 5))
    )
      return { d: h.d, part: 'body' };
  }
  for (const h of all) if (h.areas.some(p => inside(p, x, y))) return { d: h.d, part: 'inside' };
  return null;
}
