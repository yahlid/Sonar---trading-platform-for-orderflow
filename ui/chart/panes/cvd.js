/* Cumulative delta: everything bought minus everything sold, added up. */

import { drawRing } from './ring.js';
import { AXIS } from '../scale.js';
import { splitLines } from '../splits.js';
import { clip, font, rect, seg, text } from '../../common/canvas.js';
import { ink } from '../../common/colors.js';
import { short, signed } from '../../common/format.js';
import { clamp, nice } from '../../common/math.js';
import { barAt } from '../../market/bars.js';
import { countFrom, deltaTo } from '../../market/cvd.js';
import { current } from '../../market/order-book.js';
import { chart, options } from '../../state.js';
import { palette } from '../../theme/palettes.js';
import { TIME, nowMs } from '../../time/zones.js';

const colorOf = v => (v >= 0 ? palette.cvdUp : palette.cvdDown);

/* One point for every bar, at its end. */
export function cvdOfBars(v) {
  const { bars, from, to, lastI, X, w } = v,
    ends = i => (i === lastI ? nowMs() + 1 : v.timed ? bars[i].t + chart.frame.n : bars[i].end + 1),
    pts = [];
  for (let i = from; i <= to; i++) {
    const e = ends(i),
      start = countFrom(e - 1, bars[from].t);
    pts.push([X(i) + w / 2, deltaTo(e) - deltaTo(start), start]);
  }
  const xOf = ms => {
    const i = Math.floor(barAt(ms));
    return i < from || i > to ? null : X(i) + w / 2;
  };
  cvdPane({ ...v, ax: v.pw }, pts, to === lastI && current(), splitLines(xOf, bars[from].t));
}

function rangeOf(pts, h) {
  let low = Infinity,
    high = -Infinity;
  for (const [, v] of pts) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  // zero comes along when it is near
  if (low > 0 && low < (high - low) * 0.4) low = 0;
  if (high < 0 && -high < (high - low) * 0.4) high = 0;
  if (high - low < 4) {
    low -= 2;
    high += 2;
  }
  return { low, high, every: nice((high - low) / Math.max(1.5, h / 34)) };
}

/* Points are [x, value, start], where a new start breaks the line. Green above zero, red below.
   ahead: carry the last value to the right edge. splits: lines between tops or bottoms where price and CVD disagree.
   free: [x, width] of empty room beside the pane. Without it the ring takes the place of the scale. */
export function cvdPane({ g, W, pw, ax, y0, h }, pts, ahead, splits = [], free = null) {
  if (options.view === 'flow' || options.backFill === 'solid') rect(g, palette.bg, 1, 0, y0, W, h);
  seg(g, palette.edge, [
    [0, y0 + 0.5],
    [W, y0 + 0.5],
  ]);
  font(g, 11);
  if (!pts.length) return text(g, 'CVD', ax + 6, y0 + 14, palette.dim);
  const r = rangeOf(pts, h),
    v = { g, W, pw, ax, y0, h, ...r, Y: q => y0 + 10 + ((r.high - q) / (r.high - r.low)) * (h - 20) };
  clip(g, 0, y0, pw, h, () => {
    drawGrid(v);
    drawLine(v, pts);
    for (const s of splits) drawSplit(v, s);
    if (ahead) drawAhead(v, pts.at(-1));
  });
  drawName(v);
  const now = pts.at(-1)[1],
    most = Math.max(Math.abs(r.low), Math.abs(r.high)),
    [x, w] = free || [ax, AXIS],
    ring = options.cvdRing && drawRing(g, { x, w, y: y0, h: free ? h + TIME : h }, now, most, colorOf(now));
  if (free || !ring) drawScale(v, now);
}

function drawName({ g, y0 }) {
  font(g, 11, 600);
  rect(g, palette.bg, 0.8, 4, y0 + 4, g.measureText('CVD').width + 8, 16);
  text(g, 'CVD', 8, y0 + 12, palette.dim);
}

const steps = function* ({ low, high, every }) {
  for (let q = Math.ceil(low / every) * every; q <= high; q += every) yield q;
};

function drawGrid(v) {
  for (const q of steps(v)) {
    const y = Math.round(v.Y(q)) + 0.5;
    v.g.globalAlpha = q ? 0.3 : 0.75;
    seg(v.g, palette.dim, [
      [0, y],
      [v.pw, y],
    ]);
  }
  v.g.globalAlpha = 1;
}

/* The line twice: the part above zero in one color, the part below in the other. */
function drawLine(v, pts) {
  const { g, pw, y0, h, Y } = v,
    zero = Y(0);
  for (const [color, top, bottom] of [
    [palette.cvdUp, y0, zero],
    [palette.cvdDown, zero, y0 + h],
  ]) {
    if (bottom <= y0 || top >= y0 + h) continue;
    clip(g, 0, top, pw, bottom - top, () => {
      if (options.cvdLook === 'area') fillArea(v, pts, color, clamp(zero, y0, y0 + h));
      g.beginPath();
      pts.forEach(([x, q, s], i) => (i && s === pts[i - 1][2] ? g.lineTo(x, Y(q)) : g.moveTo(x, Y(q))));
      g.strokeStyle = color;
      g.lineWidth = options.cvdWidth;
      g.lineJoin = 'round';
      g.stroke();
      g.lineWidth = 1;
    });
  }
}

function fillArea({ g, Y }, pts, color, base) {
  g.beginPath();
  pts.forEach(([x, q, s], i) => {
    if (!i || s !== pts[i - 1][2]) {
      if (i) g.lineTo(pts[i - 1][0], base);
      g.moveTo(x, base);
    }
    g.lineTo(x, Y(q));
  });
  g.lineTo(pts.at(-1)[0], base);
  g.globalAlpha = 0.28;
  g.fillStyle = color;
  g.fill();
  g.globalAlpha = 1;
}

function drawSplit({ g, Y }, [x1, v1, x2, v2]) {
  const ends = [
    [x1, Y(v1)],
    [x2, Y(v2)],
  ];
  seg(g, palette.cvdSplit, ends, 1.8);
  g.fillStyle = palette.cvdSplit;
  for (const [x, y] of ends) {
    g.beginPath();
    g.arc(x, y, 2.6, 0, 7);
    g.fill();
  }
}

function drawAhead({ g, pw, Y }, [x, q]) {
  if (x >= pw) return;
  const line = [
    [x, Y(q)],
    [pw, Y(q)],
  ];
  seg(g, colorOf(q), line, options.cvdWidth, [8, 6]);
}

function drawScale(v, now) {
  const { g, W, ax, y0, h, Y } = v,
    y = clamp(Y(now), y0 + 9, y0 + h - 9);
  font(g, 11);
  clip(g, ax, y0, W - ax, h, () => {
    for (const q of steps(v))
      if (Math.abs(Y(q) - y) > 13 && Y(q) > y0 + 6 && Y(q) < y0 + h - 5) text(g, short(q), ax + 8, Y(q), palette.dim);
    rect(g, colorOf(now), 1, ax, y - 9, AXIS, 18);
    font(g, 12, 600);
    text(g, signed(now), ax + 8, y, ink(colorOf(now)));
  });
}
