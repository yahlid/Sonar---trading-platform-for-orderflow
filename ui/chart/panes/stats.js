/* The table under the bars. */

import { font, rect, text } from '../../common/canvas.js';
import { tint } from '../../common/colors.js';
import { short, signed } from '../../common/format.js';
import { countFrom, deltaTo } from '../../market/cvd.js';
import { chart, options } from '../../state.js';
import { palette } from '../../theme/palettes.js';
import { nowMs } from '../../time/zones.js';

const LEAST = 46; // narrower bars have no room for numbers

/* The rows of the table under the bars: name, value, and whether it takes the color of the delta. */
const statRows = () => {
  const on = b => b.known,
    one = b => b.known && !b.mins;
  return [
    ['stVol', 'Volume', b => short(b.v)],
    ['stBuy', 'Bought', b => (on(b) ? short(b.buy) : '–')],
    ['stSell', 'Sold', b => (on(b) ? short(b.sell) : '–')],
    ['stDelta', 'Delta', b => (on(b) ? signed(b.d) : '–'), true],
    ['stPct', 'Delta %', b => (on(b) && b.v ? Math.round((b.d / b.v) * 100) + '%' : '–'), true],
    ['stMax', 'Max delta', b => (one(b) ? signed(b.dMax) : '–')],
    ['stMin', 'Min delta', b => (one(b) ? signed(b.dMin) : '–')],
    [
      'stCvd',
      'CVD',
      (b, i) => {
        const e = i < chart.bars.length - 1 ? chart.bars[i + 1].t : nowMs() + 1;
        return signed(deltaTo(e) - deltaTo(countFrom(e - 1, chart.bars[0].t)));
      },
    ],
    ['stTrades', 'Trades', b => (b.mins ? '–' : short(b.n))],
  ]
    .filter(r => options[r[0]])
    .map(r => r.slice(1));
};

export function drawStats(v) {
  const { g, bars, from, to, X, w, y0, h } = v,
    rows = statRows(),
    row = h / Math.max(1, rows.length);
  if (w < LEAST) return ['Zoom in', ''];
  if (!rows.length) return ['', ''];
  font(g, Math.min(options.statNum, row - 3));
  for (let i = from; i <= to; i++)
    rows.forEach(([, f, color], k) => {
      const b = bars[i],
        y = y0 + row * k;
      if (options.stColor && color && b.known)
        rect(g, tint(b.d, 'deltaUp', 'deltaDown'), 0.22, X(i) + 1, y, w - 2, row);
      text(g, f(b, i), X(i) + w / 2, y0 + row * (k + 0.5) + 1, palette.text, 'center');
    });
  return null; // the names of the rows stand where other parts have their title
}

export function statNames({ g, pw, y0, h }) {
  const rows = statRows(),
    row = h / Math.max(1, rows.length);
  font(g, Math.min(options.statNum, 12, row - 3));
  rows.forEach(([name], k) => text(g, name, pw + 8, y0 + row * (k + 0.5) + 1, palette.dim));
}
