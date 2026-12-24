/* Numbers about a stretch of the chart, and the tools that show them. */

import { TICK_VALUE } from '../market/markets.js';
import { countdown, fmt, short, signed } from '../common/format.js';
import { box2, mid2, mix2, under } from './geometry.js';
import { barAt } from '../market/bars.js';
import { market } from '../market/data.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';

export const points = t => `${t < 0 ? '−' : ''}${fmt(Math.abs(t))}`;

const percent = (a, b) => (a ? `${b >= a ? '' : '−'}${Math.abs(((b - a) / a) * 100).toFixed(2)}%` : '');

export const cash = t => {
  const v = (TICK_VALUE[market.root] || 0) * t;
  return v ? `$${Math.abs(v) >= 1e4 ? short(v) : v.toFixed(Number.isInteger(v) ? 0 : 2)}` : '';
};

export function between(a, b) {
  const t0 = Math.min(a, b),
    t1 = Math.max(a, b);
  let n = 0,
    v = 0,
    d = 0;
  for (let i = Math.max(0, Math.floor(barAt(t0))); i < chart.bars.length; i++) {
    const q = chart.bars[i];
    if (q.t > t1) break;
    n++;
    v += q.v;
    d += q.d || 0;
  }
  const bars = chart.bars.length ? Math.round(barAt(t1) - barAt(t0)) : 0;
  return { bars, time: t1 - t0, v, d };
}

export const named = v => String(+v.toFixed(3));

export const aboutPrice = ([a, b]) => `${points(b.p - a.p)} (${percent(a.p, b.p)})  ${Math.round(b.p - a.p)} ticks`;

export const aboutTime = ([a, b]) => {
  const q = between(a.t, b.t);
  return `${b.t < a.t ? '−' : ''}${q.bars} bars, ${countdown(q.time)}`;
};

export const aboutVolume = ([a, b]) => {
  const q = between(a.t, b.t);
  return `Volume ${short(q.v)}   Delta ${signed(q.d)}`;
};

export const ratio = (k, i, j, a, b) => {
  const p = k.d.pts,
    n = p[j] && p[b] && Math.abs(p[a].p - p[b].p);
  if (!n) return;
  k.line([k.p[i], k.p[j]], { dash: 2, width: 1 });
  k.say(named(Math.abs(p[j].p - p[b].p) / n), ...mix2(k.p[i], k.p[j], 0.5), { bg: palette.bg, size: 11 });
};

export const measured2 = (price, time) => k => {
  const [a, b] = k.p,
    p = k.d.pts,
    col = k.d.color;
  k.area(box2(a, b));
  const m = mid2(a, b);
  if (price) {
    k.line(
      [
        [a[0], a[1]],
        [b[0], a[1]],
      ],
      { width: 1 },
    );
    k.line(
      [
        [a[0], b[1]],
        [b[0], b[1]],
      ],
      { width: 1 },
    );
    k.line(
      [
        [m[0], a[1]],
        [m[0], b[1]],
      ],
      { width: 1 },
    );
    k.head([m[0], a[1]], [m[0], b[1]], col, 7);
  }
  if (time) {
    k.line(
      [
        [a[0], a[1]],
        [a[0], b[1]],
      ],
      { width: 1 },
    );
    k.line(
      [
        [b[0], a[1]],
        [b[0], b[1]],
      ],
      { width: 1 },
    );
    k.line(
      [
        [a[0], m[1]],
        [b[0], m[1]],
      ],
      { width: 1 },
    );
    k.head([a[0], m[1]], [b[0], m[1]], col, 7);
  }
  const say = [price && aboutPrice(p), time && aboutTime(p), time && aboutVolume(p), k.d.text]
      .filter(Boolean)
      .join('\n'),
    [x, y, side] = under(k, a, b);
  k.say(say, x, y, { bg: palette.bg, pad: 8, base: side });
};
