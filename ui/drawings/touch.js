/* Which drawing is under the mouse. */

import { inside, offLine } from '../common/math.js';
import { handles } from './draw.js';
import { mouse } from './hand.js';
import { TOOL } from './tools.js';
import { chart } from '../state.js';

/* ---- what is under the pointer ---- */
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
