/* Trades as bubbles. */

import { font, text } from '../common/canvas.js';
import { mix } from '../common/colors.js';
import { make } from '../common/dom.js';
import { short } from '../common/format.js';
import { seek } from '../common/math.js';
import { autoSpan } from './slices.js';
import { bigSize } from '../market/big-trades.js';
import { leastOf } from '../options.js';
import { chart, options, settings } from '../state.js';
import { LOOKS, palette } from '../theme/palettes.js';

export function bubbles(t0, t1, pxSec, rowPx) {
  const out = [],
    list = chart.trades,
    span = options.joinSize && options.join === 'time' ? options.joinSize * 1000 : autoSpan(pxSec),
    fence = options.join === 'volume' ? 3e5 : span * 40,
    wide = options.show === 'large' ? 2 : 1,
    least = leastOf('bubbles'),
    reach = ((wide * 18 * options.dotScale) / pxSec) * 1000,
    near = Math.max(wide > 1 ? 3 : 0, (wide * 17 * options.dotScale) / rowPx),
    lot = options.joinSize || bigSize();
  let b = null,
    key = null;
  for (let k = seek(list, Math.floor(t0 / fence) * fence); k < list.length; k++) {
    let [ms, p, n, side] = list[k];
    if (ms > t1) break;
    const f = Math.floor(ms / fence);
    while (n > 0) {
      const next = options.join === 'time' ? Math.floor(ms / span) : f;
      if (
        !b ||
        key !== next ||
        (options.join === 'price' && p !== b.at) ||
        (options.join === 'smart' && (ms - b.t0 > reach || Math.abs(p - b.at) > near)) ||
        (options.join === 'volume' && b.n >= lot)
      ) {
        out.push((b = { at: p, t0: ms, t1: ms, n: 0, buy: 0, sell: 0, ts: 0, ps: 0 }));
        key = next;
      }
      const q = options.join === 'volume' ? Math.min(n, lot - b.n) : n;
      n -= q;
      b.n += q;
      b.ts += (ms - b.t0) * q;
      b.ps += p * q;
      b.t1 = ms;
      if (side > 0) b.buy += q;
      else if (side < 0) b.sell += q;
    }
  }
  // full size: a big trade, or twice what usually trades in the time one bubble covers here
  const full =
    options.join === 'volume'
      ? lot
      : Math.max(bigSize() * 0.7, chart.pace * (options.join === 'time' ? span * 1.5 : reach) * 2);
  chart.dots = { full, auto: options.show === 'large' ? Math.ceil(full * 0.22) : 1 };
  let shown = out.filter(
    q =>
      q.n >= (least || chart.dots.auto) &&
      (options.dotSide === 'both' || (options.dotSide === 'buy' ? q.buy > q.sell : q.sell > q.buy)),
  );
  if (shown.length > 3000) {
    const cut = shown.map(q => q.n).sort((x, y) => y - x)[3000];
    shown = shown.filter(q => q.n > cut);
  }
  for (const q of shown) {
    q.t = q.t0 + q.ts / q.n;
    q.p = q.ps / q.n;
    q.r = Math.max(
      1.6,
      Math.min(30 * Math.max(1, options.dotScale / 1.4), 12 * options.dotScale * Math.sqrt(q.n / full)),
    );
  }
  return shown;
}

const shine = {};
function gloss(kind) {
  // light from the top left; the plain one has no bright spot
  if (shine[kind]) return shine[kind];
  const cv = (shine[kind] = make('canvas', { width: 128, height: 128 })),
    g = cv.getContext('2d'),
    l = g.createRadialGradient(46, 40, 4, 64, 64, 64);
  for (const [at, col] of kind === 'solid'
    ? [
        [0, 'rgba(255,255,255,.22)'],
        [0.45, 'rgba(255,255,255,.03)'],
        [0.75, 'rgba(0,0,0,.16)'],
        [1, 'rgba(0,0,0,.6)'],
      ]
    : [
        [0, 'rgba(255,255,255,.85)'],
        [0.35, 'rgba(255,255,255,.18)'],
        [0.7, 'rgba(0,0,0,.05)'],
        [1, 'rgba(0,0,0,.55)'],
      ])
    l.addColorStop(at, col);
  g.fillStyle = l;
  g.beginPath();
  g.arc(64, 64, 64, 0, 7);
  g.fill();
  return cv;
}

export function drawBubble(g, b, x, y) {
  const r = b.r,
    both = b.buy + b.sell,
    share = both ? b.buy / both : 0.5,
    disc = c => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
  if (options.dots === 'solid') {
    g.globalAlpha = Math.min(1, (r < 4 ? 0.95 : 0.74) * options.dotAlpha);
    disc(share >= 0.5 ? palette.dotBuy : palette.dotSell);
    g.globalAlpha = 1;
  } // see-through, so the price stays visible
  else if (r < 3 || options.dots === 'blend' || options.dots === 'glossy')
    disc(
      share >= 0.5
        ? mix(palette.dotMix, palette.dotBuy, share * 2 - 1)
        : mix(palette.dotSell, palette.dotMix, share * 2),
    );
  else if (options.dots === 'pie') {
    disc(palette.dotBuy);
    if (share < 1) {
      const a = Math.PI * (1 - share);
      g.fillStyle = palette.dotSell;
      g.beginPath();
      if (share > 0) g.moveTo(x, y);
      g.arc(x, y, r, Math.PI / 2 - a, Math.PI / 2 + a);
      g.fill();
    }
  } else {
    disc(palette.dotBuy);
    g.save();
    g.beginPath();
    g.rect(x - r, y + r - 2 * r * (1 - share), 2 * r, 2 * r);
    g.clip();
    disc(palette.dotSell);
    g.restore();
  }
  if (r >= 2.5) {
    g.globalAlpha = options.dots === 'pie' || options.dots === 'split' ? 0.55 : 1;
    g.drawImage(gloss(options.dots === 'solid' ? 'solid' : 'glossy'), x - r, y - r, 2 * r, 2 * r);
    g.globalAlpha = 1;
  }
  if (options.dotText && r >= 9) {
    font(g, options.dotNum, 700);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,.65)';
    g.textAlign = 'center';
    g.strokeText(short(b.n), x, y);
    g.lineWidth = 1;
    text(g, short(b.n), x, y, '#ffffff', 'center');
  }
}

/* ---- the view ---- */
export function inLook(look, f) {
  // draw with this style's colors, then put the app's back
  const l = LOOKS[look],
    keep = {};
  if (!l.pre) return f();
  for (const k in l.c) {
    keep[k] = palette[k];
    palette[k] = palette[`${l.pre}_${k}`];
  }
  const own = settings.theme.own,
    on = { cross: 0.55, scaleLine: 0.16, water: 0.09, edge: 0.2, priceLine: 0.6, prevClose: 0.7, gridV: 0.12, line: 0 };
  delete on.line;
  for (const k in on) {
    keep[k] = palette[k];
    palette[k] = own[k] && k !== 'edge' ? own[k] : mix(palette.bg, palette.text, on[k]);
  }
  try {
    f();
  } finally {
    Object.assign(palette, keep);
  }
}
