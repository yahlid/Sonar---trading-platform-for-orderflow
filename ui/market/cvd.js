/* Bought minus sold, added up, and where it disagrees with price. */

import { seek } from '../common/math.js';
import { market } from './data.js';
import { chart, options } from '../state.js';
import { DAY, fullStart, nyOffset } from '../time/session.js';

/* ---- cumulative delta: bought minus sold, added up ---- */
const runs = new Map();
let minuteRun = null;
function running(least) {
  // the total after each trade, counting only trades of at least this size
  const t = market.trades;
  let r = runs.get(least);
  if (!r || r.first !== t[0] || r.n > t.length) {
    if (runs.size > 4) runs.clear();
    runs.set(least, (r = { first: t[0], n: 0, total: 0, sum: new Float64Array((t.length * 1.3 + 4096) | 0) }));
  }
  if (r.sum.length < t.length) {
    const wide = new Float64Array((t.length * 1.3) | 0);
    wide.set(r.sum);
    r.sum = wide;
  }
  for (; r.n < t.length; r.n++) {
    const [, , n, side] = t[r.n];
    if (n >= least) r.total += n * side;
    r.sum[r.n] = r.total;
  }
  return r.sum;
}

function minutesTotal() {
  if (minuteRun?.of !== market.minutes) {
    let s = 0;
    minuteRun = { of: market.minutes, sum: Float64Array.from(market.minutes, r => (s += r[6] - r[7])) };
  }
  return minuteRun.sum;
}

/* Everything bought minus sold before a moment. Days before the individual trades start come from 1-minute history. */
export function deltaTo(ms) {
  const least = Math.max(1, options.cvdMin),
    sum = running(least),
    k = seek(market.trades, ms),
    now = k ? sum[k - 1] : 0;
  if (least > 1 || !market.minutes.length) return now;
  const from = chart.tickFrom,
    m = minutesTotal();
  if (ms <= from) {
    const n = seek(market.minutes, ms - 59999);
    return n ? m[n - 1] : 0;
  }
  const n = seek(market.minutes, from),
    a = seek(market.trades, from);
  return (n ? m[n - 1] : 0) + now - (a ? sum[a - 1] : 0);
}

/* The moment the count last started from zero. */
export function countFrom(ms, left) {
  if (options.cvdFrom === 'screen') return left;
  if (options.cvdFrom === 'full') return fullStart(ms);
  const ny = ms + nyOffset(ms),
    open = Math.floor(ny / DAY) * DAY + chart.day[0] * 6e4;
  return (open > ny ? open - DAY : open) - nyOffset(ms);
}

/* ---- price and CVD disagree ----
   A swing high is the highest price for some minutes before and after it. When the next swing high is higher but CVD there
   is lower, fewer buyers pushed the price up. The reverse for swing lows. It is only known once those minutes have passed. */
const SPLIT = 15000;

const splitRuns = new Map();
export function disagreements() {
  const t = market.trades;
  if (!t.length) return [];
  const least = Math.max(1, options.cvdMin),
    now = Math.floor(t[t.length - 1][0] / SPLIT),
    id = `${least}|${options.splitMin}`,
    old = splitRuns.get(id);
  if (old?.now === now && old.first === t[0]) return old.out;
  const out = splitsOf(t, running(least), seek(t, t[t.length - 1][0] - 12 * 36e5), now);
  if (splitRuns.size > 6) splitRuns.clear();
  splitRuns.set(id, { now, first: t[0], out });
  return out;
}

export function splitsOf(t, sum, from, now) {
  const N = Math.max(1, Math.round((options.splitMin * 6e4) / SPLIT)),
    slots = [];
  let c = null;
  for (let k = from; k < t.length; k++) {
    const s = Math.floor(t[k][0] / SPLIT),
      p = t[k][1];
    if (s === now) break;
    if (!c || c.s !== s) slots.push((c = { s, hi: k, lo: k }));
    if (p > t[c.hi][1]) c.hi = k;
    if (p < t[c.lo][1]) c.lo = k;
  }
  const out = [];
  for (const [side, at] of [
    [1, 'hi'],
    [-1, 'lo'],
  ]) {
    let last = null;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i].s,
        p = t[slots[i][at]][1] * side;
      let ok = s + N < now && s - N >= slots[0].s;
      for (let j = i - 1; ok && j >= 0 && slots[j].s >= s - N; j--) ok = t[slots[j][at]][1] * side < p;
      for (let j = i + 1; ok && j < slots.length && slots[j].s <= s + N; j++) ok = t[slots[j][at]][1] * side <= p;
      if (!ok) continue;
      const q = { k: slots[i][at], t: t[slots[i][at]][0], p: p * side, c: sum[slots[i][at]] * side };
      if (
        last &&
        q.t - last.t < 36e5 &&
        countFrom(q.t, 0) === countFrom(last.t, 0) &&
        p > last.p * side &&
        q.c < last.c
      )
        out.push({ side, a: last, b: q, known: (s + N + 1) * SPLIT });
      last = q;
    }
  }
  return out.sort((x, y) => x.b.t - y.b.t);
}

/* And on the price itself, with the reason in words. */
export const covers = (taken, b) =>
  taken.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
