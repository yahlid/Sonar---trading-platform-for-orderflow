/* The order book cut into columns, as wide as the zoom needs. */

import { market } from '../market/data.js';
import { GAP, LENGTHS } from '../market/order-book.js';
import { chart, options } from '../state.js';

export const noScale = () => ({ at: 0, top: 0, all: [], lows: new Map() });

export let slices = new Map();
let scale = noScale();
/* The book cut into equal slices of time, fixed to the clock, so a finished slice never changes while the chart moves.
   Each price gets its average size over the slice: an order that was there for half of it counts half. */
export function sliceRange(ms, a, b) {
  let cache = slices.get(ms);
  if (!cache) {
    if (slices.size > 7) slices.delete(slices.keys().next().value);
    slices.set(ms, (cache = new Map()));
  }
  b = Math.min(b, Math.floor(market.ms / ms));
  if (cache.size > 24000) cache.clear();
  for (let i = a; i <= b; i++) {
    if (cache.get(i)?.done) continue;
    let e = i;
    while (e < b && !cache.get(e + 1)?.done) e++;
    buildSlices(cache, ms, i, e);
    i = e;
  }
  return cache;
}

function buildSlices(cache, ms, a, b) {
  const from = a * ms,
    to = Math.min((b + 1) * ms, market.ms),
    book = market.book;
  if (!book.length || to < book[0].t) {
    for (let i = a; i <= b; i++) cache.set(i, { done: (i + 1) * ms <= market.ms, v: null });
    return;
  }
  let c = book.length - 1;
  while (c > 0 && book[c].t > from) c--;
  const off = market.low,
    n = market.high - off + 1,
    size = new Int32Array(n),
    since = new Float64Array(n),
    sum = new Float64Array(n),
    net = new Float64Array(n),
    mark = new Uint8Array(n),
    touched = [];
  for (let k = 0, l = book[c].base; k < l.length; k += 2) size[l[k] - off] = l[k + 1];
  // v counts only time in which the book was known, so an outage stays blank instead of stretching old orders
  let i = a,
    now = from,
    v = 0,
    v0 = 0,
    alive = false,
    before = null,
    bid = null,
    ask = null,
    seen = null;
  // time passes: also keep the lowest and highest best bid and ask of the slice, so a quick spike stays visible when zoomed out
  const pass = t => {
    if (!alive || t <= now) return;
    v += t - now;
    if (bid === null || ask === null) return;
    if (!seen) seen = [bid, bid, ask, ask];
    else {
      if (bid < seen[0]) seen[0] = bid;
      if (bid > seen[1]) seen[1] = bid;
      if (ask < seen[2]) seen[2] = ask;
      if (ask > seen[3]) seen[3] = ask;
    }
  };
  const close = end => {
    pass(end);
    now = end;
    const known = v - v0,
      s = { done: (i + 1) * ms <= market.ms, v: null, lo: 0, bid, ask, seen };
    seen = null;
    if (known > 0) {
      let lo = 0,
        hi = n - 1;
      while (lo < n && !size[lo] && !mark[lo]) lo++;
      while (hi > lo && !size[hi] && !mark[hi]) hi--;
      const out = size.slice(lo, hi + 1);
      for (const p of touched) {
        const q = v - Math.max(since[p], v0),
          t = sum[p] + Math.abs(size[p]) * q,
          w = net[p] + size[p] * q;
        out[p - lo] = Math.round(t / known) * (w < 0 ? -1 : 1);
      }
      s.v = out;
      s.lo = lo + off;
    }
    for (const p of touched) {
      sum[p] = net[p] = 0;
      mark[p] = 0;
      since[p] = v;
    }
    touched.length = 0;
    cache.set(i++, s);
    v0 = v;
  };
  const run = t => {
    while (i <= b && (i + 1) * ms <= t) close((i + 1) * ms);
    if (t > now) {
      pass(t);
      now = t;
    }
  };
  const step = (next, coming = next) => {
    const dead = before === null ? now : coming - before > GAP ? before + 1000 : next;
    if (dead > now) {
      alive = true;
      run(dead);
    }
    if (next > now) {
      alive = false;
      run(next);
    }
  };
  if (c > 0) {
    const r = book[c - 1].rows,
      l = r[r.length - 1];
    if (l) {
      before = l[0];
      bid = l[2];
      ask = l[3];
    }
  }
  let coming;
  scan: for (; c < book.length; c++)
    for (const r of book[c].rows) {
      if (r[0] >= to) {
        coming = r[0];
        break scan;
      }
      const past = r[0] <= from;
      if (!past) step(r[0]);
      for (let k = 0, l = r[1]; k < l.length; k += 2) {
        const p = l[k] - off;
        if (!past) {
          const q = v - Math.max(since[p], v0);
          sum[p] += Math.abs(size[p]) * q;
          net[p] += size[p] * q;
          since[p] = v;
          if (!mark[p]) {
            mark[p] = 1;
            touched.push(p);
          }
        }
        size[p] = l[k + 1];
      }
      before = r[0];
      bid = r[2];
      ask = r[3];
    }
  step(to, coming);
  if (i <= b) close(to);
  for (; i <= b; i++) cache.set(i, { done: false, v: null });
}

/* Two sizes decide what is drawn. Below the first, orders are not drawn at all, so a level that was used up or pulled
   turns dark again. From the second on they get full strength: larger than 97% of the levels near the price over the
   last 15 minutes. Both move in steps, at most every 10 seconds, so the picture does not flicker. */
export function strength() {
  const at = share => scale.all[Math.min(scale.all.length - 1, Math.floor(scale.all.length * share))] || 1,
    step = (was, now) => (was && Math.abs(now / was - 1) <= 0.2 ? was : now);
  if (!scale.at || market.ms - scale.at >= 1e4) {
    const all = [],
      near = p => chart.last && Math.abs(p - chart.last[1]) <= 200;
    for (const [p, s] of market.depth) if (near(p)) all.push(Math.abs(s));
    for (const b of market.book.slice(-15))
      for (let k = 0; k < b.base.length; k += 2) if (near(b.base[k])) all.push(Math.abs(b.base[k + 1]));
    scale.all = all.sort((x, y) => x - y);
    scale.at = market.ms;
    scale.top = Math.max(2, step(scale.top, at(0.97)));
    for (const [cut, was] of scale.lows) scale.lows.set(cut, step(was, at(cut)));
  }
  if (!scale.lows.has(options.cut)) scale.lows.set(options.cut, at(options.cut));
  return [options.cut ? Math.min(scale.lows.get(options.cut), scale.top * 0.8) : 0, scale.top];
}

/* ---- bubbles: executed trades only, so nothing appears before a trade happens ----
   smart   neighbours that would overlap at this zoom become one bubble
   price   one bubble until the price changes
   time    one bubble per slice of time
   volume  one bubble every so many contracts, the rest carries over
   Each sits at the average time and price of its trades, weighted by size, and grows only while it is still open. */
export const autoSpan = pxSec => LENGTHS.find(n => (n / 1000) * pxSec >= 9) || LENGTHS[LENGTHS.length - 1];

export function setSlices(value) {
  return (slices = value);
}

export function setScale(value) {
  return (scale = value);
}
