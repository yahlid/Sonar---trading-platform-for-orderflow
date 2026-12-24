/* Calculating with colors. */

import { palette } from '../theme/palettes.js';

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
