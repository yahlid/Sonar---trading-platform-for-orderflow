/* The columns next to the heatmap: orders waiting, and what traded. */

import { clip, font, rect, text } from '../common/canvas.js';
import { short } from '../common/format.js';
import { nice, seek } from '../common/math.js';
import { market } from '../market/data.js';
import { current } from '../market/order-book.js';
import { leastOf } from '../options.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';

const rowsAt = h => (h >= 12 ? 1 : nice(12 / h));

/* Orders waiting right now, one bar per price row. When rows are too thin to read, neighbours are added up.
   With a minimum you chose, the numbers and bright bars count only the orders that pass it; the rest stays faint.
   Bars start on the right, facing the traded ones. */
export function waitingColumn({ g, Y, lo, hi, h, ph }, x, w) {
  const grp = rowsAt(h),
    sum = new Map(),
    least = leastOf('orders');
  if (current())
    for (const [p, s] of market.depth)
      if (p >= lo - grp && p <= hi + grp) {
        const q = Math.floor(p / grp),
          r = sum.get(q) || [0, 0, 0, 0],
          n = Math.abs(s),
          k = s < 0 ? 0 : 1;
        r[k] += n;
        if (n >= least) r[k + 2] += n;
        sum.set(q, r);
      }
  // one huge order must not flatten the rest: the longest bar is a bit above the largest usual size
  const sizes = [...sum.values()].map(r => r[0] + r[1]).sort((m, n) => m - n),
    max = Math.max(1, Math.min(sizes[sizes.length - 1] || 1, (sizes[Math.floor(sizes.length * 0.92)] || 1) * 1.4));
  rect(g, palette.bg, 1, x, 0, w, ph);
  clip(g, x, 0, w, ph, () => {
    font(g, 11);
    for (const [q, r] of sum) {
      const fit = Math.min(1, max / (r[0] + r[1])),
        b = r[0] * fit,
        a = r[1] * fit,
        y = Y((q + 1) * grp - 0.5),
        rh = Math.max(1, h * grp - (h * grp > 6 ? 1 : 0)),
        k = (w - 6) / max,
        b2 = r[2] * fit,
        a2 = r[3] * fit,
        n = r[2] + r[3],
        bar = (col, op, from, size) => rect(g, col, op, x + w - (from + size) * k, y, size * k, rh);
      if (least) {
        bar(palette.bookBid, 0.22, 0, b);
        bar(palette.bookAsk, 0.22, b, a);
      }
      bar(palette.bookBid, 0.9, 0, b2);
      bar(palette.bookAsk, 0.9, b2, a2);
      if (n) text(g, short(n), x + w - 5, y + rh / 2 + 0.5, palette.text, 'right');
    }
  });
}

/* What traded at each price during the time on screen: sold on the left, bought on the right. */
export function tradedColumn({ g, Y, lo, hi, h, ph, t0, stop }, x, w) {
  const grp = rowsAt(h),
    sum = new Map();
  let max = 1;
  for (let k = seek(chart.trades, t0); k < chart.trades.length && chart.trades[k][0] <= stop; k++) {
    const [, p, n, side] = chart.trades[k],
      q = Math.floor(p / grp);
    let r = sum.get(q);
    if (!r) sum.set(q, (r = [0, 0, 0]));
    r[side < 0 ? 0 : side > 0 ? 1 : 2] += n;
    max = Math.max(max, r[0] + r[1] + r[2]);
  }
  rect(g, palette.bg, 1, x, 0, w, ph);
  clip(g, x, 0, w, ph, () => {
    font(g, 11);
    for (const [q, [s, b, u]] of sum) {
      if ((q + 1) * grp < lo || q * grp > hi) continue;
      const y = Y((q + 1) * grp - 0.5),
        rh = Math.max(1, h * grp - (h * grp > 6 ? 1 : 0)),
        k = (w - 6) / max;
      rect(g, palette.dotSell, 0.7, x + 3, y, s * k, rh);
      rect(g, palette.dotBuy, 0.7, x + 3 + s * k, y, b * k, rh);
      if (u) rect(g, palette.dim, 0.5, x + 3 + (s + b) * k, y, u * k, rh);
      text(g, short(s + b + u), x + 7, y + rh / 2 + 0.5);
    }
  });
}
