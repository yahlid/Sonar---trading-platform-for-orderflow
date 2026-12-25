/* The prices where most was traded. */

import { seek } from '../common/math.js';
import { barInto } from './bars.js';
import { market } from './data.js';
import { keptRows } from './footprint.js';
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

export function profileRows(from, to, grp) {
  const over = to < chart.bars.length - 1,
    key = [chart.gen, options.frame, options.hours, market.contract, chart.bars[from].t, chart.bars[to].t, grp].join();
  if (over && keptRows.has(key)) return keptRows.get(key);
  const prof = new Map();
  for (let i = from; i <= to; i++) barInto(prof, chart.bars[i], grp);
  if (over) {
    if (keptRows.size > 60) keptRows.clear();
    keptRows.set(key, prof);
  }
  return prof;
}

/* The same, counting only trades of at least this size. Fills of one order count together. It goes through every single trade,
   so the result is kept and only what is new is added. Minute history has no single trades and is left out. */
const largeRows = new Map();

export function largeOnly(from, to, grp, least, most) {
  const t = market.trades,
    live = to === chart.bars.length - 1,
    a = seek(t, chart.bars[from].t),
    b = live ? t.length : seek(t, chart.bars[to + 1].t),
    key = [a, live ? '' : b, grp, least, most, options.hours, options.combine && options.joinMs].join();
  let r = largeRows.get(key);
  if (!r || r.first !== t[0] || r.at > b) {
    if (largeRows.size > 11) largeRows.clear();
    largeRows.set(key, (r = { first: t[0], at: a, i0: a, sum: 0, rows: new Map() }));
  }
  const close = z => {
    if (r.sum >= least && (!most || r.sum <= most))
      for (let k = r.i0; k < z; k++) {
        const [ms, p, n, side] = t[k];
        if (!shown(ms)) continue;
        const q = Math.floor(p / grp),
          o = r.rows.get(q),
          d = n * side,
          kn = side ? n : 0;
        o ? ((o[0] += n), (o[1] += d), (o[2] += kn), o[3]++) : r.rows.set(q, [n, d, kn, 1]);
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
export function profileNodes(prof, lo, hi, col = 0) {
  const n = hi - lo + 1;
  if (n < 12 || n > 4000) return [[], []];
  const raw = Array.from({ length: n }, (_, i) => prof.get(lo + i)?.[col] || 0),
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
