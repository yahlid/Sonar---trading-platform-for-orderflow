/* Large trades, and what counts as large. */

import { market } from './data.js';
import { chart, options, settings } from '../state.js';

export const bigSize = () => settings.bigBy[market.root] || chart.autoBig || market.bigDefault || 50;

/* Automatic size: large enough that about 20 trades an hour qualify in this market. */
export const autoBig = () => bigOf(chart.trades);

export function bigOf(t) {
  if (t.length < 2000) return 0;
  const sizes = [];
  let end = -1,
    side = 0,
    sum = 0;
  for (const [ms, , n, s] of t) {
    if (options.combine && s && s === side && ms - end <= options.joinMs) sum += n;
    else {
      if (sum) sizes.push(sum);
      sum = n;
      side = s;
    }
    end = ms;
  }
  sizes.sort((a, b) => b - a);
  return Math.max(2, sizes[Math.min(sizes.length - 1, Math.round(((t[t.length - 1][0] - t[0][0]) / 36e5) * 20))]);
}

/* One large order usually arrives as many small fills. Fills on the same side right after each other count as one trade. */
export function addBig(ms, p, size, side) {
  const r = chart.run;
  if (options.combine && side && r && r.side === side && ms - r.end <= options.joinMs) {
    r.size += size;
    r.pv += p * size;
    r.end = ms;
    r.p = Math.round(r.pv / r.size);
  } else chart.run = { t: ms, end: ms, p, size, side, pv: p * size, listed: false };
  if (!chart.run.listed && chart.run.size >= bigSize()) {
    chart.run.listed = true;
    chart.bigs.push(chart.run);
  }
}
