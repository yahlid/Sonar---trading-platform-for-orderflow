/* Prices that matter today: yesterday, overnight, the first hour, VWAP. */

import { median, nice, seek } from '../common/math.js';
import { market } from './data.js';
import { tpoProfile } from './tpo.js';
import { chart, options } from '../state.js';
import { DAY, fullDay, fullStart, nyOffset } from '../time/session.js';

/* ---- key levels ----
   [group, name, price, finished]. A level that can still move, like the high of a night that is not over, is not finished. */
export function dayLevels() {
  const key = `${chart.gen}|${chart.last && Math.floor(chart.last[0] / 1000)}|${options.tpoRow}|${options.tpoVa}`;
  if (chart.levelsAt === key) return chart.levelsNow;
  const d = chart.tpo.rth,
    now = d[d.length - 1],
    out = [],
    at = chart.last?.[0];
  chart.levelsAt = key;
  chart.levelsNow = out;
  if (!at) return out;
  const live = now && fullDay(at) === fullDay(now.start) && at - now.end < 9e5,
    prior = live ? d[d.length - 2] : now,
    night = chart.tpo.full[chart.tpo.full.length - 1];
  if (prior) {
    out.push(
      ['lvPrior', 'Prior high', prior.hi, true],
      ['lvPrior', 'Prior low', prior.lo, true],
      ['lvPrior', 'Prior close', prior.close, true],
    );
    const g = options.tpoRow || nice(median(d.slice(-10).map(s => s.hi - s.lo + 1)) / 40),
      v = tpoProfile(prior, g); // the same rows as the TPO view
    out.push(
      ['lvValue', 'Prior value high', (v.vah + 1) * g - 1, true],
      ['lvValue', 'Prior value low', v.val * g, true],
      ['lvValue', 'Prior POC', v.poc * g + ((g - 1) >> 1), true],
    );
  }
  if (night && night.nightHi !== undefined) {
    const ny = at + nyOffset(at),
      over = Math.floor(((ny + 216e5) % DAY) / 6e4) >= chart.day[0] + 360;
    out.push(['lvNight', 'Overnight high', night.nightHi, over], ['lvNight', 'Overnight low', night.nightLo, over]);
  }
  if (live) {
    out.push(['lvOpen', 'Open', now.open, true]);
    const ib = now.periods.slice(0, 2).filter(Boolean);
    if (now.periods[0])
      out.push(
        ['lvOpen', 'First hour high', Math.max(...ib.map(p => p.hi)), at - now.start >= 36e5],
        ['lvOpen', 'First hour low', Math.min(...ib.map(p => p.lo)), at - now.start >= 36e5],
      );
  }
  return out;
}

/* Average price paid since 18:00 New York time, weighted by contracts, as it was at any moment. */
let vwapRun = null;

export function vwapAt(ms) {
  const t = market.trades;
  if (!t.length) return null;
  let r = vwapRun;
  if (!r || r.first !== t[0] || r.n > t.length || r.of !== market.minutes) {
    r = vwapRun = {
      first: t[0],
      of: market.minutes,
      n: 0,
      pv: 0,
      v: 0,
      until: 0,
      sum: new Float64Array((t.length * 1.3 + 4096) | 0),
    };
    const day = fullDay(t[0][0]);
    for (let k = market.minutes.length - 1; k >= 0; k--) {
      const m = market.minutes[k];
      if (m[0] + 6e4 > t[0][0]) continue;
      if (fullDay(m[0]) !== day) break;
      r.pv += ((m[2] + m[3] + m[4]) / 3) * m[5];
      r.v += m[5];
    }
    r.until = fullStart(t[0][0]) + DAY;
  }
  if (r.sum.length < t.length) {
    const wide = new Float64Array((t.length * 1.3) | 0);
    wide.set(r.sum);
    r.sum = wide;
  }
  for (; r.n < t.length; r.n++) {
    const [at, p, n] = t[r.n];
    if (at >= r.until) {
      r.pv = r.v = 0;
      r.until = fullStart(at) + DAY;
    }
    r.pv += p * n;
    r.v += n;
    r.sum[r.n] = r.v ? r.pv / r.v : p;
  }
  const k = seek(t, ms + 1);
  return k ? r.sum[k - 1] : null;
}

/* What is ticked in the settings, with VWAP as it is now. */
export function keyLevels(vwap) {
  const out = dayLevels().filter(l => options[l[0]]);
  if (vwap && options.lvVwap && chart.last) {
    const v = vwapAt(chart.last[0]);
    if (v !== null) out.push(['lvVwap', 'VWAP', v, true]);
  }
  return out;
}
