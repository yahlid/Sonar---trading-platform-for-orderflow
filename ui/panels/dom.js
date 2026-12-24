/* The DOM: waiting orders and what was traded at each price. */

import { persist } from '../app/saved.js';
import { fit, font, rect, text } from '../common/canvas.js';
import { $, make } from '../common/dom.js';
import { fmt, short, signed } from '../common/format.js';
import { seek } from '../common/math.js';
import { market } from '../market/data.js';
import { chart, redraw, settings } from '../state.js';
import { palette } from '../theme/palettes.js';

/* ---- depth ladder and tape ---- */
let domMid = null;
/* Total size waiting on each side near the price, how one-sided it is, and the largest order on each side. */
function drawSides() {
  const [g, W] = fit($('sides'));
  if (!W) return;
  const sum = l => l.reduce((a, [, s]) => a + s, 0),
    big = l => l.reduce((a, q) => (q[1] > (a?.[1] || 0) ? q : a), null),
    bids = chart.bids.slice(0, settings.depth),
    asks = chart.asks.slice(0, settings.depth),
    b = sum(bids),
    a = sum(asks);
  font(g, 12);
  if (!b || !a)
    return text(
      g,
      market.status === 'stale' || market.status === 'offline' ? 'No current orders to show' : 'Waiting for orders…',
      0,
      20,
      palette.dim,
    );
  const x = (W * b) / (b + a),
    lean = Math.round(((b - a) / (b + a)) * 100);
  text(g, short(b), 0, 8);
  text(g, short(a), W, 8, palette.text, 'right');
  font(g, 12, 600);
  text(g, signed(lean) + '%', W / 2, 8, palette.text, 'center');
  rect(g, palette.domBid, 0.9, 0, 18, x - 1, 4);
  rect(g, palette.domAsk, 0.9, x + 1, 18, W - x - 1, 4);
  font(g, 11);
  if (W > 200) text(g, 'largest', W / 2, 34, palette.dim, 'center');
  for (const [q, at, align] of [
    [big(bids), 0, 'left'],
    [big(asks), W, 'right'],
  ])
    text(g, `${q[1]} at ${fmt(q[0])}`, at, 34, palette.dim, align);
}

export function drawLadder() {
  drawSides();
  const [g, W, H] = fit($('ladder'));
  if (!W || !chart.last) return;
  const row = 18,
    n = Math.floor(H / row),
    bid = new Map(chart.bids),
    ask = new Map(chart.asks),
    now =
      chart.bids.length && chart.asks.length ? Math.floor((chart.bids[0][0] + chart.asks[0][0]) / 2) : chart.last[1];
  if (domMid === null || Math.abs(now - domMid) > n * 0.3) domMid = now; // hold still until price nears the edge
  const top = domMid + Math.floor(n / 2),
    done = new Map(),
    sizes = [];
  let max = 1;
  for (let k = seek(chart.trades, chart.last[0] - 3e5); k < chart.trades.length; k++) {
    const [, p, size, side] = chart.trades[k];
    if (p > top || p <= top - n) continue;
    let d = done.get(p);
    if (!d) done.set(p, (d = [0, 0]));
    if (side) d[side < 0 ? 0 : 1] += size;
  }
  for (let p = top; p > top - n; p--) {
    max = Math.max(max, bid.get(p) || 0, ask.get(p) || 0);
    const d = done.get(p);
    if (d) sizes.push(...d.filter(Boolean));
  }
  // one busy price must not flatten the rest
  sizes.sort((a, b) => a - b);
  const most = Math.max(1, Math.min(sizes[sizes.length - 1] || 1, (sizes[Math.floor(sizes.length * 0.9)] || 1) * 1.5));
  const c = [0, 0.17, 0.37, 0.63, 0.83, 1].map(v => v * W);
  font(g, 12);
  for (let k = 0; k < n; k++) {
    const p = top - k,
      y = k * row,
      ty = y + row / 2,
      b = bid.get(p),
      s = ask.get(p),
      d = done.get(p),
      last = p === chart.last[1];
    if (last) rect(g, palette.domLast, 0.16, c[2], y, c[3] - c[2], row);
    if (d && d[0]) {
      const w = Math.min(1, d[0] / most) * (c[1] - 4);
      rect(g, palette.domSold, 0.24, c[1] - 2 - w, y + 1, w, row - 2);
      text(g, short(d[0]), c[1] - 6, ty, palette.domPrice, 'right');
    }
    if (d && d[1]) {
      const w = Math.min(1, d[1] / most) * (c[5] - c[4] - 4);
      rect(g, palette.domBought, 0.24, c[4] + 2, y + 1, w, row - 2);
      text(g, short(d[1]), c[4] + 6, ty, palette.domPrice);
    }
    if (b) {
      const w = (b / max) * (c[2] - c[1]);
      rect(g, palette.domBid, 0.5, c[2] - w, y + 1, w, row - 2);
      text(g, b, c[2] - 5, ty, palette.text, 'right');
    }
    if (s) {
      rect(g, palette.domAsk, 0.5, c[3], y + 1, (s / max) * (c[4] - c[3]), row - 2);
      text(g, s, c[3] + 5, ty);
    }
    text(g, fmt(p), W / 2, ty, last ? palette.domLast : palette.domPrice, 'center');
  }
}

export const MARKETS = {
  NQ: 'E-mini Nasdaq-100',
  MNQ: 'Micro E-mini Nasdaq-100',
  ES: 'E-mini S&P 500',
  MES: 'Micro E-mini S&P 500',
  CL: 'Crude Oil',
  GC: 'Gold',
};

export function setDomMid(value) {
  return (domMid = value);
}

export function setUpDom() {
  new ResizeObserver(() => (market.dirty = true)).observe($('ladder'));
  $('dom').querySelector('.head span').after($('depth'));
  $('depth').append(...[10, 20, 40, 60].map(n => make('option', { value: n, textContent: n + ' prices' })));
  $('depth').value = settings.depth;
  $('depth').onchange = e => {
    settings.depth = +e.target.value;
    persist();
    redraw();
  };
}
