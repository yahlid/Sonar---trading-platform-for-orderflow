/* The lines and labels at the mouse. */

import { styled } from './candles.js';
import { AXIS, plusX } from './scale.js';
import { shownAs } from './status-line.js';
import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp } from '../common/math.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { TIME, clock, fullDate } from '../time/zones.js';

export const crossLines = (g, x, y, w, h) => {
  if (x !== null)
    styled(
      g,
      palette.cross,
      [
        [Math.round(x) + 0.5, 0],
        [Math.round(x) + 0.5, h],
      ],
      options.crossW,
      options.crossD,
    );
  if (y !== null)
    styled(
      g,
      palette.cross,
      [
        [0, Math.round(y) + 0.5],
        [w, Math.round(y) + 0.5],
      ],
      options.crossW,
      options.crossD,
    );
};

/* The vertical line of the crosshair can be locked to a moment, from the right-click menu. */
export let heldAt = null;

export const heldX = x => (heldAt === null || !chart.geo.X ? x : chart.geo.X(heldAt));

export function crossLabels(g, x, y, W, H, ax, p, ms, extra) {
  if (y !== null) {
    rect(g, palette.crossTag, 1, ax, y - 9, AXIS, 18);
    font(g, 12, 600);
    text(g, shownAs(p), ax + 8, y + 0.5, ink(palette.crossTag));
    if (options.plus) {
      const l = plusX(ax),
        m = l + 9;
      g.fillStyle = palette.crossTag;
      g.beginPath();
      g.roundRect(l, y - 9, 18, 18, 3);
      g.fill();
      seg(
        g,
        ink(palette.crossTag),
        [
          [m - 4, y],
          [m + 4, y],
        ],
        1.6,
      );
      seg(
        g,
        ink(palette.crossTag),
        [
          [m, y - 4],
          [m, y + 4],
        ],
        1.6,
      );
    }
  }
  if (ms === null || x === null) return;
  const s = `${fullDate(ms)}  ${clock(ms, extra)}`;
  font(g, 12, 600);
  const w = g.measureText(s).width + 16,
    l = clamp(x - w / 2, 0, W - w);
  rect(g, palette.crossTag, 1, l, H - TIME + 2, w, TIME - 4);
  text(g, s, l + w / 2, H - TIME / 2 + 0.5, ink(palette.crossTag), 'center');
}

export function setHeldAt(value) {
  return (heldAt = value);
}
