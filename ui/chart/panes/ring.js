/* The ring beside the CVD, in the middle of the room there is: how far buyers or sellers are ahead. */

import { font, text } from '../../common/canvas.js';
import { signed } from '../../common/format.js';
import { clamp } from '../../common/math.js';
import { palette } from '../../theme/palettes.js';

const TOP = -Math.PI / 2,
  HALF = Math.PI * 0.75; // from the top to either end: the ring is open below

/* From the top it fills to the right when more was bought and to the left when more was sold. It is full at `most`.
   Says whether there was room for it. */
export function drawRing(g, { x, w, y, h }, now, most, color) {
  const r = Math.min((w - 14) / 2, (h - 14) / 2, 46);
  if (r < 21) return false;
  const cx = x + w / 2,
    cy = y + h / 2 + r * 0.15, // open below, so its middle is a little higher than its center
    arc = (from, to, c, a) => {
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.beginPath();
      g.arc(cx, cy, r, Math.min(from, to), Math.max(from, to));
      g.stroke();
    };
  g.save();
  g.lineWidth = Math.max(3.5, r * 0.11);
  g.lineCap = 'round';
  arc(TOP - HALF, TOP + HALF, palette.dim, 0.3);
  if (now) arc(TOP, TOP + HALF * clamp(now / (most || 1), -1, 1), color, 1);
  g.restore();
  font(g, clamp(r * 0.27, 9, 11), 600);
  text(g, 'CVD', cx, cy - r * 0.26, palette.dim, 'center');
  font(g, clamp(r * 0.4, 11, 16), 600);
  text(g, signed(now), cx, cy + r * 0.2, palette.text, 'center');
  return true;
}
