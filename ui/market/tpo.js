/* Time at each price, in half hours. */

import { median, nice } from '../common/math.js';
import { valueArea } from './value-area.js';
import { chart, options } from '../state.js';
import { DAY, nyOffset } from '../time/session.js';

/* ---- TPO: one letter per 30 minutes, per session ---- */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function tpoAdd(ms, lo, hi, close, vol, open = close) {
  const ny = ms + nyOffset(ms),
    min = Math.floor((ny % DAY) / 6e4),
    shifted = ny + 216e5;
  const put = (list, day, idx, start) => {
    let s = list[list.length - 1];
    if (!s || day > s.day) list.push((s = { day, start, open, hi, lo, periods: [], v: 0, end: ms }));
    else if (day < s.day) return;
    s.hi = Math.max(s.hi, hi);
    s.lo = Math.min(s.lo, lo);
    s.close = close;
    s.v += vol;
    s.end = ms;
    const p = s.periods[idx];
    if (p) {
      p.lo = Math.min(p.lo, lo);
      p.hi = Math.max(p.hi, hi);
    } else s.periods[idx] = { lo, hi, t: ms };
  };
  const m2 = Math.floor((shifted % DAY) / 6e4),
    d2 = Math.floor(shifted / DAY);
  put(chart.tpo.full, d2, Math.floor(m2 / 30), ms - m2 * 6e4);
  if (m2 < chart.day[0] + 360) {
    const s = chart.tpo.full[chart.tpo.full.length - 1];
    if (s.day === d2) {
      s.nightHi = Math.max(s.nightHi ?? hi, hi);
      s.nightLo = Math.min(s.nightLo ?? lo, lo);
    }
  } // before the day session opens
  if (min >= chart.day[0] && min < chart.day[1])
    put(chart.tpo.rth, Math.floor(ny / DAY), Math.floor((min - chart.day[0]) / 30), ms - (min - chart.day[0]) * 6e4);
}

export function tpoProfile(s, g) {
  const rows = new Map(),
    lo = Math.floor(s.lo / g),
    hi = Math.floor(s.hi / g);
  s.periods.forEach((p, k) => {
    for (let q = Math.floor(p.lo / g); q <= Math.floor(p.hi / g); q++) {
      const r = rows.get(q);
      r ? r.push(k) : rows.set(q, [k]);
    }
  });
  const count = new Map([...rows].map(([q, r]) => [q, r.length])),
    out = { rows, lo, hi, singles: [], tails: [], ...valueArea(count, lo, hi, options.tpoVa / 100) };
  for (let q = lo; q <= hi; q++) {
    if (count.get(q) !== 1) continue;
    let e = q;
    while (e < hi && count.get(e + 1) === 1) e++;
    // single prints sit inside the profile; the same thing at an extreme is a tail
    if (q > lo && e < hi) out.singles.push([q, e]);
    else if (e > q) out.tails.push([q, e]);
    q = e;
  }
  return out;
}

export const tpoGroup = () =>
  options.tpoRow || nice(median(chart.tpo[options.tpoDay].slice(-10).map(s => s.hi - s.lo + 1)) / 40);

/* Single prints of finished sessions, and what later trading has left untouched. */
export function openSingles(g) {
  const list = chart.tpo[options.tpoDay],
    out = [],
    later = chart.tpo.full.flatMap(s => s.periods.filter(Boolean));
  list.slice(0, -1).forEach((s, n) => {
    const after = later.filter(p => p.t > s.end);
    for (const [a, b] of tpoProfile(s, g).singles) {
      let lo = a * g,
        hi = (b + 1) * g - 1,
        end = null;
      for (const p of after) {
        if (p.hi < lo || p.lo > hi) continue;
        if (p.lo <= lo && p.hi >= hi) {
          end = p.t;
          break;
        }
        if (p.lo <= lo) lo = p.hi + 1;
        else if (p.hi >= hi) hi = p.lo - 1;
        else {
          end = p.t;
          break;
        }
      }
      out.push({ n, from: s.end, end, lo, hi, was: [a, b] });
    }
  });
  return out;
}
