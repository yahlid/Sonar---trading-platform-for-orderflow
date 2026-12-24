/* Volume of every bar. */

import { font, rect, seg, text } from '../../common/canvas.js';
import { short } from '../../common/format.js';
import { options } from '../../state.js';
import { palette } from '../../theme/palettes.js';

export function drawVolume(v) {
  const { g, bars, from, to, X, w, y0, h } = v,
    bottom = y0 + h,
    numbers = options.volNums && w >= 34,
    wide = Math.max(1, (w * options.barWide) / 100);
  let max = 1;
  for (let i = from; i <= to; i++) max = Math.max(max, bars[i].v);
  const k = (h - (numbers ? 18 : 8)) / max;
  for (let i = from; i <= to; i++) {
    const b = bars[i];
    drawBar(g, b, X(i) + (w - wide) / 2, bottom, wide, k);
    if (!numbers) continue;
    font(g, 11);
    text(g, short(b.v), X(i) + w / 2, bottom - b.v * k - 7, palette.text, 'center');
  }
  if (options.volAvg > 1) drawAverage(v, bottom, k);
  return ['Volume', short(max)];
}

function drawBar(g, b, x, bottom, wide, k) {
  const n = b.v * k;
  if (options.volBy === 'split' && b.known) {
    const sold = b.sell * k,
      bought = b.buy * k,
      rest = n - sold - bought; // volume nobody told the side of
    rect(g, palette.volDown, 0.75, x, bottom - sold, wide, sold);
    rect(g, palette.volUp, 0.75, x, bottom - sold - bought, wide, bought);
    if (rest > 0.5) rect(g, palette.dim, 0.5, x, bottom - n, wide, rest);
    return;
  }
  const up = options.volBy === 'delta' && b.known ? b.d >= 0 : b.c >= b.o;
  rect(g, up ? palette.volUp : palette.volDown, 0.6, x, bottom - n, wide, n);
}

function drawAverage({ g, bars, from, to, X, w }, bottom, k) {
  const n = Math.round(options.volAvg),
    first = Math.max(0, from - n + 1),
    pts = [];
  let sum = 0;
  for (let i = first; i <= to; i++) {
    sum += bars[i].v;
    if (i - n >= first) sum -= bars[i - n].v;
    if (i >= from) pts.push([X(i) + w / 2, bottom - (sum / Math.min(n, i + 1)) * k]);
  }
  seg(g, palette.vwap, pts, 1.5);
}
