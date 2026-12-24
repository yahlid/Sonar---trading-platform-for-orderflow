/* Signal check: what price did after each mark. */

import { habitOf, watch, watcher } from '../market/absorption.js';
import { bigOf } from '../market/big-trades.js';
import { splitsOf } from '../market/cvd.js';
import { ranks, setRanks, sizeOf, standsOut } from '../market/order-events.js';
import { options, settings } from '../state.js';
import { fullDay } from '../time/session.js';

export const SIGNALS = {
  abs: ['Absorption', 'up after buyers absorbed, down after sellers'],
  ice: ['Possible iceberg', 'up after a buying one, down after a selling one'],
  fill: ['Large order filled', 'up after a bid, down after an ask'],
  pull: ['Large order pulled', 'down after a bid, up after an ask'],
  split: ['Price and CVD disagree', 'up at a low, down at a high'],
  big: ['Big trade', 'the way it traded'],
};

const STUDY_START = { target: 20, stop: 10, minutes: 30, cost: 2 }; // 2.6: about 1 in 100 by luck
const HOLE = 3e5;
const SURE_AT = 2.6;
export const cleanStudy = s =>
  Object.fromEntries(
    Object.entries(STUDY_START).map(([k, v]) => [
      k,
      Number.isFinite(s?.[k]) && s[k] >= (k === 'cost' ? 0 : 1) && s[k] <= 1e4 ? s[k] : v,
    ]),
  );

/* Every mark as [moment it was known, direction to expect]. from: nothing before this counts. ref: earlier trades, for automatic sizes. */
function marksIn(t, events, ref, root, from) {
  const out = Object.fromEntries(Object.keys(SIGNALS).map(k => [k, []])),
    put = (k, at, side) => {
      if (at >= from) out[k].push([at, side]);
    },
    enough = ref.length >= 2000;
  if (options.absSize || enough) {
    const h = enough ? habitOf(ref) : { size: 20, back: 3 },
      w = watch({
        ...watcher({
          time: options.absTime,
          size: options.absSize || h.size,
          past: options.absPast,
          back: h.back,
          hold: options.absHold,
        }),
        list: t,
      });
    for (const e of w.marks) put('abs', e.seen, e.side);
  }
  const keep = ranks,
    seen = new Set(),
    least = options.least[root]?.orders ?? options.heatMin;
  setRanks(new Map());
  try {
    for (const e of events) {
      if (!['ice', 'fill', 'pull'].includes(e.k)) continue;
      const loud = standsOut(e);
      if (
        (options.markSize ? sizeOf(e) < options.markSize : !loud) ||
        Math.max(e.n, sizeOf(e)) < least ||
        (e.k === 'pull' && options.markNear && e.b > options.markNear)
      )
        continue;
      if (e.k === 'ice') {
        const id = `${e.i}|${e.t}|${e.p}`;
        if (seen.has(id)) continue;
        seen.add(id);
      } // only the first time it was noticed
      put(e.k, e.s, e.k === 'pull' ? e.d : -e.d);
    }
  } finally {
    setRanks(keep);
  }
  const min = Math.max(1, options.cvdMin),
    sum = new Float64Array(t.length);
  let total = 0;
  t.forEach(([, , n, side], i) => {
    if (n >= min) total += n * side;
    sum[i] = total;
  });
  for (const d of splitsOf(t, sum, 0, Infinity)) put('split', d.known, -d.side);
  const size = settings.bigBy[root] || (enough && bigOf(ref));
  if (size) {
    let run = null;
    for (const [ms, , n, side] of t) {
      if (options.combine && side && run && run.side === side && ms - run.end <= options.joinMs) {
        run.n += n;
        run.end = ms;
      } else run = { n, side, end: ms, told: false };
      if (!run.told && run.n >= size) {
        run.told = true;
        if (side) put('big', ms, side);
      }
    }
  }
  for (const k in out) out[k].sort((a, b) => a[0] - b[0]);
  return out;
}

/* One entry at the first trade after that moment. Returns [ticks won or lost, 1 target / -1 stop / 0 time was up, when it ended],
   or null when the data ends or has a hole before that. */
function outcome(at, price, k, side, set) {
  const n = at.length;
  if (k >= n) return null;
  const p0 = price[k],
    end = at[k] + set.minutes * 6e4;
  let was = at[k];
  for (let i = k + 1; i < n; i++) {
    const ms = at[i];
    if (ms - was > HOLE) return null;
    if (ms > end) return [(price[i - 1] - p0) * side, 0, end];
    was = ms;
    const move = (price[i] - p0) * side;
    if (move >= set.target) return [set.target, 1, ms];
    if (move <= -set.stop) return [move, -1, ms]; // a stop fills where the market is, a target at its price
  }
  return null;
}

/* Adds one stretch of data to the results. */
export function studyPart(res, t, events, ref, root, from, set) {
  const at = Float64Array.from(t, x => x[0]),
    price = Int32Array.from(t, x => x[1]),
    after = ms => {
      let a = 0,
        b = at.length;
      while (a < b) {
        const m = (a + b) >> 1;
        at[m] <= ms ? (a = m + 1) : (b = m);
      }
      return a;
    },
    base = new Map();
  const start = Math.ceil(Math.max(from, at[0]) / 3e4) * 3e4;
  for (let ms = start; ms < at[at.length - 1]; ms += 3e4)
    for (const side of [1, -1]) {
      const k = after(ms);
      if (k >= at.length || at[k] - ms > HOLE) continue;
      const r = outcome(at, price, k, side, set);
      if (!r) continue;
      const key = Math.floor(ms / 36e5) * side;
      let b = base.get(key);
      if (!b) base.set(key, (b = [0, 0, 0]));
      b[0]++;
      b[1] += r[1] > 0;
      b[2] += r[0];
      res.any[0]++;
      res.any[1] += r[1] > 0;
      res.any[2] += r[0];
    }
  const found = marksIn(t, events, ref, root, from);
  for (const k in found) {
    const q = res.by[k];
    let busy = 0;
    q.seen += found[k].length;
    for (const [ms, side] of found[k]) {
      if (ms <= busy) continue;
      const i = after(ms);
      if (i >= at.length || at[i] - ms > HOLE) continue;
      const r = outcome(at, price, i, side, set),
        b = base.get(Math.floor(ms / 36e5) * side);
      if (!r || !b || b[0] < 20) continue;
      busy = r[2];
      q.rows.push([side, r[1] > 0 ? 1 : 0, r[0], b[1] / b[0], b[2] / b[0]]); // one at a time, as you would trade it
    }
    if (found[k].length) q.days.add(fullDay(t[0][0]));
  }
  res.days.add(fullDay(t[0][0]));
}

export const newStudy = () => ({
  days: new Set(),
  any: [0, 0, 0],
  by: Object.fromEntries(Object.keys(SIGNALS).map(k => [k, { seen: 0, rows: [], days: new Set() }])),
});

/* What one line says. It needs 100 entries on 5 days, and a difference that luck gives about once in 100 times. */
export function judge(q, set) {
  const n = q.rows.length,
    mean = f => q.rows.reduce((a, r) => a + f(r), 0) / n;
  if (!n) return { n, says: 'None yet', tone: '' };
  const win = mean(r => r[1]),
    usual = mean(r => r[3]),
    avg = mean(r => r[2]) - set.cost,
    d = mean(r => r[2] - r[4]),
    spread = Math.sqrt(q.rows.reduce((a, r) => a + (r[2] - r[4] - d) ** 2, 0) / Math.max(1, n - 1)),
    z = spread ? d / (spread / Math.sqrt(n)) : 0,
    side = s => {
      const l = q.rows.filter(r => r[0] === s);
      return l.length ? `${Math.round((l.reduce((a, r) => a + r[1], 0) / l.length) * 100)}% of ${l.length}` : 'none';
    };
  const [says, tone] =
    n < 100 || q.days.size < 5
      ? [`Too few to say (${n < 100 ? `${n} of 100 entries` : `${q.days.size} of 5 days`})`, '']
      : z >= SURE_AT
        ? avg > 0
          ? ['Better than any other moment', 'up']
          : ['Better than other moments, but not enough to pay the costs', '']
        : z <= -SURE_AT
          ? ['Worse than any other moment', 'down']
          : ['No different from any other moment', ''];
  return { n, win, usual, avg, z, says, tone, more: `Up: ${side(1)}. Down: ${side(-1)}.` };
}
