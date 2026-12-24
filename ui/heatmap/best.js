/* The best bid and the best ask through time. v is the picture of the heatmap, see view.js. */

import { seg } from '../common/canvas.js';
import { market } from '../market/data.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

const SIDES = [
  ['bid', 'bestBid'],
  ['ask', 'bestAsk'],
];

export function bestLines(v) {
  const filled = options.best === 'filled',
    px = (v.ms / 1000) * v.w,
    join = options.best === 'smooth' ? Math.max(1, Math.round(7 / px)) : 1;
  if (filled) filledLine(v);
  for (const [side, color] of SIDES) {
    if (!filled) oneLine(v, side, palette[color], join);
    if (options.extend && v.fresh && v.now < v.pw) carry(v, market[side], palette[color]);
  }
}

/* From now to the right edge. */
function carry({ g, now, pw, Y }, price, color) {
  if (price === null) return;
  const line = [
    [now, Y(price)],
    [pw, Y(price)],
  ];
  seg(g, color, line, 1.5, [5, 4]);
}

/* ---- filled ----
   One unbroken line, asks on top and a bid edge below. A slice shows every price it touched and always reaches back to
   where the last one ended, so a jump is a solid piece and never a hole. Only time without data stays empty. */
const hasBoth = s => s.bid !== null && s.ask !== null;
const gapOf = s => (hasBoth(s) ? s.ask - s.bid : 0);

/* Stretches the touched prices [lowest and highest bid, lowest and highest ask] so that they meet the slice before. */
const reach = (r, s) =>
  hasBoth(s) ? [Math.min(r[0], s.bid), Math.max(r[1], s.bid), Math.min(r[2], s.ask), Math.max(r[3], s.ask)] : r;

function filledLine({ g, cols, first, ms, X, Y, now, w, fresh }) {
  const h = Y(0) - Y(1),
    t = Math.max(2.4, Math.min(5, h)) / 2,
    px = (ms / 1000) * w,
    wide = Math.max(0, (3 - px) / 2),
    [bids, asks, between, apart] = Array.from({ length: 4 }, () => new Path2D());
  const put = (x, end, [b0, b1, a0, a1], spread) => {
    bids.rect(x, Y(b1) - t, end - x, (b1 - b0) * h + 2.8 * t);
    asks.rect(x, Y(a1) - t, end - x, (a1 - a0) * h + 2 * t);
    const y = Y(a0) + t - 0.5,
      gap = Y(b0) - t + 0.5 - y;
    if (gap > 0) (spread <= 4 ? between : apart).rect(x, y, end - x, gap); // the spread belongs to the line too, only a lasting wide one is faint
  };
  let was = null;
  cols.forEach((s, i) => {
    const x = X((first + i) * ms);
    if (!s?.v || !s.seen) was = null;
    else if (x < now) {
      const end = Math.min(now, x + px + wide + 0.4);
      was ? put(x - wide, end, reach(s.seen, was), Math.min(gapOf(s), gapOf(was))) : put(x, end, s.seen, gapOf(s));
      was = s;
    }
  });
  const moved = was && (market.bid !== was.bid || market.ask !== was.ask);
  if (fresh && moved && hasBoth(was) && hasBoth(market))
    put(now - 3, now, reach([market.bid, market.bid, market.ask, market.ask], was), gapOf(market));
  g.fillStyle = palette.bestBid;
  g.fill(bids);
  g.fillStyle = palette.bestAsk;
  g.globalAlpha = 0.2;
  g.fill(apart);
  g.globalAlpha = 1;
  g.fill(between);
  g.fill(asks);
}

/* ---- as a line: in steps, or smooth with several slices averaged ---- */
function oneLine(v, side, color, join) {
  const { g, now, Y, fresh } = v;
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  const last = join === 1 ? steps(v, side) : averages(v, side, join),
    price = market[side];
  if (fresh && last !== null && price !== null) {
    if (join === 1 && Y(price) !== last) g.lineTo(now, last);
    g.lineTo(now, Y(price));
  }
  g.stroke();
  g.lineWidth = 1;
}

/* Both give the height where the line ends, or null after a hole. */
function steps({ g, cols, first, ms, X, Y, now }, side) {
  let last = null;
  cols.forEach((s, i) => {
    if (!s?.v || s[side] === null) return (last = null);
    const x = X((first + i) * ms),
      y = Y(s[side]);
    if (last === null) g.moveTo(x, y);
    else {
      g.lineTo(x, last);
      if (y !== last) g.lineTo(x, y);
    }
    g.lineTo(Math.min(now, X((first + i + 1) * ms)), y);
    last = y;
  });
  return last;
}

function averages({ g, cols, first, ms, X, Y, now }, side, join) {
  let last = null;
  // groups start at the same moments wherever the picture is, so the line does not wobble
  for (let i = -(((first % join) + join) % join); i < cols.length; i += join) {
    const prices = cols
      .slice(Math.max(0, i), i + join)
      .filter(s => s?.v && s[side] !== null)
      .map(s => s[side]);
    if (!prices.length) {
      last = null;
      continue;
    }
    const x = Math.min(now, X((first + i + join / 2) * ms)),
      y = Y(prices.reduce((a, b) => a + b, 0) / prices.length);
    last === null ? g.moveTo(x, y) : g.lineTo(x, y);
    last = y;
  }
  return last;
}
