/* The part below the heatmap. */

import { clip, font, rect, text } from '../common/canvas.js';
import { mix } from '../common/colors.js';
import { short } from '../common/format.js';
import { seek } from '../common/math.js';
import { LENGTHS } from '../market/order-book.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function flowPane(g, y0, h, pw, ax, W, t0, t1, X, pxSec) {
  const slot =
      LENGTHS.find(n => (n / 1000) * pxSec >= (options.pane === 'net' || options.pane === 'solid' ? 14 : 6)) || 3e5,
    vols = new Map();
  let max = 1;
  if (!options.paneIn) rect(g, palette.bg, 1, 0, y0, W, h);
  const from = Math.floor(t0 / slot) * slot;
  for (let k = seek(chart.trades, from); k < chart.trades.length && chart.trades[k][0] <= t1; k++) {
    const [ms, , n, side] = chart.trades[k],
      t = Math.floor(ms / slot) * slot;
    let v = vols.get(t);
    if (!v) vols.set(t, (v = [0, 0, 0]));
    v[side > 0 ? 0 : side < 0 ? 1 : 2] += n;
  }
  const w = Math.max(1, (slot / 1000) * pxSec - 1);
  font(g, 11);
  vols.forEach(v => (max = Math.max(max, options.pane === 'split' ? Math.max(v[0], v[1]) : v[0] + v[1] + v[2])));
  clip(g, 0, y0, pw, h, () =>
    vols.forEach(([b, s, u], t) => {
      const x = X(t),
        k = (options.pane === 'split' ? h / 2 - 5 : h - 8) / max,
        base = y0 + h;
      if (options.pane === 'split') {
        rect(g, palette.volUp, 0.85, x, y0 + h / 2 - b * k, w, b * k);
        rect(g, palette.volDown, 0.85, x, y0 + h / 2, w, s * k);
      } else if (options.pane === 'stack') {
        rect(g, palette.volDown, 0.9, x, base - s * k, w, s * k);
        rect(g, palette.volUp, 0.9, x, base - (s + b) * k, w, b * k);
        if (u) rect(g, palette.dim, 0.6, x, base - (s + b + u) * k, w, u * k);
      } else if (options.pane === 'solid') {
        const n = (b + s + u) * k;
        rect(g, b >= s ? palette.volUp : palette.volDown, options.paneIn ? 1 : 0.88, x, base - n, w, n);
      } else {
        const q = b + s ? (b - s) / (b + s) : 0,
          n = (b + s + u) * k;
        rect(
          g,
          q >= 0
            ? mix(palette.dotMix, palette.volUp, Math.min(1, q * 1.6))
            : mix(palette.dotMix, palette.volDown, Math.min(1, -q * 1.6)),
          0.92,
          x,
          base - n,
          w,
          n,
        );
      }
    }),
  );
  if (options.paneIn) {
    const s = `Volume ${short(max)} max`;
    rect(g, palette.bg, 0.75, 3, y0 - 12, g.measureText(s).width + 8, 16);
    return text(g, s, 7, y0 - 4, palette.dim);
  }
  const one = options.pane === 'net' || options.pane === 'solid';
  text(g, one ? 'Volume' : 'Bought', ax + 6, y0 + 14, one ? palette.dim : palette.volUp);
  text(g, one ? short(max) + ' max' : 'Sold', ax + 6, y0 + 29, one ? palette.text : palette.volDown);
}
