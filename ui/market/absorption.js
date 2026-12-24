/* Large volume that did not move the price. */

import { median } from '../common/math.js';
import { barAt } from './bars.js';
import { market } from './data.js';
import { chart, options } from '../state.js';

/* ---- absorption ----
   Many contracts trade into one price within a short time, and the price does not go through it: someone is waiting there
   and taking all of it. Sellers hitting a bid that holds are absorbed by buyers, and the reverse.
   A mark is only made once the level has held, and after that it never moves or disappears. */
const watchers = new Map();

let habits = null;
export function watcher(o) {
  return {
    first: market.trades[0],
    n: 0,
    wait: o.time * 1000,
    size: o.size,
    past: o.past,
    back: o.back,
    hold: o.hold,
    open: [],
    hits: new Map(),
    marks: [],
  };
}

export function watch(w) {
  const list = w.list || market.trades;
  for (; w.n < list.length; w.n++) {
    const [ms, p, n, side] = list[w.n];
    for (let i = w.open.length - 1; i >= 0; i--) {
      const e = w.open[i],
        away = (p - e.p) * e.side,
        broke = away < -w.past;
      if (!broke && away < w.back && ms - e.last <= w.wait) continue;
      w.open.splice(i, 1);
      e.held = !broke;
      if (w.hold && !broke) {
        e.seen = ms;
        w.marks.push(e);
      }
    }
    if (!side) continue;
    const key = p * 2 + (side > 0 ? 1 : 0),
      now = w.open.find(e => e.key === key);
    if (now) {
      now.n += n;
      now.ts += (ms - now.t0) * n;
      now.last = ms;
      now.t = now.t0 + now.ts / now.n;
      continue;
    }
    let q = w.hits.get(key);
    if (!q) w.hits.set(key, (q = { list: [], from: 0, sum: 0 }));
    q.list.push([ms, n, w.n]);
    q.sum += n;
    while (ms - q.list[q.from][0] > w.wait) q.sum -= q.list[q.from++][1];
    if (q.from > 200) {
      q.list.splice(0, q.from);
      q.from = 0;
    }
    if (q.sum < w.size) continue;
    // only what traded since the price was last beyond this level counts
    for (let k = w.n; k >= q.list[q.from][2]; k--)
      if ((p - list[k][1]) * side < -w.past) {
        while (q.from < q.list.length && q.list[q.from][2] < k) q.sum -= q.list[q.from++][1];
        break;
      }
    if (q.sum < w.size) continue;
    const t0 = q.list[q.from][0];
    let ts = 0;
    for (let k = q.from; k < q.list.length; k++) ts += (q.list[k][0] - t0) * q.list[k][1];
    const e = { key, p, side: -side, n: q.sum, t0, ts, last: ms, t: t0 + ts / q.sum, seen: ms, held: null };
    w.hits.delete(key);
    w.open.push(e);
    if (!w.hold) w.marks.push(e);
  }
  return w;
}

/* Automatic settings for this market: how far price usually moves in the chosen time, and the smallest size that gives
   at most 30 marks per hour of trading. Worked out once when the data loads, so marks already shown stay. */
const SIZES = [
  5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1500, 2000,
  3000, 5000,
];

export function habit() {
  const id = `${market.root}|${options.absTime}|${options.absPast}`;
  if (habits?.load !== market.minutes) habits = { load: market.minutes, by: new Map() };
  const old = habits.by.get(id);
  if (old) return old;
  if (market.trades.length < 2000) return { size: 20, back: 3 };
  const out = habitOf(market.trades);
  habits.by.set(id, out);
  return out;
}

export function habitOf(t) {
  const wait = options.absTime * 1000,
    moves = [],
    from = Math.max(0, t.length - 2e5);
  let slot = -1,
    lo = 0,
    hi = 0,
    open = 0;
  for (let k = from; k < t.length; k++) {
    const s = Math.floor(t[k][0] / wait),
      p = t[k][1];
    if (k > from) open += Math.min(6e4, t[k][0] - t[k - 1][0]);
    if (s !== slot) {
      if (slot >= 0) moves.push(hi - lo);
      slot = s;
      lo = hi = p;
    }
    if (p < lo) lo = p;
    if (p > hi) hi = p;
  }
  const back = Math.max(2, Math.round(median(moves) / 2)),
    most = Math.max(5, (open / 36e5) * 30),
    many = size =>
      watch({ ...watcher({ time: options.absTime, size, past: options.absPast, back, hold: true }), list: t, n: from })
        .marks.length > most;
  let a = 0,
    b = SIZES.length - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (many(SIZES[m])) a = m + 1;
    else b = m;
  }
  return { size: SIZES[a], back };
}

export function absorbed() {
  if (!market.trades.length) return [];
  const h = habit(),
    o = {
      time: options.absTime,
      size: options.absSize || h.size,
      past: options.absPast,
      back: h.back,
      hold: options.absHold,
    },
    id = Object.values(o).join();
  let w = watchers.get(id);
  if (!w || w.first !== market.trades[0] || w.n > market.trades.length) {
    if (watchers.size > 6) watchers.clear();
    watchers.set(id, (w = watcher(o)));
  }
  return watch(w).marks;
}

/* The start of the first bar that went through an absorbed price later on, or null while it still holds. */
export function brokenAt(e) {
  const s =
    e.by?.gen === chart.gen && e.by.of === chart
      ? e.by
      : (e.by = { gen: chart.gen, of: chart, i: Math.floor(barAt(e.last)) + 1, t: null });
  if (s.t !== null) return s.t;
  for (; s.i < chart.bars.length; s.i++) {
    const b = chart.bars[s.i];
    if (e.side > 0 ? b.l < e.p - options.absPast : b.h > e.p + options.absPast) return (s.t = b.t);
    if (s.i === chart.bars.length - 1) break;
  }
  return null;
}
