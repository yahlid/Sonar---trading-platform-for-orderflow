/* Paints waiting orders. */

import { rampsOf, sheet, tones } from './colors.js';
import { sliceRange } from './slices.js';
import { market } from '../market/data.js';
import { LENGTHS } from '../market/order-book.js';
import { leastOf } from '../options.js';
import { options } from '../state.js';

/* Paint columns of sizes into the sheet: one pixel per slice and price row. Rows narrower than a pixel share it, largest wins.
   Bands too thin to see get soft edges, but never across the best bid or ask. */
export function paintHeat(cols, lo, hi, rowPx, look) {
  const grp = Math.max(1, Math.ceil(1 / rowPx)),
    row = rowPx * grp,
    top = Math.floor(hi / grp),
    rows = top - Math.floor(lo / grp) + 1,
    w = cols.length;
  if (sheet.width < w || sheet.height < rows) {
    sheet.width = Math.max(sheet.width, w);
    sheet.height = Math.max(sheet.height, rows);
  }
  const img = new ImageData(w, rows),
    px = new Uint32Array(img.data.buffer),
    [bids, asks] = rampsOf(look),
    tone = tones(look),
    big = tone.length - 1,
    least = tone.least,
    floor = leastOf('orders') ? tone[Math.min(big, least)] : 0; // soft edges never take the color of a size the filter hides
  const soft = options.thick ? Math.max(0, Math.min(4, Math.round((10 / row - 1) / 2))) : 0,
    fall = Array.from({ length: soft + 1 }, (_, k) => 1 - (k / (soft + 1)) ** 2),
    seen = grp > 1 || soft ? new Uint8Array(rows) : null;
  for (let x = 0; x < w; x++) {
    const s = cols[x];
    if (!s?.v) continue;
    if (seen) seen.fill(0);
    const under = s.bid === null || s.bid === undefined ? Infinity : s.bid,
      above = s.ask === null || s.ask === undefined ? -Infinity : s.ask;
    for (let p = Math.max(lo, s.lo), e = Math.min(hi, s.lo + s.v.length - 1); p <= e; p++) {
      const q = s.v[p - s.lo],
        a = q < 0 ? -q : q;
      if (a < least) continue;
      const t = tone[a > big ? big : a];
      if (!t) continue;
      const r = Math.floor(p / grp),
        map = q < 0 ? bids : asks;
      if (!seen) {
        px[(top - r) * w + x] = map[t];
        continue;
      }
      for (let d = -soft; d <= soft; d++) {
        const y = top - r - d;
        if (y < 0 || y >= rows || (d && (q < 0 ? (r + d) * grp > under : (r + d + 1) * grp - 1 < above))) continue;
        const v = d ? Math.max(floor, (t * fall[d < 0 ? -d : d]) | 0) : t;
        if (v > seen[y]) {
          seen[y] = v;
          px[y * w + x] = map[v];
        }
      }
    }
  }
  sheet.getContext('2d').putImageData(img, 0, 0);
  return { w, rows, y: Y => Y((top + 1) * grp - 0.5), h: rows * grp };
}

export function heatBehindBars(g, t0, t1, pw, xAt, Y, lo, hi) {
  if (!market.book.length || t1 <= t0) return;
  const start = Math.max(t0, market.book[0].t),
    ms = LENGTHS.find(n => n >= (t1 - t0) / pw) || LENGTHS[LENGTHS.length - 1],
    a = Math.floor(start / ms),
    b = Math.floor(t1 / ms);
  if (b < a) return;
  const cache = sliceRange(ms, a, b),
    cols = [];
  for (let i = a; i <= b; i++) cols.push(cache.get(i));
  const h1 = Y(0) - Y(1),
    m = paintHeat(cols, lo, hi, h1, 'mine'),
    y = m.y(Y);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = options.heatAlpha;
  for (let i = a; i <= b; i++) {
    if (!cache.get(i)?.v) continue;
    const x = xAt(Math.max(t0, i * ms)),
      e = xAt(Math.min((i + 1) * ms, market.ms));
    if (x !== null) g.drawImage(sheet, i - a, 0, 1, m.rows, x, y, Math.max(0.8, (e ?? x + 1) - x), m.h * h1);
  }
  g.globalAlpha = 1;
}
