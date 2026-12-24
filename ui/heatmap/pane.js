/* The volume below the heatmap, or inside it at the bottom. */

import { clip, font, rect, text } from '../common/canvas.js';
import { mix } from '../common/colors.js';
import { short } from '../common/format.js';
import { seek } from '../common/math.js';
import { LENGTHS } from '../market/order-book.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

/* Volume in slots of time: start -> [bought, sold, side unknown]. */
function volumes(slot, t0, stop) {
  const out = new Map(),
    from = Math.floor(t0 / slot) * slot;
  for (let k = seek(chart.trades, from); k < chart.trades.length && chart.trades[k][0] <= stop; k++) {
    const [ms, , n, side] = chart.trades[k],
      t = Math.floor(ms / slot) * slot;
    if (!out.has(t)) out.set(t, [0, 0, 0]);
    out.get(t)[side > 0 ? 0 : side < 0 ? 1 : 2] += n;
  }
  return out;
}

/* One column in each style. y: its foot, or the middle for the one with two sides. */
const COLUMNS = {
  split(g, x, w, y, k, [b, s]) {
    rect(g, palette.volUp, 0.85, x, y - b * k, w, b * k);
    rect(g, palette.volDown, 0.85, x, y, w, s * k);
  },
  stack(g, x, w, y, k, [b, s, u]) {
    rect(g, palette.volDown, 0.9, x, y - s * k, w, s * k);
    rect(g, palette.volUp, 0.9, x, y - (s + b) * k, w, b * k);
    if (u) rect(g, palette.dim, 0.6, x, y - (s + b + u) * k, w, u * k);
  },
  solid(g, x, w, y, k, [b, s, u]) {
    const n = (b + s + u) * k;
    rect(g, b >= s ? palette.volUp : palette.volDown, options.paneIn ? 1 : 0.88, x, y - n, w, n);
  },
  net(g, x, w, y, k, [b, s, u]) {
    const n = (b + s + u) * k,
      q = b + s ? (b - s) / (b + s) : 0, // the more one side has, the stronger its color
      color = mix(palette.dotMix, q >= 0 ? palette.volUp : palette.volDown, Math.min(1, Math.abs(q) * 1.6));
    rect(g, color, 0.92, x, y - n, w, n);
  },
};

export function flowPane({ g, W, pw, ax, t0, stop, X, w: pxSec }, y0, h) {
  const look = options.pane,
    one = look === 'net' || look === 'solid', // one color for a column
    two = look === 'split', // two sides
    slot = LENGTHS.find(n => (n / 1000) * pxSec >= (one ? 14 : 6)) || 3e5,
    all = volumes(slot, t0, stop),
    size = two ? ([b, s]) => Math.max(b, s) : ([b, s, u]) => b + s + u,
    max = Math.max(1, ...[...all.values()].map(size)),
    w = Math.max(1, (slot / 1000) * pxSec - 1),
    k = (two ? h / 2 - 5 : h - 8) / max;
  if (!options.paneIn) rect(g, palette.bg, 1, 0, y0, W, h);
  clip(g, 0, y0, pw, h, () => all.forEach((v, t) => COLUMNS[look](g, X(t), w, two ? y0 + h / 2 : y0 + h, k, v)));
  font(g, 11);
  if (options.paneIn) {
    const s = `Volume ${short(max)} max`;
    rect(g, palette.bg, 0.75, 3, y0 - 12, g.measureText(s).width + 8, 16);
    return text(g, s, 7, y0 - 4, palette.dim);
  }
  text(g, one ? 'Volume' : 'Bought', ax + 6, y0 + 14, one ? palette.dim : palette.volUp);
  text(g, one ? short(max) + ' max' : 'Sold', ax + 6, y0 + 29, one ? palette.text : palette.volDown);
}
