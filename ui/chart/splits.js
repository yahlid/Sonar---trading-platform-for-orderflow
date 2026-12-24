/* Lines where CVD disagrees with price. */

import { boxed, font, onPath, rect, seg, spot, text } from '../common/canvas.js';
import { clamp } from '../common/math.js';
import { countFrom, covers, deltaTo, disagreements } from '../market/cvd.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

/* The same as lines for the CVD pane: [x, CVD, x, CVD]. */
export function splitLines(X, left) {
  if (!options.cvdSplit) return [];
  const v = ms => deltaTo(ms + 1) - deltaTo(countFrom(ms, left)),
    out = [];
  for (const d of disagreements()) {
    if (d.a.t < left) continue;
    const x1 = X(d.a.t),
      x2 = X(d.b.t);
    if (x1 !== null && x2 !== null) out.push([x1, v(d.a.t), x2, v(d.b.t)]);
  }
  return out;
}

export function drawSplits(g, X, Y, left, pw, taken) {
  if (!options.cvd || !options.cvdSplit || !options.cvdPrice) return;
  font(g, 11, 600);
  for (const { side, a, b } of disagreements()) {
    if (a.t < left) continue;
    const x1 = X(a.t),
      x2 = X(b.t);
    if (x1 === null || x2 === null || x1 > pw) continue;
    const y = Y(b.p) - side * 14,
      s = side > 0 ? 'higher price, lower CVD' : 'lower price, higher CVD',
      w = g.measureText(s).width + 10,
      box = { x: clamp(x2 - w / 2, 2, Math.max(2, pw - w - 2)), y: y - 8, w, h: 16 };
    const l = [
      [x1, Y(a.p) - side * 5],
      [x2, Y(b.p) - side * 5],
    ];
    seg(g, palette.cvdSplit, l, 1.6);
    spot('cvd', 1, (x, y) => onPath(l, x, y) || (options.cvdWords && boxed(box, x, y)));
    if (!options.cvdWords || covers(taken, box)) continue;
    taken.push(box);
    rect(g, palette.bg, 0.75, box.x, y - 8, w, 16);
    text(g, s, box.x + 5, y, palette.cvdSplit);
  }
}
