/* Prices and sizes as text. */

import { two } from './math.js';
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

/* A length of time: 2d 4h, 3h 05m or 4m 12s. */
export function countdown(ms) {
  const s = Math.max(0, Math.round(ms / 1000)),
    h = Math.floor(s / 3600);
  return h >= 24
    ? `${Math.floor(h / 24)}d ${h % 24}h`
    : h
      ? `${h}h ${two(Math.floor(s / 60) % 60)}m`
      : `${Math.floor(s / 60)}m ${two(s % 60)}s`;
}
