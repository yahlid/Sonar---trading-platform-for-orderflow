/* The VWAP on the heatmap. */

import { onPath, seg, spot } from '../common/canvas.js';
import { market } from '../market/data.js';
import { vwapAt } from '../market/levels.js';
import { palette } from '../theme/palettes.js';
import { fullDay } from '../time/session.js';

/* As it was at each moment, and from now on where it is. It starts again at 18:00 New York time. */
export function flowVwap({ g, X, Y, t0, stop, pw, w }) {
  const from = Math.max(t0, market.trades[0]?.[0] ?? stop),
    step = (3 / w) * 1000;
  if (from >= stop) return;
  const parts = [];
  let part, day;
  for (let t = from; ; t = Math.min(stop, t + step)) {
    if (fullDay(t) !== day) {
      day = fullDay(t);
      parts.push((part = []));
    }
    const v = vwapAt(t);
    if (v !== null) part.push([X(t), Y(v)]);
    if (t >= stop) break;
  }
  for (const p of parts)
    if (p.length > 1) {
      seg(g, palette.vwap, p, 1.6);
      spot('levels', 1, (x, y) => onPath(p, x, y));
    }
  const end = part.at(-1);
  if (!end || end[0] >= pw) return;
  const ahead = [end, [pw, end[1]]];
  seg(g, palette.vwap, ahead, 1.2, [7, 4]);
}
