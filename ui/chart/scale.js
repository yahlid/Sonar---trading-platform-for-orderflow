/* The scale at the right: prices, labels, and how much of them is shown. */

import { font, rect, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { fmt } from '../common/format.js';
import { nice } from '../common/math.js';
import { market } from '../market/data.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export const AXIS = 74;
export function tag(g, p, x, y, bg) {
  rect(g, bg, 1, x, y - 9, AXIS, 18);
  font(g, 12, 600);
  text(g, fmt(p), x + 8, y, ink(bg));
}

export function priceAxis(g, Y, lo, hi, h, w, H0, last = -99, below = 15) {
  const every = nice(44 / h);
  font(g, 11);
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every)
    if (Y(p) > 8 && Y(p) < H0 - 6 && (Y(p) < last - 15 || Y(p) > last + below))
      text(g, fmt(p), w + 8, Y(p), palette.dim);
  return every;
}

/* The last price on the scale, with the name of the market in front of it. */
export function lastTag(g, x, y) {
  const col = chart.last[3] >= 0 ? palette.tagUp : palette.tagDown;
  tag(g, chart.last[1], x, y, col);
  if (!options.nameTag) return;
  font(g, 12, 600);
  const w = g.measureText(market.root).width + 12;
  rect(g, col, 1, x - w - 1, y - 9, w, 18);
  text(g, market.root, x - w / 2 - 1, y, ink(col), 'center');
}
