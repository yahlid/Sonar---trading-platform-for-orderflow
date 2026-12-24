/* The words at the top left of a chart. */

import { VIEWS } from '../app/workspaces.js';
import { font, rect, text } from '../common/canvas.js';
import { mix, tint } from '../common/colors.js';
import { fmt, short, signed } from '../common/format.js';
import { clamp } from '../common/math.js';
import { market } from '../market/data.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function note(g, s, W, H) {
  font(g, 14);
  text(g, s, W / 2, H / 2, palette.dim, 'center');
}
/* The line at the top left: which market and bars this is, and the numbers under the pointer. Each part is a text or [text, color].
   Drops details from the end when the chart is narrow. "More" is a second line, for a mark you point at. */
export function legend(g, parts, w, more) {
  font(g, 13, 600);
  const name = `${market.contract || market.root}  ${options.view === 'bars' ? options.frame : VIEWS[options.view]}`,
    gap = 12,
    room = w - 60;
  let x = 12;
  const wide = g.measureText(name).width;
  parts = parts.map(p => [p].flat());
  font(g, 12.5);
  const ws = parts.map(([s]) => g.measureText(s).width);
  while (parts.length && wide + ws.reduce((a, b) => a + b + gap, 0) > room) {
    parts.pop();
    ws.pop();
  }
  rect(g, palette.bg, 0.82, 6, 5, 12 + wide + ws.reduce((a, b) => a + b + gap, 0), 22);
  font(g, 13, 600);
  text(g, name, x, 16.5);
  x += wide + gap;
  font(g, 12.5);
  parts.forEach(([s, col], i) => {
    text(g, s, x, 16.5, col || palette.dim);
    x += ws[i] + gap;
  });
  if (more) {
    const s = more.join('   ');
    font(g, 12.5);
    rect(g, palette.bg, 0.92, 6, 29, g.measureText(s).width + 14, 22);
    text(g, s, 12, 40.5);
  }
}

export function barLegend(g, b, w, more) {
  const col = b.c >= b.o ? palette.upWick : palette.downWick,
    v = (k, p) => [`${k} ${fmt(p)}`, col];
  legend(
    g,
    [
      v('O', b.o),
      v('H', b.h),
      v('L', b.l),
      v('C', b.c),
      [`Vol ${short(b.v)}`, palette.text],
      b.known ? [`Delta ${signed(b.d)}`, tint(b.d, 'deltaUp', 'deltaDown')] : ['Delta not available'],
    ],
    w,
    more,
  );
}

/* The heatmap colors from least to most, for a share between 0 and 1. */
export const warm = k => {
  const at = clamp(k, 0, 1) * 2.999,
    i = at | 0;
  return mix(palette['heat' + i], palette['heat' + (i + 1)], at - i);
};
