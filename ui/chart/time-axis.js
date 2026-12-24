/* The scale at the bottom. */

import { seg } from '../common/canvas.js';
import { nice } from '../common/math.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function gridLines(g, Y, lo, hi, h, w) {
  if (!options.grid) return;
  const every = nice(44 / h);
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every)
    seg(g, palette.line, [
      [0, Y(p)],
      [w, Y(p)],
    ]);
}
