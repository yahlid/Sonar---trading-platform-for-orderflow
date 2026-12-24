/* Numbers inside the bars. */

import { warm } from './status-line.js';
import { font, rect, text } from '../common/canvas.js';
import { tint } from '../common/colors.js';
import { short, signed } from '../common/format.js';
import { valueArea } from '../market/value-area.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function drawFoot(g, b, f, x, w, Y, rowPx, lo, hi, grp) {
  const mx = x + w / 2 + 4,
    hw = w / 2 - 9,
    px = Math.min(options.footSize, rowPx - 2),
    split = options.footStyle === 'split',
    shade = options.footColor;
  let most = 1;
  for (const r of f.rows.values()) most = Math.max(most, Math.abs(r[1] - r[0]));
  for (const [q, r] of f.rows) {
    const y0 = Y((q + 1) * grp - 0.5),
      y = y0 + rowPx / 2;
    if ((q + 1) * grp < lo || q * grp > hi) continue;
    const d = r[1] - r[0],
      total = r[0] + r[1] + r[2],
      fill = options.imbLook === 'fill',
      dim = Math.min(1, options.footAlpha),
      bi = options.imbalance && f.buys.has(q),
      si = options.imbalance && f.sells.has(q),
      v = options.footStyle === 'delta' ? d : total;
    rect(g, palette.footRow, 0.74, mx - hw, y0, hw * 2, rowPx - 1);
    if (shade === 'volume') rect(g, warm(total / f.max), 0.75 * dim, mx - hw, y0, hw * 2, rowPx - 1);
    else if (shade === 'delta')
      rect(
        g,
        tint(d, 'footBuy', 'footSell'),
        Math.min(1, (0.08 + (0.55 * Math.abs(d)) / most) * options.footAlpha),
        mx - hw,
        y0,
        hw * 2,
        rowPx - 1,
      );
    else if (shade === 'bars' && split) {
      rect(
        g,
        palette.footSell,
        Math.min(1, 0.28 * options.footAlpha),
        mx - (hw * r[0]) / f.max,
        y0,
        (hw * r[0]) / f.max,
        rowPx - 1,
      );
      rect(g, palette.footBuy, Math.min(1, 0.28 * options.footAlpha), mx, y0, (hw * r[1]) / f.max, rowPx - 1);
    } else if (shade === 'bars')
      rect(
        g,
        tint(d, 'footBuy', 'footSell'),
        Math.min(1, 0.34 * options.footAlpha),
        mx - hw,
        y0,
        (hw * 2 * Math.abs(v)) / (options.footStyle === 'delta' ? most : f.max),
        rowPx - 1,
      );
    if (split) {
      if (si && fill) rect(g, palette.footSellImb, 0.5, mx - hw, y0, hw, rowPx - 1);
      if (bi && fill) rect(g, palette.footBuyImb, 0.5, mx, y0, hw, rowPx - 1);
      font(g, px, si ? 700 : 400);
      if (r[0] || options.footZero)
        text(g, r[0], mx - 4, y, si && !fill ? palette.footSellImb : palette.footText, 'right');
      font(g, px, bi ? 700 : 400);
      if (r[1] || options.footZero) text(g, r[1], mx + 4, y, bi && !fill ? palette.footBuyImb : palette.footText);
    } else {
      font(g, px, bi || si ? 700 : 400);
      text(g, options.footStyle === 'delta' ? signed(v) : short(v), mx, y, palette.footText, 'center');
      if (bi) rect(g, palette.footBuyImb, 1, mx + hw - 3, y0, 3, rowPx - 1);
      if (si) rect(g, palette.footSellImb, 1, mx - hw, y0, 3, rowPx - 1);
    }
    if (q === f.poc && options.footBox) {
      g.strokeStyle = palette.footPoc;
      g.strokeRect(mx - hw + 0.5, y0 + 0.5, hw * 2 - 1, rowPx - 2);
    }
  }
  if (options.footValue && f.rows.size) {
    const keys = [...f.rows.keys()],
      va = valueArea(
        new Map([...f.rows].map(([q, r]) => [q, r[0] + r[1] + r[2]])),
        Math.min(...keys),
        Math.max(...keys),
      );
    rect(g, palette.footPoc, 0.9, mx + hw + 2, Y((va.vah + 1) * grp - 0.5), 2, (va.vah - va.val + 1) * rowPx);
  }
  if (options.footSum !== 'none') {
    let y = Y(Math.floor(b.l / grp) * grp - 0.5) + 10;
    font(g, Math.min(12, px + 1), 600);
    if (options.footSum !== 'volume') {
      text(g, signed(b.d), mx, y, tint(b.d, 'deltaUp', 'deltaDown'), 'center');
      y += 14;
    }
    if (options.footSum !== 'delta') text(g, short(b.v), mx, y, palette.text, 'center');
  }
}
