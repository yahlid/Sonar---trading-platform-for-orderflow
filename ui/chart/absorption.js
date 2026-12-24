/* Marks where large volume did not move the price: the contracts absorbed, next to the price that held. */

import { boxed, font, rect, seg, spot, text } from '../common/canvas.js';
import { fmt, short } from '../common/format.js';
import { absorbed, brokenAt } from '../market/absorption.js';
import { covers } from '../market/cvd.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { clock } from '../time/zones.js';

const EARLIER = 6e5; // marks are in order of their end; one may begin up to this much before
const colorOf = e => (e.side > 0 ? palette.absBuy : palette.absSell);

/* place(mark) gives x, the edge the label should clear, and on the Chart view the bar, where each bar shows its largest one
   per side. taken: labels that are there already. Returns the words for the one under the pointer. */
export function drawAbsorbed(g, place, Y, t0, t1, pw, ph, taken, X) {
  font(g, options.absNum, 700);
  const s = (settings.theme.scale * options.absNum) / 13, // size of everything, with the numbers
    out = placeLabels(g, inView(place, Y, t0, t1, pw, ph), s, pw, ph, taken);
  if (options.absLine) for (const q of out) priceLine(g, q, pw, X);
  spot('absorb', 0, (x, y) => out.some(q => isAt(q, x, y)));
  for (const q of out) drawMark(g, q, s);
  const m = chart.mouse,
    on = m && out.find(q => isAt(q, m.x, m.y));
  return on ? about(on.e) : null;
}

const isAt = ({ b, x, y }, px, py) => boxed(b, px, py, 1) || (Math.abs(x - px) < 9 && Math.abs(y - py) < 5);

/* The largest first. */
function inView(place, Y, t0, t1, pw, ph) {
  const list = [],
    all = absorbed();
  for (let k = all.length - 1; k >= 0 && all[k].t > t0 - EARLIER; k--) {
    const e = all[k];
    if (e.t < t0 || e.t > t1 || (options.absSide !== 'both' && (options.absSide === 'buy') !== e.side > 0)) continue;
    const at = place(e),
      y = Y(e.p);
    if (at && at[0] > -20 && at[0] < pw + 20 && y > -10 && y < ph + 10)
      list.push({ e, x: at[0], y, edge: at[1], bar: at[2] });
  }
  return list.sort((a, b) => b.e.n - a.e.n || a.e.t - b.e.t);
}

/* Finds room for the labels. When they would overlap, the largest stay. */
function placeLabels(g, list, s, pw, ph, taken) {
  const out = [],
    bars = new Set(),
    h = 18 * s;
  for (const q of list) {
    const { e, x, edge, bar } = q,
      inBar = bar !== undefined,
      key = `${bar} ${e.side}`;
    if (out.length > pw / (inBar ? 60 : 30)) break;
    if (inBar && bars.has(key)) continue;
    bars.add(key);
    const w = g.measureText(short(e.n)).width + 20 * s,
      up = e.side < 0; // sellers stand above the price
    for (const off of inBar ? [6, 26] : [8, 30, 52]) {
      const b = { x: x - w / 2, y: up ? edge - off - h : edge + off, w, h };
      if (b.y < 0 || b.y + b.h > ph) break;
      if (covers(taken, b)) continue;
      taken.push(b);
      out.push({ ...q, b, up });
      break;
    }
  }
  return out;
}

/* The price goes on as a line until it was broken. */
function priceLine(g, { e, x, y }, pw, X) {
  const broken = brokenAt(e),
    end = broken === null ? pw : Math.max(x, Math.min(pw, X(broken))),
    line = [
      [x, y],
      [end, y],
    ];
  g.globalAlpha = 0.8;
  seg(g, colorOf(e), line, 1.2, [5, 3]);
  g.globalAlpha = 1;
  spot('absorb', 1, (px, py) => px >= x && px <= end && Math.abs(py - y) < 4);
}

function drawMark(g, { e, x, y, b, up }, s) {
  const color = colorOf(e),
    near = up ? b.y + b.h : b.y, // the side of the label that faces the price
    ix = b.x + 9 * s,
    iy = b.y + b.h / 2,
    d = up ? 1 : -1;
  if (Math.abs(y - near) > 12) {
    const stem = [
      [x, y],
      [x, near],
    ];
    seg(g, color, stem, 1.2, [2, 3]);
  }
  rect(g, palette.bg, 0.78, b.x, b.y, b.w, b.h);
  rect(g, color, 1, x - 7, y - 1.5, 14, 3);
  // a wall with an arrow that stops at it
  g.fillStyle = color;
  g.fillRect(ix - 5 * s, iy - d * 5 * s - 1.2 * s, 10 * s, 2.4 * s);
  g.beginPath();
  g.moveTo(ix, iy - d * 2.2 * s);
  g.lineTo(ix - 4.2 * s, iy + d * 4.6 * s);
  g.lineTo(ix + 4.2 * s, iy + d * 4.6 * s);
  g.fill();
  font(g, options.absNum, 700);
  text(g, short(e.n), ix + 8 * s, iy + 0.5, color);
}

const about = e => [
  `${e.side > 0 ? 'Buyers' : 'Sellers'} absorbed ${short(e.n)} at ${fmt(e.p)}`,
  `${clock(e.t0, true)}–${clock(e.last, true)}`,
  e.held ? 'the price held' : e.held === false ? 'the price then went through' : 'still being tested',
];
