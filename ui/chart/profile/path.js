/* How a profile was built: where its POC and value area stood after each bar. */

import { growing } from '../scale.js';
import { barInto } from '../../market/bars.js';
import { market } from '../../market/data.js';
import { valueArea } from '../../market/value-area.js';
import { chart, options } from '../../state.js';

/* Gives [bar, value area] pairs. col: which number of a row counts, 0 volume or 3 trades. What was added up before is kept, so only new bars cost time. */
export function profilePath(from, to, grp, share, col) {
  const last = chart.bars.length - 1,
    key = [chart.gen, options.frame, options.hours, market.contract, chart.bars[from].t, grp, share, col].join(),
    step = Math.max(1, Math.ceil((to - from) / 300));
  let r = growing.get(key);
  if (!r || r.step < step) {
    if (growing.size > 40) growing.clear();
    growing.set(key, (r = { at: from, step, rows: new Map(), list: [] }));
  }
  const now = rows => {
    let lo = Infinity,
      hi = -Infinity;
    const n = new Map();
    for (const [q, v] of rows) {
      n.set(q, v[col]);
      if (q < lo) lo = q;
      if (q > hi) hi = q;
    }
    return valueArea(n, lo, hi, share);
  };
  for (; r.at <= to && r.at < last; r.at++) {
    barInto(r.rows, chart.bars[r.at], grp);
    if ((r.at - from) % r.step === 0 && r.rows.size) r.list.push([r.at, now(r.rows)]);
  }
  const out = r.list.filter(p => p[0] <= to);
  if (to === last && r.at === last) {
    const rows = new Map([...r.rows].map(([q, v]) => [q, [...v]]));
    barInto(rows, chart.bars[last], grp);
    if (rows.size) out.push([last, now(rows)]);
  }
  return out;
}
