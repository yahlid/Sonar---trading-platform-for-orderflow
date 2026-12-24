/* What was bought and sold at each price of a bar. */

import { chart, options } from '../state.js';

/* ---- grouped footprint rows and events for one bar ---- */
function rowsOf(b, g) {
  const rows = new Map();
  for (const [p, c] of b.cells) {
    const q = Math.floor(p / g);
    let r = rows.get(q);
    if (!r) rows.set(q, (r = [0, 0, 0]));
    r[0] += c[0];
    r[1] += c[1];
    r[2] += c[2];
  }
  return rows;
}

function analyse(b, g = chart.group) {
  const f = { rows: rowsOf(b, g), poc: null, max: 0, buys: new Set(), sells: new Set(), stacks: [], open: [] };
  if (b.mins || !f.rows.size) return f; // no price-level detail in minute history
  const keys = [...f.rows.keys()].sort((x, y) => x - y);
  for (const q of keys) {
    const r = f.rows.get(q),
      t = r[0] + r[1] + r[2];
    if (t > f.max) {
      f.max = t;
      f.poc = q;
    }
    // diagonal comparison: buyers lift this row while sellers hit the row below, and the reverse. Or both sides of the same row
    const step = options.imbWay === 'row' ? 0 : 1,
      sold = f.rows.get(q - step)?.[0] || 0,
      bought = f.rows.get(q + step)?.[1] || 0;
    if (r[1] >= options.minLots && r[1] >= options.ratio * sold && (sold || options.imbZero)) f.buys.add(q);
    if (r[0] >= options.minLots && r[0] >= options.ratio * bought && (bought || options.imbZero)) f.sells.add(q);
  }
  for (const [set, side] of [
    [f.buys, 1],
    [f.sells, -1],
  ]) {
    let run = [];
    for (const q of [...keys, Infinity]) {
      if (set.has(q) && (!run.length || q === run[run.length - 1] + 1)) {
        run.push(q);
        continue;
      }
      if (run.length >= options.stack) f.stacks.push({ side, lo: run[0] * g, hi: (run[run.length - 1] + 1) * g - 1 });
      run = set.has(q) ? [q] : [];
    }
  }
  const hi = b.cells.get(b.h),
    lo = b.cells.get(b.l);
  if (hi && hi[0] && hi[1]) f.open.push([1, b.h]);
  if (lo && lo[0] && lo[1]) f.open.push([-1, b.l]);
  return f;
}

/* The rows of one bar as shown. The size of a row follows the zoom, so numbers are readable; the zones keep the size of their own. */
export function flowOf(b, i, g) {
  if (g === chart.group) return i < chart.settled ? b.flow : analyse(b);
  const old = b.near;
  if (old && old.g === g && old.n === b.n && old.by === imbKey()) return old.f;
  const f = analyse(b, g);
  b.near = { g, n: b.n, by: imbKey(), f };
  return f;
}

const imbKey = () => `${options.minLots}/${options.ratio}/${options.imbWay}/${options.imbZero}/${options.stack}`;

/* Close out finished bars: end zones they traded through (or came back to, if that is what ends them), then add their own. */
export function settle() {
  const put = (list, z, key) => {
    let a = 0,
      e = list.length;
    while (a < e) {
      const m = (a + e) >> 1;
      key(list[m]) < key(z) ? (a = m + 1) : (e = m);
    }
    list.splice(a, 0, z);
  };
  const touch = options.stackEnd === 'touch',
    under = z => (touch && z.kind === 'stack' ? z.hi + 0.5 : z.lo),
    over = z => (touch && z.kind === 'stack' ? z.lo - 0.5 : z.hi);
  for (; chart.settled < chart.bars.length - 1; chart.settled++) {
    const i = chart.settled,
      b = chart.bars[i];
    let z;
    while ((z = chart.supports[chart.supports.length - 1]) && under(z) > b.l) chart.supports.pop().end = i;
    while ((z = chart.resists[chart.resists.length - 1]) && over(z) < b.h) chart.resists.pop().end = i;
    b.flow = analyse(b);
    for (const s of b.flow.stacks) {
      z = { kind: 'stack', i, end: null, ...s };
      chart.zones.push(z);
      s.side > 0 ? put(chart.supports, z, under) : put(chart.resists, z, x => -over(x));
    }
    for (const [side, p] of b.flow.open) {
      z = { kind: 'open', i, end: null, side, lo: p, hi: p };
      chart.zones.push(z);
      side < 0 ? put(chart.supports, z, under) : put(chart.resists, z, x => -over(x));
    }
  }
}

/* A stretch that is over never changes, so its rows are kept. */
export const keptRows = new Map();
