/* Points, lines and shapes, without a screen. */

import { clamp } from '../common/math.js';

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

export const slope = (a, b) => (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

/* Where a label goes so it stays on the chart. */
export const under = (k, a, b) => [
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
