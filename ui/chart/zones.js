/* Price ranges that stay on the chart: single prints, stacked imbalances, unfinished auctions. */

import { boxed, rect, seg, spot } from '../common/canvas.js';
import { tint } from '../common/colors.js';
import { openSingles, tpoGroup } from '../market/tpo.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function drawSingles({ g, pw, Y, h, t0, xAt }) {
  for (const s of openSingles(tpoGroup())) {
    if (s.end && (s.end < t0 || !options.singOld)) continue;
    const a = xAt(Math.max(s.from, t0)),
      b = s.end ? xAt(s.end) : pw;
    if (a === null) continue;
    const q = { x: a, y: Y(s.hi + 0.5), w: Math.max(2, (b ?? pw) - a), h: (s.hi - s.lo + 1) * h };
    rect(g, palette.singles, options.singAlpha, q.x, q.y, q.w, q.h);
    spot('singles', 4, (x, y) => boxed(q, x, y, 2));
  }
}

/* Whether you want to see this one. */
function wanted(q) {
  if (q.kind !== 'stack') return options.unfinished;
  if (!options.stacked || (q.end !== null && !options.stackOld)) return false;
  return options.stackSide === 'both' || options.stackSide === (q.side > 0 ? 'buy' : 'sell');
}

export function drawZones(v) {
  for (const q of chart.zones) {
    if (!wanted(q) || q.i > v.to || (q.end !== null && q.end < v.from)) continue;
    const a = v.X(q.i) + v.w,
      b = q.end === null ? v.pw : v.X(q.end) + v.w / 2;
    q.kind === 'stack' ? drawStack(v, q, a, b) : drawUnfinished(v, q, a, b);
  }
}

function drawStack({ g, Y, h }, q, a, b) {
  const r = { x: a, y: Y(q.hi + 0.5), w: Math.max(1, b - a), h: (q.hi - q.lo + 1) * h };
  rect(g, tint(q.side, 'stackBuy', 'stackSell'), options.stackAlpha, r.x, r.y, r.w, r.h);
  spot('stack', 4, (x, y) => boxed(r, x, y, 1));
}

function drawUnfinished({ g, Y }, q, a, b) {
  const y0 = Y(q.lo),
    line = [
      [a, y0],
      [b, y0],
    ];
  seg(g, palette.open, line, 1, [2, 3]);
  spot('imb', 1, (x, y) => x >= a && x <= b && Math.abs(y - y0) < 4);
}
