/* Calculating with colors. */

import { palette } from '../theme/palettes.js';

/* A color is #rrggbb, or #rrggbbaa when it is partly see-through. */
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

const hex = a =>
  '#' +
  a
    .map(v =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

export const mix = (a, b, t) => {
  const x = rgb(a),
    y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * t));
};

export const light = h => {
  const [r, g, b] = rgb(h);
  return r * 0.299 + g * 0.587 + b * 0.114 > 140;
};

export const ink = h => (light(h) ? '#17191c' : '#f4f4f0'); // readable text on any color

export const tint = (side, up, down) => (side > 0 ? palette[up] : side < 0 ? palette[down] : palette.dim);

export const plain = c => c.slice(0, 7).toLowerCase();

export const clearness = c => (c.length > 7 ? parseInt(c.slice(7), 16) / 255 : 1);

export const withClear = (c, a) =>
  plain(c) +
  (a < 0.995
    ? Math.round(a * 255)
        .toString(16)
        .padStart(2, '0')
    : '');

export const fromHsv = (h, s, v) => {
  const f = n => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return hex([f(5), f(3), f(1)]);
};

export const toHsv = c => {
  const [r, g, b] = rgb(c).map(v => v / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b),
    h = !d ? 0 : v === r ? ((g - b) / d) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, v ? d / v : 0, v];
};
