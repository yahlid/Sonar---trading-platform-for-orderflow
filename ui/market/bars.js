/* Builds bars of any length from trades and minutes. */

import { median, nice } from '../common/math.js';
import { addBig, autoBig } from './big-trades.js';
import { tpoAdd } from './tpo.js';
import { chart, options } from '../state.js';
import { DAY, fullDay, nyOffset, shown, startOf } from '../time/session.js';

/* ---- bar types: 1s, 5m, 2h, 500t (trades), 2000v (volume), 20r (range in ticks) ---- */
export function parseFrame(text) {
  const m = /^(\d{1,6})(s|m|h|t|v|r)$/.exec(String(text).trim().toLowerCase());
  if (!m || !+m[1]) return null;
  const unit = { s: 1e3, m: 6e4, h: 36e5 }[m[2]];
  if (!unit) return { kind: m[2], n: +m[1], id: m[0] };
  return m[1] * unit <= DAY / 2 ? { kind: 'time', n: m[1] * unit, id: m[0] } : null;
}

/* ---- bars ---- */
const newBar = (t, p, ms) => ({
  t,
  end: t,
  o: p,
  h: p,
  l: p,
  c: p,
  v: 0,
  d: 0,
  buy: 0,
  sell: 0,
  n: 0,
  pv: 0,
  pvv: 0,
  dMax: 0,
  dMin: 0,
  day: fullDay(ms),
  cells: new Map(),
  mins: null,
  known: true,
  flow: null,
});

/* off: empty bars right of the last one. Below zero the last bar is out of view, and then new bars do not move the picture. */
function pushBar(b) {
  chart.bars.push(b);
  if (!chart.loading && chart.off < 0) chart.off--;
  return b;
}

/* The day, day session or week a moment belongs to. VWAP starts again with every new one. */
export const vwapDay = ms =>
  options.vwapFrom === 'week'
    ? Math.floor((fullDay(ms) + 3) / 7)
    : options.vwapFrom === 'day'
      ? Math.floor((ms + nyOffset(ms) - chart.day[0] * 6e4) / DAY)
      : fullDay(ms);

function addMinute(r) {
  const [ms, o, h, l, c, v, buy, sell] = r,
    t = startOf(ms);
  let b = chart.bars[chart.bars.length - 1];
  if (!b || t > b.t) b = pushBar(newBar(t, o, ms));
  b.h = Math.max(b.h, h);
  b.l = Math.min(b.l, l);
  b.c = c;
  b.v += v;
  b.end = ms + 59999;
  const typical = (h + l + c) / 3;
  b.pv += typical * v;
  b.pvv += typical * typical * v;
  if (v && !(buy + sell)) b.known = false;
  b.buy += buy;
  b.sell += sell;
  b.d += buy - sell;
  b.dMax = Math.max(b.dMax, b.d);
  b.dMin = Math.min(b.dMin, b.d);
  (b.mins ||= []).push(r);
}

function addBarTrade(ms, p, size, side) {
  const f = chart.frame;
  let b = chart.bars[chart.bars.length - 1];
  const fresh =
    !b ||
    (f.kind === 'time'
      ? startOf(ms) > b.t
      : f.kind === 't'
        ? b.n >= f.n
        : f.kind === 'v'
          ? b.v >= f.n
          : Math.max(b.h, p) - Math.min(b.l, p) > f.n);
  if (fresh) b = pushBar(newBar(f.kind === 'time' ? startOf(ms) : ms, p, ms));
  b.h = Math.max(b.h, p);
  b.l = Math.min(b.l, p);
  b.c = p;
  b.end = ms;
  b.n++;
  b.v += size;
  b.d += side * size;
  if (side > 0) b.buy += size;
  else if (side < 0) b.sell += size;
  b.pv += p * size;
  b.pvv += p * p * size;
  b.dMax = Math.max(b.dMax, b.d);
  b.dMin = Math.min(b.dMin, b.d);
  let c = b.cells.get(p);
  if (!c) b.cells.set(p, (c = [0, 0, 0])); // sold, bought, side unknown
  c[side < 0 ? 0 : side > 0 ? 1 : 2] += size;
}

export function add(t) {
  const [ms, p, size, side] = t;
  chart.last = t;
  addBig(ms, p, size, side);
  if (ms >= chart.barFrom && shown(ms)) addBarTrade(ms, p, size, side);
  if (ms >= chart.tickFrom) tpoAdd(ms, p, p, p, size);
}

export function rebuild() {
  chart.loading = true;
  chart.gen++;
  Object.assign(chart, {
    bars: [],
    bigs: [],
    run: null,
    last: null,
    zones: [],
    settled: 0,
    supports: [],
    resists: [],
    tpo: { rth: [], full: [] },
    seed: new Map(),
  });
  // Minute bars cover the days before the individual trades start; never count a minute twice.
  chart.tickFrom = chart.minutes.length
    ? chart.trades.length
      ? Math.ceil(chart.trades[0][0] / 6e4) * 6e4
      : chart.minutes[chart.minutes.length - 1][0] + 6e4
    : 0;
  const useMin = chart.frame.kind === 'time' && chart.frame.n % 6e4 === 0;
  chart.barFrom = useMin ? chart.tickFrom : 0;
  for (const r of chart.minutes) {
    if (r[0] >= chart.tickFrom) break;
    tpoAdd(r[0], r[3], r[2], r[4], r[5], r[1]);
    if (useMin) {
      if (shown(r[0])) addMinute(r);
    } else if (!chart.trades.length || r[0] + 6e4 <= chart.trades[0][0]) {
      // lets VWAP start at the session open on fast charts
      const k = vwapDay(r[0]),
        s = chart.seed.get(k) || [0, 0, 0],
        y = (r[2] + r[3] + r[4]) / 3;
      s[0] += y * r[5];
      s[1] += r[5];
      s[2] += y * y * r[5];
      chart.seed.set(k, s);
    }
  }
  chart.autoBig = autoBig();
  chart.trades.forEach(add);
  chart.pace =
    chart.trades.length > 1
      ? chart.trades.reduce((a, t) => a + t[2], 0) /
        Math.max(1, chart.trades[chart.trades.length - 1][0] - chart.trades[0][0])
      : 0; // contracts per millisecond
  if (!chart.last && chart.minutes.length) {
    const r = chart.minutes[chart.minutes.length - 1];
    chart.last = [r[0], r[4], 0, 0];
  }
  chart.group = options.rows || nice(median(chart.bars.slice(-400).map(b => b.h - b.l + 1)) / 12);
  chart.loading = false;
  chart.dirty = true;
  chart.inds.forEach(x => (x.out = null));
  chart.indsDue = true;
}

/* ---- moments and bar positions, so drawings stay put on every timeframe ---- */
export function barAt(ms) {
  const b = chart.bars,
    n = b.length - 1,
    timed = chart.frame.kind === 'time';
  let a = 0,
    e = n + 1;
  while (a < e) {
    const m = (a + e) >> 1;
    b[m].t <= ms ? (a = m + 1) : (e = m);
  }
  const i = a - 1;
  if (i < 0) return timed ? (ms - b[0].t) / chart.frame.n : 0;
  const len = timed ? chart.frame.n : (i < n ? b[i + 1].t : Math.max(b[i].end, b[i].t + 1)) - b[i].t,
    f = (ms - b[i].t) / (len || 1);
  return i + (i === n && timed ? f : Math.min(1, f));
}

export function momentAt(x) {
  const b = chart.bars,
    n = b.length - 1,
    timed = chart.frame.kind === 'time',
    i = Math.max(0, Math.min(n, Math.floor(x)));
  return b[i].t + (x - i) * (timed ? chart.frame.n : Math.max(1, (i < n ? b[i + 1].t : b[i].end) - b[i].t));
}

/* For every price row: contracts, bought minus sold, and how many of the contracts have a known side. */
export function barInto(prof, b, grp) {
  const put = (q, v, d, k) => {
    const r = prof.get(q);
    r ? ((r[0] += v), (r[1] += d), (r[2] += k)) : prof.set(q, [v, d, k]);
  };
  if (b.mins)
    for (const r of b.mins) {
      const a = Math.floor(r[3] / grp),
        z = Math.floor(r[2] / grp),
        n = z - a + 1;
      for (let q = a; q <= z; q++) put(q, r[5] / n, (r[6] - r[7]) / n, (r[6] + r[7]) / n);
    }
  for (const [p, c] of b.cells) put(Math.floor(p / grp), c[0] + c[1] + c[2], c[1] - c[0], c[0] + c[1]);
}

/* When the price was back at p after bar i: the number of that bar, or null while it has not been. */
export function backAfter(i, p) {
  for (let m = i + 1; m < chart.bars.length; m++)
    if (chart.bars[m].l <= p + 0.5 && chart.bars[m].h >= p - 0.5) return m;
  return null;
}
