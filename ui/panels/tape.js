/* The tape: every trade. */

import { fit, font, rect, text } from '../common/canvas.js';
import { tint } from '../common/colors.js';
import { $ } from '../common/dom.js';
import { fmt, short } from '../common/format.js';
import { bigSize } from '../market/big-trades.js';
import { market } from '../market/data.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';
import { clock } from '../time/zones.js';

export function drawTape() {
  const [g, W, H] = fit($('prints'));
  if (!W) return;
  const row = 18,
    big = bigSize();
  font(g, 12);
  for (let k = 0; k < H / row && k < chart.trades.length; k++) {
    const [ms, p, size, side] = chart.trades[chart.trades.length - 1 - k],
      y = k * row + row / 2;
    if (size >= big) rect(g, tint(side, 'tapeBuy', 'tapeSell'), 0.28, 0, y - row / 2, W, row - 1);
    text(g, clock(ms, true), 8, y, palette.dim);
    text(g, fmt(p), W - 42, y, tint(side, 'tapeBuy', 'tapeSell'), 'right');
    text(g, short(size), W - 8, y, palette.text, 'right');
  }
}

export function setUpTape() {
  new ResizeObserver(() => (market.dirty = true)).observe($('prints'));
}
