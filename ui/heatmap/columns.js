/* The columns next to the heatmap: best prices, waiting and traded. */

import { clip, font, rect, seg, text } from '../common/canvas.js';
import { short } from '../common/format.js';
import { nice, seek } from '../common/math.js';
import { market } from '../market/data.js';
import { current } from '../market/order-book.js';
import { leastOf } from '../options.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function bestLines(g, cols, first, ms, X, Y, now, pw, pxSec, fresh) {
  if (options.best === 'filled') {
    /* One unbroken line, asks on top and a bid edge below. A slice shows every price it touched and always reaches back to
       where the last one ended, so a jump is a solid piece and never a hole. Only time without data stays empty. */
    const h = Y(0) - Y(1),
      t = Math.max(2.4, Math.min(5, h)) / 2,
      w = (ms / 1000) * pxSec,
      wide = Math.max(0, (3 - w) / 2),
      bids = new Path2D(),
      asks = new Path2D(),
      between = new Path2D(),
      apart = new Path2D();
    const put = (x, e, [b0, b1, a0, a1], spread) => {
      bids.rect(x, Y(b1) - t, e - x, (b1 - b0) * h + 2.8 * t);
      asks.rect(x, Y(a1) - t, e - x, (a1 - a0) * h + 2 * t);
      const y = Y(a0) + t - 0.5,
        gap = Y(b0) - t + 0.5 - y;
      if (gap > 0) (spread <= 4 ? between : apart).rect(x, y, e - x, gap); // the spread belongs to the line too, only a lasting wide one is faint
    };
    const reach = (r, bid, ask) =>
      bid === null || ask === null
        ? r
        : [Math.min(r[0], bid), Math.max(r[1], bid), Math.min(r[2], ask), Math.max(r[3], ask)];
    const far = s => (s && s.bid !== null && s.ask !== null ? s.ask - s.bid : 0);
    let was = null;
    cols.forEach((s, i) => {
      const x = X((first + i) * ms);
      if (!s?.v || !s.seen) {
        was = null;
        return;
      }
      if (x >= now) return;
      put(
        was ? x - wide : x,
        Math.min(now, x + w + wide + 0.4),
        was ? reach(s.seen, was.bid, was.ask) : s.seen,
        was ? Math.min(far(s), far(was)) : far(s),
      );
      was = s;
    });
    if (
      fresh &&
      was &&
      was.bid !== null &&
      was.ask !== null &&
      market.bid !== null &&
      market.ask !== null &&
      (market.bid !== was.bid || market.ask !== was.ask)
    )
      put(
        now - 3,
        now,
        reach([market.bid, market.bid, market.ask, market.ask], was.bid, was.ask),
        market.ask - market.bid,
      );
    g.fillStyle = palette.bestBid;
    g.fill(bids);
    g.fillStyle = palette.bestAsk;
    g.globalAlpha = 0.2;
    g.fill(apart);
    g.globalAlpha = 1;
    g.fill(between);
    g.fill(asks);
    if (options.extend && fresh && now < pw)
      for (const [p, col] of [
        [market.bid, palette.bestBid],
        [market.ask, palette.bestAsk],
      ])
        if (p !== null)
          seg(
            g,
            col,
            [
              [now, Y(p)],
              [pw, Y(p)],
            ],
            1.5,
            [5, 4],
          );
    return;
  }
  const join = options.best === 'smooth' ? Math.max(1, Math.round(7 / ((ms / 1000) * pxSec))) : 1;
  for (const [k, col] of [
    ['bid', palette.bestBid],
    ['ask', palette.bestAsk],
  ]) {
    g.strokeStyle = col;
    g.lineWidth = 1.5;
    g.beginPath();
    let prev = null;
    if (join === 1)
      cols.forEach((s, i) => {
        if (!s?.v || s[k] === null) {
          prev = null;
          return;
        }
        const x = X((first + i) * ms),
          y = Y(s[k]);
        if (prev === null) g.moveTo(x, y);
        else {
          g.lineTo(x, prev);
          if (y !== prev) g.lineTo(x, y);
        }
        prev = y;
        g.lineTo(Math.min(now, X((first + i + 1) * ms)), y);
      });
    else
      for (let i = -(((first % join) + join) % join); i < cols.length; i += join) {
        let sum = 0,
          n = 0;
        for (let j = Math.max(0, i); j < Math.min(cols.length, i + join); j++)
          if (cols[j]?.v && cols[j][k] !== null) {
            sum += cols[j][k];
            n++;
          }
        if (!n) {
          prev = null;
          continue;
        }
        const x = Math.min(now, X((first + i + join / 2) * ms)),
          y = Y(sum / n);
        prev === null ? g.moveTo(x, y) : g.lineTo(x, y);
        prev = y;
      }
    if (fresh && prev !== null && market[k] !== null) {
      if (join === 1 && Y(market[k]) !== prev) g.lineTo(now, prev);
      g.lineTo(now, Y(market[k]));
    }
    g.stroke();
    g.lineWidth = 1;
    if (options.extend && fresh && market[k] !== null && now < pw)
      seg(
        g,
        col,
        [
          [now, Y(market[k])],
          [pw, Y(market[k])],
        ],
        1.5,
        [5, 4],
      );
  }
}

const rowsAt = h => (h >= 12 ? 1 : nice(12 / h));

/* Orders waiting right now, one bar per price row. When rows are too thin to read, neighbours are added up.
   With a minimum you chose, the numbers and bright bars count only the orders that pass it; the rest stays faint.
   Bars start on the right, facing the traded ones. */
export function waitingColumn(g, x, w, Y, lo, hi, h, ph) {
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
export function tradedColumn(g, x, w, t0, t1, Y, lo, hi, h, ph) {
  const grp = rowsAt(h),
    sum = new Map();
  let max = 1;
  for (let k = seek(chart.trades, t0); k < chart.trades.length && chart.trades[k][0] <= t1; k++) {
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
