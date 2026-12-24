/* An indicator of your own that has a part of its own below the chart. */

import { plotSeries } from '../overlays.js';
import { seg } from '../../common/canvas.js';
import { short } from '../../common/format.js';
import { palette } from '../../theme/palettes.js';

/* The lowest and highest value on screen, with its level lines, and zero when there are columns. */
function rangeOf(out, from, to) {
  const all = out.levels.map(l => l.value);
  if (out.series.some(s => s.style === 'bars')) all.push(0);
  let low = Math.min(...all),
    high = Math.max(...all);
  for (const s of out.series)
    for (let i = Math.max(from, out.from); i <= to; i++) {
      const v = s.data[i - out.from];
      if (!Number.isFinite(v)) continue;
      if (v < low) low = v;
      if (v > high) high = v;
    }
  return low === high ? [low - 1, high + 1] : [low, high];
}

export function drawCustom({ g, from, to, X, w, pw, y0, h }, x) {
  const [low, high] = rangeOf(x.out, from, to);
  if (low > high) return [x.name, ''];
  const Y = v => y0 + h - 7 - ((v - low) / (high - low)) * (h - 14);
  for (const l of x.out.levels) {
    const line = [
      [0, Y(l.value)],
      [pw, Y(l.value)],
    ];
    seg(g, l.color || palette.dim, line, 1, [3, 4]);
  }
  plotSeries(g, x, from, to, X, w, Y);
  const now = x.out.series[0]?.data.at(-1);
  return [x.name, Number.isFinite(now) ? (Math.abs(now) >= 1000 ? short(now) : now.toFixed(2)) : ''];
}
