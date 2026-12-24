/* The lines and labels at the mouse. */

import { tag } from './scale.js';
import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp, two } from '../common/math.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';
import { TIME, clock, dateText, inZone } from '../time/zones.js';

export const crossLines = (g, x, y, w, h) => {
  const c = 0.5;
  g.globalAlpha = 0.75;
  if (x !== null)
    seg(
      g,
      palette.cross,
      [
        [Math.round(x) + c, 0],
        [Math.round(x) + c, h],
      ],
      1,
      [4, 4],
    );
  if (y !== null)
    seg(
      g,
      palette.cross,
      [
        [0, Math.round(y) + c],
        [w, Math.round(y) + c],
      ],
      1,
      [4, 4],
    );
  g.globalAlpha = 1;
};

/* The vertical line of the crosshair can be locked to a moment, from the right-click menu. */
export let heldAt = null;

export const heldX = x => (heldAt === null || !chart.geo.X ? x : chart.geo.X(heldAt));

/* The pointer's price and time, each centered on its line, on the scales. */
export function crossLabels(g, x, y, W, H, ax, p, ms, extra) {
  if (y !== null) tag(g, p, ax, y, palette.crossTag);
  if (ms === null || x === null) return;
  const d = inZone(ms),
    s = `${dateText(ms, { weekday: 'short', day: 'numeric', month: 'short' })} '${two(d.getUTCFullYear() % 100)}  ${clock(ms, extra)}`;
  font(g, 12, 600);
  const w = g.measureText(s).width + 16,
    l = clamp(x - w / 2, 0, W - w);
  rect(g, palette.crossTag, 1, l, H - TIME + 2, w, TIME - 4);
  text(g, s, l + w / 2, H - TIME / 2 + 0.5, ink(palette.crossTag), 'center');
}

export function setHeldAt(value) {
  return (heldAt = value);
}
