/* The scale at the bottom. */

import { styled } from './candles.js';
import { seg } from '../common/canvas.js';
import { nice, two } from '../common/math.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { TIME, clock, dayName } from '../time/zones.js';

export const timeLeft = ms => {
  const s = Math.ceil(ms / 1000);
  return s >= 3600
    ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
    : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

/* Where the times stand on the scale. A new day shows its date instead. */
export function timeMarks(from, to, X, w, sec) {
  const out = [],
    k = (options.axisNum / 11) * settings.theme.scale,
    step = Math.max(1, Math.ceil((76 * k) / w));
  let was = null,
    lx = -99;
  for (let i = Math.ceil(from / step) * step; i <= to; i += step) {
    const x = X(i) + w / 2;
    if (x < 24 || x - lx < 60 * k) continue;
    const t = chart.bars[i].t,
      d = dayName(t),
      day = was !== null && d !== was;
    out.push({ x, s: day ? d : clock(t, sec), day });
    was = d;
    lx = x;
  }
  return out;
}

/* ---- grid, session breaks, watermark, crosshair ---- */
export function gridLines(g, Y, lo, hi, h, w, show = options.grid) {
  if (!show) return;
  const every = nice(44 / h);
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every)
    styled(
      g,
      palette.line,
      [
        [0, Y(p)],
        [w, Y(p)],
      ],
      options.gridW,
      options.gridD,
    );
}

export const timeLine = (g, W, H) =>
  seg(g, palette.scaleLine, [
    [0, H - TIME + 0.5],
    [W, H - TIME + 0.5],
  ]);
