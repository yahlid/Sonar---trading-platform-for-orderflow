/* Your trades on the charts. */

import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp } from '../common/math.js';
import { kindNow, openTrade, result, ticksOf, trades } from './trades.js';
import { market } from '../market/data.js';
import { playback } from '../replay/replay.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { nowMs } from '../time/zones.js';

export function drawTrades(g) {
  const v = chart.geo,
    now = nowMs(),
    start = t => (options.exWide || !v.X ? 0 : Math.max(0, v.X(t.t1)));
  if (!settings.book.show || !options.exMarks || !trades.length) return;
  for (const t of trades) {
    if (
      t.contract !== market.contract ||
      t.kind !== kindNow() ||
      t.t1 > now ||
      (t.of && playback.now && t.of !== playback.now.of)
    )
      continue; // in replay nothing shows before its time
    const done = t.t2 && t.t2 <= now,
      y1 = v.Y(t.p1),
      col = t.side > 0 ? palette.tagUp : palette.tagDown;
    if (!done && t.id === openTrade()?.id) {
      seg(
        g,
        palette.text,
        [
          [start(t), y1],
          [v.pw, y1],
        ],
        1,
        [2, 3],
      );
      font(g, 11, 600);
      const say = (s, y, c) => {
        if (!options.exLabels) return;
        const w = g.measureText(s).width + 10,
          x = options.exSide === 'left' ? 4 : v.pw - w - 4;
        rect(g, c, 1, x, y - 8, w, 16);
        text(g, s, x + 5, y + 0.5, ink(c));
      };
      if (t.stop) {
        const ys = v.Y(t.p1 - t.stop * t.side);
        seg(
          g,
          palette.tagDown,
          [
            [start(t), ys],
            [v.pw, ys],
          ],
          1.2,
          [6, 4],
        );
        if (ys > 8 && ys < v.ph - 8) say('Your stop', ys, palette.tagDown);
      }
      if (y1 > 8 && y1 < v.ph - 8) {
        const won = result(t, (chart.last[1] - t.p1) * t.side, options.openPl);
        say(`${t.side > 0 ? 'Long' : 'Short'} ${t.n}${won ? '  ' + won : ''}`, y1, col);
      }
    }
    if (!v.X) continue;
    const x1 = v.X(t.t1),
      x2 = done ? v.X(t.t2) : 0,
      y2 = done ? v.Y(t.p2) : 0;
    if ((done ? Math.max(x1, x2) : x1) < -20 || x1 > v.pw + 20) continue;
    const shape = (x, y, c, path) => {
      g.beginPath();
      path(x, y);
      g.closePath();
      g.fillStyle = c;
      g.strokeStyle = palette.bg;
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = palette.text;
      g.lineWidth = 1.6;
      g.fill();
      g.stroke();
      g.lineWidth = 1;
    };
    if (done) {
      seg(
        g,
        palette.bg,
        [
          [x1, y1],
          [x2, y2],
        ],
        4,
      );
      seg(
        g,
        palette.text,
        [
          [x1, y1],
          [x2, y2],
        ],
        1.6,
        [5, 3],
      );
    }
    shape(x1, y1, col, (x, y) => {
      const d = t.side;
      g.moveTo(x, y);
      g.lineTo(x - 7, y + 12 * d);
      g.lineTo(x + 7, y + 12 * d);
    }); // the tip is at your price
    if (done) {
      shape(x2, y2, palette.bg, (x, y) => g.rect(x - 4.5, y - 4.5, 9, 9));
      if (!options.exLabels || options.donePl === 'none') continue;
      font(g, 12, 700);
      const n = ticksOf(t),
        s = result(t, n, options.donePl, true),
        w = g.measureText(s).width + 8,
        x = clamp(x2 + 9, 2, v.pw - w - 2);
      rect(g, palette.bg, 0.85, x, y2 - 9, w, 18);
      text(g, s, x + 4, y2 + 0.5, n < 0 ? palette.tagDown : palette.tagUp);
    }
  }
}
