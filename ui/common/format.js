/* Prices and sizes as text. */

import { chart } from '../state.js';

export const fmt = p => (p * chart.tick).toFixed(chart.tick === 0.1 ? 1 : 2);

export const short = n => {
  const a = Math.abs(n);
  return a >= 1e6
    ? (n / 1e6).toFixed(1) + 'M'
    : a >= 1e4
      ? (n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k'
      : String(Math.round(n));
};

export const signed = n => (n > 0 ? '+' : '') + short(n);
