/* The order book through time. */

import { ws } from '../app/connection.js';
import { noScale, setScale, setSlices, slices } from '../heatmap/slices.js';
import { market } from './data.js';

/* ---- order history: one block per clock minute, holding the book as it began and every change after ---- */
export const FINE = 10;

const KEEP = 240;
export const GAP = 3000;
export const LENGTHS = [100, 200, 500, 1e3, 2e3, 5e3, 1e4, 15e3, 3e4, 6e4, 12e4, 3e5];
/* Is what the book shows true right now? Not when the app, the connection or the data has stopped. */
export const current = () =>
  market.status === 'replay' ||
  ((market.status === 'live' || market.status === 'demo') &&
    ws?.readyState === 1 &&
    performance.now() - market.at < 3000);

function change(list) {
  for (let k = 0; k < list.length; k += 2) {
    const p = list[k];
    if (list[k + 1]) market.depth.set(p, list[k + 1]);
    else market.depth.delete(p);
    if (p < market.low) market.low = p;
    if (p > market.high) market.high = p;
  }
}

export function loadBook(blocks) {
  Object.assign(market, {
    book: blocks.map(([t, base, rows]) => ({ t, base, rows })),
    depth: new Map(),
    low: Infinity,
    high: -Infinity,
    bid: null,
    ask: null,
  });
  setSlices(new Map());
  setScale(noScale());
  for (const b of market.book) {
    change(b.base);
    for (const r of b.rows) {
      change(r[1]);
      market.bid = r[2];
      market.ask = r[3];
    }
  }
}

export function addBook(row) {
  const t = Math.floor(row[0] / 6e4) * 6e4;
  let b = market.book[market.book.length - 1];
  const old = b?.rows[b.rows.length - 1]?.[0];
  if (row[0] - old > GAP)
    for (const [ms, cache] of slices) for (const i of cache.keys()) if ((i + 1) * ms > old) cache.delete(i); // nothing arrived for a while: draw that part again, blank
  if (!b || b.t !== t) {
    market.book.push((b = { t, base: [...market.depth].flat(), rows: [] }));
    if (market.book.length > KEEP) market.book.shift();
    const past = market.book[market.book.length - 1 - FINE];
    if (past) past.rows = thin(past.rows);
  }
  b.rows.push(row);
  change(row[1]);
  market.bid = row[2];
  market.ask = row[3];
}

export function thin(rows) {
  // half-second steps, stamped with their last change
  const out = [];
  let last = null;
  for (const [ms, list, bid, ask] of rows) {
    if (!last || Math.floor(last[0] / 500) !== Math.floor(ms / 500)) out.push((last = [ms, new Map(), bid, ask]));
    last[0] = ms;
    last[2] = bid;
    last[3] = ask;
    for (let k = 0; k < list.length; k += 2) last[1].set(list[k], list[k + 1]);
  }
  return out.map(([ms, m, bid, ask]) => [ms, [...m].flat(), bid, ask]);
}

export const bookNow = () => {
  const lo = market.low,
    v = new Int32Array(Math.max(0, market.high - lo + 1));
  for (const [p, s] of market.depth) v[p - lo] = s;
  return { v, lo, bid: market.bid, ask: market.ask };
};
