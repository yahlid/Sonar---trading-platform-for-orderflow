/* The prices where most was traded. */

import { seek } from '../common/math.js';
import { market } from './data.js';
import { chart, options } from '../state.js';
import { shown } from '../time/session.js';

/* Value area: start at the busiest row, add the heavier neighbouring pair until that share is inside, usually 70%. */
export function valueArea(count, lo, hi, share = 0.7) {
  let poc = lo,
    total = 0;
  const mid = (lo + hi) / 2,
    n = q => count.get(q) || 0;
  for (let q = lo; q <= hi; q++) {
    total += n(q);
    if (n(q) > n(poc) || (n(q) === n(poc) && Math.abs(q - mid) < Math.abs(poc - mid))) poc = q;
  }
  let val = poc,
    vah = poc,
    sum = n(poc);
  while (sum < total * share && (val > lo || vah < hi)) {
    const up = vah < hi ? n(vah + 1) + n(vah + 2) : -1,
      dn = val > lo ? n(val - 1) + n(val - 2) : -1;
    if (up >= dn) {
      sum += up;
      vah = Math.min(hi, vah + 2);
    } else {
      sum += dn;
      val = Math.max(lo, val - 2);
    }
  }
  return { poc, vah, val, total };
}

/* For every price row: contracts, bought minus sold, and how many of the contracts have a known side. */
export function profileRows(from, to, grp) {
  const prof = new Map(),
    put = (q, v, d, k) => {
      const r = prof.get(q);
      r ? ((r[0] += v), (r[1] += d), (r[2] += k)) : prof.set(q, [v, d, k]);
    };
  for (let i = from; i <= to; i++) {
    const b = chart.bars[i];
    if (b.mins)
      for (const r of b.mins) {
        const a = Math.floor(r[3] / grp),
          z = Math.floor(r[2] / grp),
          n = z - a + 1;
        for (let q = a; q <= z; q++) put(q, r[5] / n, (r[6] - r[7]) / n, (r[6] + r[7]) / n);
      }
    for (const [p, c] of b.cells) put(Math.floor(p / grp), c[0] + c[1] + c[2], c[1] - c[0], c[0] + c[1]);
  }
  return prof;
}

/* The same, counting only trades of at least this size. Fills of one order count together. It goes through every single trade,
   so the result is kept and only what is new is added. Minute history has no single trades and is left out. */
const largeRows = new Map();

export function largeOnly(from, to, grp, least) {
  const t = market.trades,
    live = to === chart.bars.length - 1,
    a = seek(t, chart.bars[from].t),
    b = live ? t.length : seek(t, chart.bars[to + 1].t),
    key = [a, live ? '' : b, grp, least, options.hours, options.combine && options.joinMs].join();
  let r = largeRows.get(key);
  if (!r || r.first !== t[0] || r.at > b) {
    if (largeRows.size > 11) largeRows.clear();
    largeRows.set(key, (r = { first: t[0], at: a, i0: a, sum: 0, rows: new Map() }));
  }
  const close = z => {
    if (r.sum >= least)
      for (let k = r.i0; k < z; k++) {
        const [ms, p, n, side] = t[k];
        if (!shown(ms)) continue;
        const q = Math.floor(p / grp),
          o = r.rows.get(q),
          d = n * side,
          kn = side ? n : 0;
        o ? ((o[0] += n), (o[1] += d), (o[2] += kn)) : r.rows.set(q, [n, d, kn]);
      }
    r.i0 = z;
    r.sum = 0;
  };
  for (; r.at < b; r.at++) {
    const [ms, , n, side] = t[r.at],
      w = t[r.at - 1];
    if (r.at > r.i0 && !(options.combine && side && w[3] === side && ms - w[0] <= options.joinMs)) close(r.at);
    r.sum += n;
  }
  if (!live && r.i0 < b) close(b);
  return r.rows;
}

/* Busy prices (hills) and thin prices (valleys between two hills), from the bars smoothed a little. */
export function profileNodes(prof, lo, hi) {
  const n = hi - lo + 1;
  if (n < 12 || n > 4000) return [[], []];
  const raw = Array.from({ length: n }, (_, i) => prof.get(lo + i)?.[0] || 0),
    soft = Math.max(1, Math.round(n / 60)),
    near = Math.max(3, Math.round(n / 16));
  const v = raw.map((_, i) => {
      let a = 0,
        k = 0;
      for (let j = Math.max(0, i - soft); j <= Math.min(n - 1, i + soft); j++) {
        a += raw[j];
        k++;
      }
      return a / k;
    }),
    top = Math.max(...v),
    high = [],
    low = [];
  for (let i = 1; i < n - 1; i++) {
    let max = true,
      min = true;
    for (let j = Math.max(0, i - near); j <= Math.min(n - 1, i + near); j++) {
      if (v[j] > v[i] || (v[j] === v[i] && j < i)) max = false;
      if (v[j] < v[i] || (v[j] === v[i] && j < i)) min = false;
    }
    if (max && v[i] > top * 0.25) high.push(lo + i);
    if (min && i >= near && i < n - near) low.push(lo + i);
  }
  return [
    high,
    low.filter(q => {
      const at = q - lo,
        a = Math.max(...v.slice(0, at)),
        b = Math.max(...v.slice(at + 1));
      return v[at] < Math.min(a, b) * 0.5;
    }),
  ];
}
