/* Bought minus sold of every bar. */

import { font, rect, seg, text } from '../../common/canvas.js';
import { tint } from '../../common/colors.js';
import { short, signed } from '../../common/format.js';
import { options } from '../../state.js';
import { palette } from '../../theme/palettes.js';

export function drawDelta({ g, bars, from, to, X, w, pw, y0, h }) {
  const share = options.deltaOf === 'share',
    range = options.deltaLook === 'range', // also how far the delta went inside the bar
    of = (b, v) => (share ? (b.v ? (v / b.v) * 100 : 0) : v);
  let max = 1;
  for (let i = from; i <= to; i++) {
    const b = bars[i];
    if (!b.known) continue;
    max = Math.max(max, Math.abs(of(b, b.d)));
    if (range) max = Math.max(max, of(b, b.dMax), -of(b, b.dMin));
  }
  const mid = y0 + h / 2,
    numbers = w >= 40 && options.deltaNums,
    wide = Math.max(1, (w * options.barWide) / 100),
    k = (h / 2 - (numbers ? 15 : 4)) / max;
  seg(g, palette.line, [
    [0, mid],
    [pw, mid],
  ]);
  font(g, 11);
  for (let i = from; i <= to; i++) {
    const b = bars[i];
    if (!b.known) continue;
    const v = of(b, b.d),
      n = Math.abs(v) * k,
      cx = X(i) + w / 2,
      color = tint(b.d || 1, 'deltaUp', 'deltaDown');
    if (range) rect(g, color, 0.75, cx - 0.5, mid - of(b, b.dMax) * k, 1, of(b, b.dMax - b.dMin) * k);
    rect(g, color, 0.75, X(i) + (w - wide) / 2, b.d >= 0 ? mid - n : mid, wide, n);
    if (!numbers) continue;
    const far = range ? Math.abs(of(b, b.d >= 0 ? b.dMax : b.dMin)) * k : n;
    text(
      g,
      share ? Math.round(v) + '%' : signed(b.d),
      cx,
      b.d >= 0 ? mid - far - 7 : mid + far + 8,
      palette.text,
      'center',
    );
  }
  return [share ? 'Delta %' : 'Delta', '±' + (share ? Math.round(max) + '%' : short(max))];
}
