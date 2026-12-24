/* The colors of the heatmap, from thin to large. */

import { rgb } from '../common/colors.js';
import { strength } from './slices.js';
import { leastOf } from '../options.js';
import { options } from '../state.js';
import { LOOKS, palette } from '../theme/palettes.js';

/* ---- heat ---- */
let ramped = 0;
const ramps = new Map();
export const sheet = document.createElement('canvas');
function ramp(stops) {
  // 256 colors ready to be written as pixels
  const key = stops.join();
  let r = ramps.get(key);
  if (r) return r;
  if (ramps.size > 40) ramps.clear();
  const list = stops.map(rgb);
  r = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = Math.min(list.length - 1.0001, (i / 255) * (list.length - 1)),
      k = x | 0,
      m = list[k].map((q, j) => Math.round(q + (list[k + 1][j] - q) * (x - k)));
    r[i] = ((255 << 24) | (m[2] << 16) | (m[1] << 8) | m[0]) >>> 0;
  }
  r.id = ++ramped;
  ramps.set(key, r);
  return r;
}

export function rampsOf(look) {
  const l = LOOKS[look],
    own = (key, list) => ramp(list.map((_, i) => palette[`${l.pre}_${key}${i}`]));
  if (!l.pre) {
    const r = ramp([palette.heat0, palette.heat1, palette.heat2, palette.heat3]);
    return [r, r];
  }
  if (l.heat) {
    const r = own('heat', l.heat);
    return [r, r];
  }
  return [own('bid', l.bids), own('ask', l.asks)];
}

/* How strongly each size is drawn, 0 (not at all) to 255. Some styles keep a last bit of color for sizes far above full strength.
   A minimum you choose only hides: what stays keeps its color, so a 200 looks the same with and without the filter. */
export function tones(look) {
  const [cut, top] = strength(),
    own = leastOf('orders'),
    low = Math.max(1, own ? Math.min(own, cut) : cut),
    full = Math.max(low + 1, top / Math.exp(options.gain)),
    { bend, over = 0 } = LOOKS[look],
    out = new Uint8Array(Math.ceil(full * (over ? 4 : 1)) + 1);
  for (let s = 0; s < out.length; s++)
    if (s >= low)
      out[s] =
        255 *
        (s < full
          ? (0.04 + 0.96 * ((s - low) / (full - low)) ** bend) * (1 - over)
          : 1 - over + over * Math.min(1, Math.log(s / full) / Math.log(4)));
  out.least = Math.max(1, own || Math.ceil(cut));
  return out;
}
