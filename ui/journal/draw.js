/* Your trades on the charts. */

import { isSim, kindNow, openTrade, result, ticksOf, trades } from './trades.js';
import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp } from '../common/math.js';
import { market } from '../market/data.js';
import { playback } from '../replay/replay.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { nowMs } from '../time/zones.js';

export function drawTrades(g) {
  if (!settings.book.show || !options.exMarks) return;
  const now = nowMs(),
    open = openTrade();
  for (const t of trades) {
    if (!isHere(t, now)) continue;
    const done = !!t.t2 && t.t2 <= now;
    if (!done && t.id === open?.id) drawOpen(g, t);
    if (chart.geo.X) drawMarks(g, t, done); // TPO has no time from left to right
  }
}

/* In replay nothing shows before its time. */
const isHere = (t, now) =>
  t.contract === market.contract &&
  (t.paper ? t.sim === isSim() : t.kind === kindNow()) &&
  t.t1 <= now &&
  !(t.of && playback.now && t.of !== playback.now.of);

const colorOf = t => (t.side > 0 ? palette.tagUp : palette.tagDown);

/* ---- the open trade: a line at your price and one at your stop ---- */
function drawOpen(g, t) {
  const { X, Y, pw, ph } = chart.geo,
    from = options.exWide || !X ? 0 : Math.max(0, X(t.t1)),
    across = (y, color, width, dash) => {
      const line = [
        [from, y],
        [pw, y],
      ];
      seg(g, color, line, width, dash);
    },
    seen = y => y > 8 && y < ph - 8;
  const y = Y(t.p1);
  across(y, palette.text, 1, [2, 3]);
  if (t.stop) {
    const at = Y(t.p1 - t.stop * t.side);
    across(at, palette.tagDown, 1.2, [6, 4]);
    if (seen(at)) label(g, 'Your stop', at, palette.tagDown);
  }
  if (seen(y)) {
    const won = result(t, (chart.last[1] - t.p1) * t.side, options.openPl);
    label(g, `${t.side > 0 ? 'Long' : 'Short'} ${t.n}${won ? '  ' + won : ''}`, y, colorOf(t));
  }
}

function label(g, words, y, color) {
  if (!options.exLabels) return;
  font(g, 11, 600);
  const w = g.measureText(words).width + 10,
    x = options.exSide === 'left' ? 4 : chart.geo.pw - w - 4;
  rect(g, color, 1, x, y - 8, w, 16);
  text(g, words, x + 5, y + 0.5, ink(color));
}

/* ---- where you got in and out ---- */
function drawMarks(g, t, done) {
  const { X, Y, pw } = chart.geo,
    a = [X(t.t1), Y(t.p1)],
    b = done && [X(t.t2), Y(t.p2)];
  if (Math.max(a[0], b ? b[0] : -Infinity) < -20 || a[0] > pw + 20) return;
  if (b) {
    seg(g, palette.bg, [a, b], 4);
    seg(g, palette.text, [a, b], 1.6, [5, 3]);
  }
  mark(g, colorOf(t), () => arrow(g, ...a, t.side));
  if (!b) return;
  mark(g, palette.bg, () => g.rect(b[0] - 4.5, b[1] - 4.5, 9, 9));
  if (options.exLabels && options.donePl !== 'none') outcome(g, t, ...b);
}

/* Where you got in, with a trade that is still open. The tip is at your price. */
export const drawEntry = (g, x, y, side) => mark(g, colorOf({ side }), () => arrow(g, x, y, side));

function arrow(g, x, y, side) {
  g.moveTo(x, y);
  g.lineTo(x - 7, y + 12 * side);
  g.lineTo(x + 7, y + 12 * side);
}

/* A shape with a line around it, and a wider one in the color of the background so that it stands out. */
function mark(g, fill, shape) {
  g.beginPath();
  shape();
  g.closePath();
  g.fillStyle = fill;
  g.strokeStyle = palette.bg;
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = palette.text;
  g.lineWidth = 1.6;
  g.fill();
  g.stroke();
  g.lineWidth = 1;
}

function outcome(g, t, x2, y) {
  font(g, 12, 700);
  const n = ticksOf(t),
    words = result(t, n, options.donePl, true),
    w = g.measureText(words).width + 8,
    x = clamp(x2 + 9, 2, chart.geo.pw - w - 2);
  rect(g, palette.bg, 0.85, x, y - 9, w, 18);
  text(g, words, x + 4, y + 0.5, n < 0 ? palette.tagDown : palette.tagUp);
}
