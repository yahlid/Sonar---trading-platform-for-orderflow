/* Marks where large volume did not move the price. */

import { boxed, font, rect, seg, spot, text } from '../common/canvas.js';
import { fmt, short } from '../common/format.js';
import { absorbed, brokenAt } from '../market/absorption.js';
import { covers } from '../market/cvd.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { clock } from '../time/zones.js';

/* The number of contracts absorbed, next to the price that held. When labels would overlap, the largest stay.
   place(mark) gives x, the edge the label should clear, and on the Chart view the bar, where each bar shows its largest one per side. */
export function drawAbsorbed(g, place, Y, t0, t1, pw, ph, taken, xOf) {
  const all = absorbed().filter(e => options.absSide === 'both' || (options.absSide === 'buy') === e.side > 0),
    px = options.absNum,
    list = [],
    out = [],
    bars = new Set();
  for (let k = all.length - 1; k >= 0 && all[k].t > t0 - 6e5; k--) {
    const e = all[k];
    if (e.t < t0 || e.t > t1) continue;
    const at = place(e),
      y = Y(e.p);
    if (at && at[0] > -20 && at[0] < pw + 20 && y > -10 && y < ph + 10) list.push([e, at[0], y, at[1], at[2]]);
  }
  list.sort((a, b) => b[0].n - a[0].n || a[0].t - b[0].t);
  font(g, px, 700);
  const s = (settings.theme.scale * px) / 13,
    bh = 18 * s;
  for (const [e, x, y, edge, bar] of list) {
    if (bar !== undefined) {
      if (bars.has(bar * e.side || e.side / 2)) continue;
      bars.add(bar * e.side || e.side / 2);
    }
    const w = g.measureText(short(e.n)).width + 20 * s,
      up = e.side < 0;
    for (const off of bar === undefined ? [8, 30, 52] : [6, 26]) {
      const b = { x: x - w / 2, y: up ? edge - off - bh : edge + off, w, h: bh };
      if (b.y < 0 || b.y + b.h > ph) break;
      if (covers(taken, b)) continue;
      taken.push(b);
      out.push({ e, x, y, b });
      break;
    }
    if (out.length > pw / (bar === undefined ? 30 : 60)) break;
  }
  if (options.absLine)
    for (const { e, x, y } of out) {
      const end = brokenAt(e),
        z = end === null ? pw : Math.max(x, Math.min(pw, xOf(end)));
      g.globalAlpha = 0.8;
      seg(
        g,
        e.side > 0 ? palette.absBuy : palette.absSell,
        [
          [x, y],
          [z, y],
        ],
        1.2,
        [5, 3],
      );
      g.globalAlpha = 1;
      spot('absorb', 1, (a, c) => a >= x && a <= z && Math.abs(c - y) < 4);
    }
  spot('absorb', 0, (x, y) => out.some(q => boxed(q.b, x, y, 1) || (Math.abs(q.x - x) < 9 && Math.abs(q.y - y) < 5)));
  for (const { e, x, y, b } of out) {
    const col = e.side > 0 ? palette.absBuy : palette.absSell,
      up = e.side < 0,
      ix = b.x + 9 * s,
      iy = b.y + b.h / 2,
      d = up ? 1 : -1,
      far = Math.abs(up ? y - b.y - b.h : b.y - y) > 12;
    if (far)
      seg(
        g,
        col,
        [
          [x, y],
          [x, up ? b.y + b.h : b.y],
        ],
        1.2,
        [2, 3],
      );
    rect(g, palette.bg, 0.78, b.x, b.y, b.w, b.h);
    rect(g, col, 1, x - 7, y - 1.5, 14, 3);
    // a wall with an arrow that stops at it
    g.fillStyle = col;
    g.fillRect(ix - 5 * s, iy - d * 5 * s - 1.2 * s, 10 * s, 2.4 * s);
    g.beginPath();
    g.moveTo(ix, iy - d * 2.2 * s);
    g.lineTo(ix - 4.2 * s, iy + d * 4.6 * s);
    g.lineTo(ix + 4.2 * s, iy + d * 4.6 * s);
    g.fill();
    font(g, px, 700);
    text(g, short(e.n), ix + 8 * s, iy + 0.5, col);
  }
  const m = chart.mouse,
    on =
      m &&
      out.find(
        ({ b, x, y }) =>
          (m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h) ||
          (Math.abs(m.x - x) < 9 && Math.abs(m.y - y) < 5),
      );
  return on
    ? [
        `${on.e.side > 0 ? 'Buyers' : 'Sellers'} absorbed ${short(on.e.n)} at ${fmt(on.e.p)}`,
        `${clock(on.e.t0, true)}–${clock(on.e.last, true)}`,
        on.e.held ? 'the price held' : on.e.held === false ? 'the price then went through' : 'still being tested',
      ]
    : null;
}
