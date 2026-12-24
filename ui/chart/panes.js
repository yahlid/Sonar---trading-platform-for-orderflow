/* The parts below the chart: volume, delta, CVD, bar statistics. */

import { plotSeries } from './overlays.js';
import { AXIS } from './scale.js';
import { splitLines } from './splits.js';
import { clip, font, rect, seg, text } from '../common/canvas.js';
import { ink, tint } from '../common/colors.js';
import { short, signed } from '../common/format.js';
import { clamp, nice } from '../common/math.js';
import { barAt } from '../market/bars.js';
import { countFrom, deltaTo } from '../market/cvd.js';
import { current } from '../market/order-book.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { nowMs } from '../time/zones.js';

/* When the price was back at p after bar i: the number of that bar, or null while it has not been. */
export function backAfter(i, p) {
  for (let m = i + 1; m < chart.bars.length; m++)
    if (chart.bars[m].l <= p + 0.5 && chart.bars[m].h >= p - 0.5) return m;
  return null;
}

/* The rows of the table under the bars: name, value, and whether it takes the color of the delta. */
const statRows = () => {
  const on = b => b.known,
    one = b => b.known && !b.mins;
  return [
    ['stVol', 'Volume', b => short(b.v)],
    ['stBuy', 'Bought', b => (on(b) ? short(b.buy) : '–')],
    ['stSell', 'Sold', b => (on(b) ? short(b.sell) : '–')],
    ['stDelta', 'Delta', b => (on(b) ? signed(b.d) : '–'), true],
    ['stPct', 'Delta %', b => (on(b) && b.v ? Math.round((b.d / b.v) * 100) + '%' : '–'), true],
    ['stMax', 'Max delta', b => (one(b) ? signed(b.dMax) : '–')],
    ['stMin', 'Min delta', b => (one(b) ? signed(b.dMin) : '–')],
    [
      'stCvd',
      'CVD',
      (b, i) => {
        const e = i < chart.bars.length - 1 ? chart.bars[i + 1].t : nowMs() + 1;
        return signed(deltaTo(e) - deltaTo(countFrom(e - 1, chart.bars[0].t)));
      },
    ],
    ['stTrades', 'Trades', b => (b.mins ? '–' : short(b.n))],
  ]
    .filter(r => options[r[0]])
    .map(r => r.slice(1));
};

export function drawPane(g, p, y0, h, from, to, X, w, pw, W) {
  const bars = chart.bars;
  if (p === 'cvd') {
    const pts = [],
      last = bars.length - 1;
    for (let i = from; i <= to; i++) {
      const e = i === last ? nowMs() + 1 : chart.frame.kind === 'time' ? bars[i].t + chart.frame.n : bars[i].end + 1,
        s = countFrom(e - 1, bars[from].t);
      pts.push([X(i) + w / 2, deltaTo(e) - deltaTo(s), s]);
    }
    const xOf = ms => {
      const i = Math.floor(barAt(ms));
      return i < from || i > to ? null : X(i) + w / 2;
    };
    return cvdPane(g, pts, y0, h, pw, pw, W, to === last && current(), splitLines(xOf, bars[from].t));
  }
  seg(g, palette.edge, [
    [0, y0 + 0.5],
    [W, y0 + 0.5],
  ]);
  let title,
    scale = '';
  clip(g, 0, y0, pw, h, () => {
    if (p === 'volume') {
      title = 'Volume';
      let max = 1;
      for (let i = from; i <= to; i++) max = Math.max(max, bars[i].v);
      scale = short(max);
      const wide = Math.max(1, (w * options.barWide) / 100),
        pad = (w - wide) / 2,
        k = (h - (options.volNums && w >= 34 ? 18 : 8)) / max;
      for (let i = from; i <= to; i++) {
        const b = bars[i],
          n = b.v * k,
          x = X(i) + pad;
        if (options.volBy === 'split' && b.known) {
          const s = b.sell * k,
            u = b.buy * k;
          rect(g, palette.volDown, 0.75, x, y0 + h - s, wide, s);
          rect(g, palette.volUp, 0.75, x, y0 + h - s - u, wide, u);
          if (n - s - u > 0.5) rect(g, palette.dim, 0.5, x, y0 + h - n, wide, n - s - u);
        } else
          rect(
            g,
            (options.volBy === 'delta' && b.known ? b.d >= 0 : b.c >= b.o) ? palette.volUp : palette.volDown,
            0.6,
            x,
            y0 + h - n,
            wide,
            n,
          );
        if (options.volNums && w >= 34) {
          font(g, 11);
          text(g, short(b.v), X(i) + w / 2, y0 + h - n - 7, palette.text, 'center');
        }
      }
      if (options.volAvg > 1) {
        const n = Math.round(options.volAvg),
          first = Math.max(0, from - n + 1),
          pts = [];
        let sum = 0;
        for (let i = first; i <= to; i++) {
          sum += bars[i].v;
          if (i - n >= first) sum -= bars[i - n].v;
          if (i >= from) pts.push([X(i) + w / 2, y0 + h - (sum / Math.min(n, i + 1)) * k]);
        }
        seg(g, palette.vwap, pts, 1.5);
      }
    } else if (p === 'delta') {
      const part = options.deltaOf === 'share',
        of = (b, v) => (part ? (b.v ? (v / b.v) * 100 : 0) : v),
        range = options.deltaLook === 'range';
      title = part ? 'Delta %' : 'Delta';
      let max = 1;
      for (let i = from; i <= to; i++)
        if (bars[i].known)
          max = Math.max(
            max,
            Math.abs(of(bars[i], bars[i].d)),
            range ? Math.max(of(bars[i], bars[i].dMax), -of(bars[i], bars[i].dMin)) : 0,
          );
      scale = '±' + (part ? Math.round(max) + '%' : short(max));
      const mid = y0 + h / 2,
        label = w >= 40 && options.deltaNums,
        wide = Math.max(1, (w * options.barWide) / 100),
        pad = (w - wide) / 2,
        k = (h / 2 - (label ? 15 : 4)) / max;
      seg(g, palette.line, [
        [0, mid],
        [pw, mid],
      ]);
      font(g, 11);
      for (let i = from; i <= to; i++) {
        const b = bars[i];
        if (!b.known) continue;
        const v = of(b, b.d),
          n = Math.abs(v) * k,
          col = tint(b.d || 1, 'deltaUp', 'deltaDown');
        if (range) rect(g, col, 0.75, X(i) + w / 2 - 0.5, mid - of(b, b.dMax) * k, 1, of(b, b.dMax - b.dMin) * k);
        rect(g, col, 0.75, X(i) + pad, b.d >= 0 ? mid - n : mid, wide, n);
        if (label) {
          const far = range ? (b.d >= 0 ? of(b, b.dMax) * k : -of(b, b.dMin) * k) : n;
          text(
            g,
            part ? Math.round(v) + '%' : signed(b.d),
            X(i) + w / 2,
            b.d >= 0 ? mid - far - 7 : mid + far + 8,
            palette.text,
            'center',
          );
        }
      }
    } else if (p === 'stats') {
      const rows = statRows(),
        row = h / Math.max(1, rows.length);
      title = w < 46 ? 'Zoom in' : '';
      if (w < 46 || !rows.length) return;
      for (let i = from; i <= to; i++) {
        const b = bars[i];
        font(g, Math.min(options.statNum, row - 3));
        rows.forEach(([, f, color], k) => {
          const v = f(b, i);
          if (options.stColor && color && b.known)
            rect(g, tint(b.d, 'deltaUp', 'deltaDown'), 0.22, X(i) + 1, y0 + row * k, w - 2, row);
          text(g, v, X(i) + w / 2, y0 + row * (k + 0.5) + 1, palette.text, 'center');
        });
      }
    } else {
      title = p.name;
      let a = Infinity,
        b = -Infinity;
      const o = p.out;
      for (const s of o.series)
        for (let i = Math.max(from, o.from); i <= to; i++) {
          const v = s.data[i - o.from];
          if (Number.isFinite(v)) {
            a = Math.min(a, v);
            b = Math.max(b, v);
          }
        }
      if (o.series.some(s => s.style === 'bars')) {
        a = Math.min(a, 0);
        b = Math.max(b, 0);
      }
      o.levels.forEach(l => {
        a = Math.min(a, l.value);
        b = Math.max(b, l.value);
      });
      if (a > b) return;
      if (a === b) {
        a -= 1;
        b += 1;
      }
      const Y = v => y0 + h - 7 - ((v - a) / (b - a)) * (h - 14);
      o.levels.forEach(l =>
        seg(
          g,
          l.color || palette.dim,
          [
            [0, Y(l.value)],
            [pw, Y(l.value)],
          ],
          1,
          [3, 4],
        ),
      );
      plotSeries(g, p, from, to, X, w, Y);
      const s = o.series[0],
        v = s && s.data[s.data.length - 1];
      if (Number.isFinite(v)) scale = Math.abs(v) >= 1000 ? short(v) : v.toFixed(2);
    }
  });
  if (p === 'stats' && w >= 46) {
    const rows = statRows(),
      row = h / Math.max(1, rows.length);
    font(g, Math.min(options.statNum, 12, row - 3));
    rows.forEach(([s], k) => text(g, s, pw + 8, y0 + row * (k + 0.5) + 1, palette.dim));
    return;
  }
  clip(g, pw, y0, AXIS, h, () => {
    font(g, 11);
    text(g, title, pw + 8, y0 + 13, palette.dim);
    text(g, scale, pw + 8, y0 + 28, palette.text);
  });
}

/* Points are [x, value, start], where a new start breaks the line. Green above zero, red below. */
export function cvdPane(g, pts, y0, h, pw, ax, W, ahead, splits = []) {
  if (options.view === 'flow' || options.backFill === 'solid') rect(g, palette.bg, 1, 0, y0, W, h);
  seg(g, palette.edge, [
    [0, y0 + 0.5],
    [W, y0 + 0.5],
  ]);
  font(g, 11);
  if (!pts.length) return text(g, 'CVD', ax + 6, y0 + 14, palette.dim);
  let a = Infinity,
    b = -Infinity;
  for (const [, v] of pts) {
    if (v < a) a = v;
    if (v > b) b = v;
  }
  if (a > 0 && a < (b - a) * 0.4) a = 0;
  if (b < 0 && -b < (b - a) * 0.4) b = 0;
  if (b - a < 4) {
    a -= 2;
    b += 2;
  }
  const Y = v => y0 + 10 + ((b - v) / (b - a)) * (h - 20),
    zero = Y(0),
    end = pts[pts.length - 1],
    every = nice((b - a) / Math.max(1.5, h / 34));
  clip(g, 0, y0, pw, h, () => {
    for (let v = Math.ceil(a / every) * every; v <= b; v += every) {
      g.globalAlpha = v ? 0.3 : 0.75;
      seg(
        g,
        palette.dim,
        [
          [0, Math.round(Y(v)) + 0.5],
          [pw, Math.round(Y(v)) + 0.5],
        ],
        1,
      );
    }
    g.globalAlpha = 1;
    const path = () => {
      g.beginPath();
      pts.forEach(([x, v, s], i) => (i && s === pts[i - 1][2] ? g.lineTo(x, Y(v)) : g.moveTo(x, Y(v))));
    };
    for (const [col, top, bottom] of [
      [palette.cvdUp, y0, zero],
      [palette.cvdDown, zero, y0 + h],
    ]) {
      if (bottom <= y0 || top >= y0 + h) continue;
      clip(g, 0, top, pw, bottom - top, () => {
        if (options.cvdLook === 'area') {
          const base = clamp(zero, y0, y0 + h);
          g.beginPath();
          let from = null;
          pts.forEach(([x, v, s], i) => {
            if (!i || s !== pts[i - 1][2]) {
              if (from !== null) g.lineTo(pts[i - 1][0], base);
              g.moveTo(x, base);
              from = x;
            }
            g.lineTo(x, Y(v));
          });
          g.lineTo(end[0], base);
          g.globalAlpha = 0.28;
          g.fillStyle = col;
          g.fill();
          g.globalAlpha = 1;
        }
        path();
        g.strokeStyle = col;
        g.lineWidth = options.cvdWidth;
        g.lineJoin = 'round';
        g.stroke();
        g.lineWidth = 1;
      });
    }
    for (const [x1, v1, x2, v2] of splits) {
      seg(
        g,
        palette.cvdSplit,
        [
          [x1, Y(v1)],
          [x2, Y(v2)],
        ],
        1.8,
      );
      for (const [x, v] of [
        [x1, v1],
        [x2, v2],
      ]) {
        g.fillStyle = palette.cvdSplit;
        g.beginPath();
        g.arc(x, Y(v), 2.6, 0, 7);
        g.fill();
      }
    }
    if (ahead && end[0] < pw)
      seg(
        g,
        end[1] >= 0 ? palette.cvdUp : palette.cvdDown,
        [
          [end[0], Y(end[1])],
          [pw, Y(end[1])],
        ],
        options.cvdWidth,
        [8, 6],
      );
  });
  const col = end[1] >= 0 ? palette.cvdUp : palette.cvdDown,
    y = clamp(Y(end[1]), y0 + 9, y0 + h - 9);
  font(g, 11, 600);
  rect(g, palette.bg, 0.8, 4, y0 + 4, g.measureText('CVD').width + 8, 16);
  text(g, 'CVD', 8, y0 + 12, palette.dim);
  font(g, 11);
  clip(g, ax, y0, W - ax, h, () => {
    for (let v = Math.ceil(a / every) * every; v <= b; v += every) {
      const q = Y(v);
      if (Math.abs(q - y) > 13 && q > y0 + 6 && q < y0 + h - 5) text(g, short(v), ax + 8, q, palette.dim);
    }
    rect(g, col, 1, ax, y - 9, AXIS, 18);
    font(g, 12, 600);
    text(g, signed(end[1]), ax + 8, y, ink(col));
  });
}
