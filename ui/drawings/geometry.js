/* Points, lines and shapes, without a screen. */

import { fmt, short } from '../common/format.js';
import { clamp } from '../common/math.js';
import { aboutPrice, aboutTime, aboutVolume, named } from './parts.js';
import { TICK_VALUE } from '../journal/trades.js';
import { barAt } from '../market/bars.js';
import { market } from '../market/data.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';

export const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export const add2 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];

export const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];

export const len2 = a => Math.hypot(a[0], a[1]);

export const mix2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

export const box2 = (a, b) => [
  [a[0], a[1]],
  [b[0], a[1]],
  [b[0], b[1]],
  [a[0], b[1]],
];

/* A line through a and b, carried on to the edge of the chart on the left and right side of its direction. */
export function reach(k, a, b, back, on) {
  const d = sub2(b, a);
  if (!len2(d)) return [a, b];
  const far = s => {
    const x = d[0] * s,
      y = d[1] * s,
      from = s > 0 ? b : a,
      tx = x > 0 ? (k.W - from[0]) / x : x < 0 ? -from[0] / x : Infinity,
      ty = y > 0 ? (k.H - from[1]) / y : y < 0 ? -from[1] / y : Infinity;
    return add2(from, [x, y], Math.max(0, Math.min(tx, ty)) + 0.001);
  };
  return [back ? far(-1) : a, on ? far(1) : b];
}

export const round2 = (c, rx, ry, from = 0, to = Math.PI * 2, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry];
  });

export const bend = (a, b, c, d, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      u = 1 - t;
    return [0, 1].map(q =>
      d
        ? u ** 3 * a[q] + 3 * u * u * t * b[q] + 3 * u * t * t * c[q] + t ** 3 * d[q]
        : u * u * a[q] + 2 * u * t * b[q] + t * t * c[q],
    );
  });

/* ---- numbers about a stretch of the chart ---- */
export const points = t => `${t < 0 ? '−' : ''}${fmt(Math.abs(t))}`;

export const percent = (a, b) => (a ? `${b >= a ? '' : '−'}${Math.abs(((b - a) / a) * 100).toFixed(2)}%` : '');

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

export const slope = (a, b) => (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

/* Where a label goes so it stays on the chart. */
const under = (k, a, b) => [
  clamp((a[0] + b[0]) / 2, 90, k.W - 90),
  Math.max(a[1], b[1]) + 14 > k.H - 60 ? Math.min(a[1], b[1]) - 14 : Math.max(a[1], b[1]) + 14,
  Math.max(a[1], b[1]) + 14 > k.H - 60 ? 'above' : 'below',
];

/* ---- shapes used by several tools ---- */
export const straight = (back, on) => k => {
  const [a, b] = k.p;
  k.line(reach(k, a, b, back || k.d.left, on || k.d.right));
  if (k.d.arrow) k.head(a, b);
  k.words(mix2(a, b, 0.5), a, b);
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
    up = p[1].p >= p[0].p,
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
    [x, y, side] = price && !up ? under(k, a, b) : under(k, a, b);
  k.say(say, x, y, { bg: palette.bg, pad: 8, base: side });
};

const lines2 = ['color', 'width', 'dash'];
export const LINE = { width: 2, dash: 0 };
export const FILL = { alpha: 0.14 };
export const smooth = p => {
  if (p.length < 4) return p;
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const m = mid2(p[i], p[i + 1]),
      l = out[out.length - 1];
    for (const t of [0.35, 0.7, 1])
      out.push([0, 1].map(q => (1 - t) ** 2 * l[q] + 2 * (1 - t) * t * p[i][q] + t * t * m[q]));
  }
  out.push(p[p.length - 1]);
  return out;
};
