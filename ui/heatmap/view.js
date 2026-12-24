/* The heatmap view. */

import { drawAbsorbed } from '../chart/absorption.js';
import { styled } from '../chart/candles.js';
import { crossLabels, crossLines, heldAt } from '../chart/crosshair.js';
import { drawEvents, placeEvents } from '../chart/order-events.js';
import { drawLevels, drawNews, newsLine } from '../chart/overlays.js';
import { cvdPane } from '../chart/panes.js';
import { AXIS, priceMarks, priceScale } from '../chart/scale.js';
import { drawSplits, splitLines } from '../chart/splits.js';
import { legend, note, watermark } from '../chart/status-line.js';
import { gridLines } from '../chart/time-axis.js';
import { clip, fit, font, onPath, rect, seg, spot, text, upright } from '../common/canvas.js';
import { fmt, short } from '../common/format.js';
import { clamp, seek } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { bubbles, drawBubble, inLook } from './bubbles.js';
import { sheet } from './colors.js';
import { bestLines, tradedColumn, waitingColumn } from './columns.js';
import { paintHeat } from './paint.js';
import { flowPane } from './pane.js';
import { drawFilter } from './size-filter.js';
import { sliceRange, strength } from './slices.js';
import { countFrom, deltaTo } from '../market/cvd.js';
import { market } from '../market/data.js';
import { keyLevels, vwapAt } from '../market/levels.js';
import { LENGTHS, bookNow, current } from '../market/order-book.js';
import { leastOf } from '../options.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { DAY, fullDay, fullStart } from '../time/session.js';
import { TIME, clock, nowMs } from '../time/zones.js';

export const drawFlow = () => inLook(options.look, flowView);

function flowView() {
  const [g, W, H] = fit(chart.cv),
    z = chart.z.flow,
    live = chart.end === null;
  chart.spots = [];
  chart.tags = [];
  chart.panes = [];
  rect(g, palette.bg, 1, 0, 0, W, H);
  if (!chart.last) return note(g, 'Waiting for trades…', W, H);
  const band = Math.min(110, H * 0.16),
    within = options.paneIn && options.pane !== 'none',
    volH = options.pane === 'none' || within ? 0 : band,
    cvdH = options.cvd ? Math.min(H * 0.4, band * options.cvdSize) : 0,
    roomy = W > 560,
    wideW = options.waiting && roomy ? Math.min(92, W * 0.1) : 0,
    wideT = options.traded && roomy ? Math.min(82, W * 0.09) : 0,
    pw = W - AXIS - wideW - wideT,
    ph = H - TIME - volH - cvdH;
  const outer = options.look === 'deep',
    ax = outer ? W - AXIS : pw,
    side = outer ? pw : pw + AXIS; // prices beside the heatmap and contracts to their right; DeepCharts has its prices on the outside
  const edge = pw - (options.extend ? Math.min(110, pw * 0.12) : 14);
  chart.pw = pw;
  chart.edge = edge;
  if (chart.refit) {
    z.w = 1.6;
    chart.ahead = 0;
  }
  if (chart.refit || chart.fitPrice) {
    // fit the price range of the visible time
    chart.refit = chart.fitPrice = false;
    const from = (chart.end ?? nowMs()) - (edge / z.w) * 1000,
      stop = chart.end ?? Infinity;
    let a = Infinity,
      b = -Infinity;
    if (chart.end === null) a = b = chart.last[1];
    for (let k = seek(chart.trades, from); k < chart.trades.length && chart.trades[k][0] <= stop; k++) {
      const p = chart.trades[k][1];
      if (p < a) a = p;
      if (p > b) b = p;
    }
    if (b >= a) {
      z.h = clamp((ph * 0.55) / (b - a + 1), 0.3, 14);
      chart.mid = (a + b) / 2;
    }
    chart.glide = false;
  }
  chart.plotMid = ph / 2;
  const half = ph / 2 / z.h;
  if (chart.mid === null) chart.mid = chart.last[1];
  if (chart.auto && live) {
    // slide back to the price instead of jumping
    const d = chart.last[1] - chart.mid;
    if (Math.abs(d) > half * 3) chart.mid = chart.last[1];
    else if (Math.abs(d) > half * 0.72) chart.glide = true;
    if (chart.glide) {
      chart.mid += d * 0.1;
      chart.dirty = true;
      if (Math.abs(d) < half * 0.1) chart.glide = false;
    }
  }
  const Y = p => ph / 2 - (p - chart.mid) * z.h,
    lo = Math.floor(chart.mid - half) - 1,
    hi = Math.ceil(chart.mid + half) + 1;
  // between updates the picture keeps moving at an even pace, up to a quarter second
  const smooth = live && z.w >= 8 && current() && market.ms && market.pace;
  if (smooth) chart.dirty = true;
  const end =
      chart.end ?? nowMs() + chart.ahead + (smooth ? Math.min(250, performance.now() - market.at) * market.pace : 0),
    X = ms => edge + ((ms - end) / 1000) * z.w,
    t0 = end - (edge / z.w) * 1000,
    t1 = end + ((pw - edge) / z.w) * 1000;
  const ms = LENGTHS.find(n => (n / 1000) * z.w >= 0.99) || LENGTHS[LENGTHS.length - 1],
    first = Math.floor(Math.max(t0, market.book[0]?.t ?? t1) / ms),
    last = Math.floor(Math.min(t1, market.ms) / ms),
    cols = [],
    now = X(Math.max(end, market.ms));
  if (last >= first) {
    const cache = sliceRange(ms, first, last);
    for (let i = first; i <= last; i++) cols.push(cache.get(i));
  }
  const fresh = live && market.depth.size && current(),
    seam = Math.floor(Math.min(now, X((last + 1) * ms))),
    dots = options.show === 'none' ? [] : bubbles(t0 - 3e4 / z.w, Math.min(t1, nowMs()), z.w, z.h);
  let hit, held, event;
  clip(g, 0, 0, pw, ph, () => {
    g.imageSmoothingEnabled = false;
    if (cols.length) {
      const m = paintHeat(cols, lo, hi, z.h, options.look),
        x0 = X(first * ms);
      g.drawImage(
        sheet,
        0,
        0,
        m.w,
        m.rows,
        x0,
        m.y(Y),
        Math.min(X((last + 1) * ms), now) - x0 > 0 ? X((last + 1) * ms) - x0 : 0,
        m.h * z.h,
      );
      if (X((last + 1) * ms) > now) rect(g, palette.bg, 1, now, 0, pw, ph);
    }
    // from the last recorded moment on: the book as it is now, carried to the right edge if wanted
    const reach = options.extend ? pw : now;
    if (fresh && seam < reach) {
      const m = paintHeat([bookNow()], lo, hi, z.h, options.look);
      g.drawImage(sheet, 0, 0, 1, m.rows, seam, m.y(Y), reach - seam, m.h * z.h);
    }
    if (options.breaks) {
      const xs = [];
      for (let t = fullStart(t0) + DAY; t < t1; t = fullStart(t + DAY / 2) + DAY) xs.push(X(t));
      upright(g, xs, ph, palette.breaks, options.breaksW, options.breaksD);
    }
    watermark(g, pw, ph);
    if (options.flowGrid) {
      if (options.look === 'atas' && z.h >= 7)
        for (let p = lo; p <= hi; p++) rect(g, palette.line, 0.3, 0, Math.round(Y(p - 0.5)), pw, 1);
      else if (options.look === 'mine' || options.look === 'deep') {
        g.globalAlpha = 0.4;
        gridLines(g, Y, lo, hi, z.h, pw, true);
        g.globalAlpha = 1;
      }
      if (options.look === 'bookmap') {
        const every = timeStep(z.w);
        g.globalAlpha = 0.45;
        for (let t = Math.ceil(t0 / every) * every; t < end; t += every)
          seg(
            g,
            palette.line,
            [
              [X(t), 0],
              [X(t), ph],
            ],
            1,
            [2, 4],
          );
        g.globalAlpha = 1;
      }
    }
    if (within) flowPane(g, ph - band * 0.8, band * 0.8, pw, ax, W, t0, Math.min(t1, nowMs()), X, z.w);
    let names = null;
    if (options.flowLevels) {
      if (options.lvVwap) flowVwap(g, X, Y, t0, Math.min(t1, nowMs()), pw, z.w);
      names = drawLevels(g, keyLevels(true), Y, pw, ph, false);
    }
    if (options.best !== 'none') bestLines(g, cols, first, ms, X, Y, now, pw, z.w, fresh);
    for (const b of dots) {
      b.x = X(b.t);
      b.y = Y(b.p);
      if (b.p >= lo - 2 && b.p <= hi + 2 && b.x > -30) drawBubble(g, b, b.x, b.y);
    }
    spot('dots', 0, (x, y) => dots.some(b => Math.hypot(b.x - x, b.y - y) <= Math.max(4, b.r)));
    if (options.best !== 'none')
      spot('best', 1, (x, y) => {
        const s = x >= now ? market : cols[Math.floor((end + ((x - edge) / z.w) * 1000) / ms) - first];
        return !!s && [s.bid, s.ask].some(p => p !== null && p !== undefined && Math.abs(Y(p) - y) < 5);
      });
    if (options.extend && live && now < pw) {
      g.globalAlpha = 0.6;
      seg(g, palette.line, [
        [Math.round(now) + 0.5, 0],
        [Math.round(now) + 0.5, ph],
      ]);
      g.globalAlpha = 1;
    }
    const taken = [],
      marks = options.marks ? placeEvents(g, X, Y, t0, Math.min(t1, nowMs()), pw, ph, taken) : [];
    drawSplits(g, X, Y, t0, pw, taken);
    if (options.absorb) held = drawAbsorbed(g, e => [X(e.t), Y(e.p)], Y, t0, Math.min(t1, nowMs()), pw, ph, taken, X);
    event = drawEvents(g, marks, X);
    spot('marks', 0, (x, y) => marks.some(m => x >= m.l - 1 && x <= m.l + m.w + 1 && Math.abs(y - m.y) <= m.h / 2 + 1));
    names?.(taken);
    {
      const least = Math.max(leastOf('orders'), strength()[0], 1);
      spot('orders', 5, (x, y) => {
        const p = Math.round(chart.mid + (ph / 2 - y) / z.h),
          t = end + ((x - edge) / z.w) * 1000,
          s = x > pw || y > ph ? null : t > market.ms ? fresh && bookNow() : cols[Math.floor(t / ms) - first];
        return !!s?.v && Math.abs(s.v[p - s.lo] || 0) >= least;
      });
    }
    hit = drawNews(g, X, pw, ph);
    chart.geo = {
      pw,
      ph,
      ax,
      X,
      T: x => end + ((x - edge) / z.w) * 1000,
      Y,
      P: y => chart.mid + (ph / 2 - y) / z.h,
      h: z.h,
      w: chart.frame.kind === 'time' ? (chart.frame.n / 1000) * z.w : 0,
    };
    drawDrawings(g);
    drawShared(g);
    let high, low;
    if (options.hlTag || options.hlLine) {
      high = -Infinity;
      low = Infinity;
      for (let k = seek(chart.trades, t0); k < chart.trades.length && chart.trades[k][0] <= t1; k++) {
        const p = chart.trades[k][1];
        if (p > high) high = p;
        if (p < low) low = p;
      }
    }
    priceMarks(g, Y, pw, ph, high, low);
  });
  if (wideW) waitingColumn(g, side + wideT, wideW, Y, lo, hi, z.h, ph); // the two columns face each other
  if (wideT) tradedColumn(g, side, wideT, t0, Math.min(t1, nowMs()), Y, lo, hi, z.h, ph);
  spot('orders', 6, (x, y) => y < ph && x > pw && (x < ax || x > ax + AXIS));
  if (volH) spot('best', 6, (x, y) => y >= ph && y < ph + volH);
  if (cvdH) spot('cvd', 6, (x, y) => y >= ph + volH && y < ph + volH + cvdH);
  if (within) spot('best', 5.5, (x, y) => x < pw && y > ph - band * 0.8 && y < ph);
  if (volH) chart.panes.push({ id: 'best', y: ph, h: volH });
  if (cvdH) chart.panes.push({ id: 'cvd', y: ph + volH, h: cvdH });
  if (volH) flowPane(g, ph, volH, pw, ax, W, t0, Math.min(t1, nowMs()), X, z.w);
  if (cvdH) {
    const pts = [],
      stop = Math.min(t1, nowMs()),
      left = Math.max(t0, chart.trades[0]?.[0] ?? t0);
    for (let x = Math.max(0, X(left)); ; x += 2) {
      const t = Math.min(stop, end + ((x - edge) / z.w) * 1000),
        s = countFrom(t, t0);
      pts.push([Math.min(x, X(stop)), deltaTo(t + 1) - deltaTo(s), s]);
      if (t >= stop) break;
    }
    cvdPane(g, pts, ph + volH, cvdH, pw, ax, W, live && current(), splitLines(X, t0));
  }
  seg(g, palette.edge, [
    [0, ph + 0.5],
    [W, ph + 0.5],
  ]);
  priceScale(g, Y, lo, hi, z.h, ax, ph, ph);
  const te = timeStep(z.w);
  font(g, options.axisNum);
  for (let t = Math.ceil(t0 / te) * te; t < t1; t += te)
    if (X(t) > 30 && X(t) < pw - 25) text(g, clock(t, te < 6e4), X(t), H - TIME / 2, palette.dim, 'center');
  drawFilter();
  const m = chart.mouse;
  if (m && (m.x < ax || m.x >= ax + AXIS) && m.y < ph) {
    const p = Math.round(chart.mid + (ph / 2 - m.y) / z.h),
      t = end + ((m.x - edge) / z.w) * 1000,
      b = [...dots].reverse().find(q => Math.hypot(q.x - m.x, q.y - m.y) <= Math.max(5, q.r));
    const mx = heldAt === null ? m.x : X(heldAt),
      over = mx >= 0 && mx < pw;
    crossLines(g, over ? mx : null, m.y, ax, H - TIME);
    if (!outer)
      styled(
        g,
        palette.cross,
        [
          [ax + AXIS, Math.round(m.y) + 0.5],
          [W, Math.round(m.y) + 0.5],
        ],
        options.crossW,
        options.crossD,
      );
    crossLabels(g, over ? mx : null, m.y, W, H, ax, p, over ? (heldAt ?? t) : null, true);
    if (m.x >= pw) return legend(g, [], pw);
    const s = t > market.ms ? current() && bookNow() : cols[Math.floor(t / ms) - first],
      q = s?.v?.[p - s.lo];
    legend(
      g,
      [
        [`${fmt(p)}`, palette.text],
        q
          ? [`${Math.abs(q)} waiting to ${q < 0 ? 'buy' : 'sell'}`, q < 0 ? palette.bestBid : palette.bestAsk]
          : s?.v
            ? 'nothing waiting'
            : 'not recorded',
      ],
      pw,
      hit
        ? newsLine(hit)
        : event || held
          ? event || held
          : b
            ? [
                `${short(b.n)} traded`,
                `${short(b.buy)} bought, ${short(b.sell)} sold`,
                `around ${fmt(Math.round(b.p))}`,
                clock(b.t0, true) + (b.t1 - b.t0 > 1000 ? '–' + clock(b.t1, true) : ''),
              ]
            : null,
    );
  } else legend(g, [], pw);
}

/* VWAP as it was at each moment, and from now on where it is. It starts again at 18:00 New York time. */
function flowVwap(g, X, Y, t0, stop, pw, pxSec) {
  const from = Math.max(t0, market.trades[0]?.[0] ?? stop),
    step = (3 / pxSec) * 1000;
  if (from >= stop) return;
  let part = [],
    day = fullDay(from);
  const parts = [part];
  for (let t = from; ; t = Math.min(stop, t + step)) {
    const d = fullDay(t),
      v = vwapAt(t);
    if (d !== day) {
      day = d;
      parts.push((part = []));
    }
    if (v !== null) part.push([X(t), Y(v)]);
    if (t >= stop) break;
  }
  for (const p of parts)
    if (p.length > 1) {
      seg(g, palette.vwap, p, 1.6);
      spot('levels', 1, (x, y) => onPath(p, x, y));
    }
  const e = part[part.length - 1];
  if (e && e[0] < pw) seg(g, palette.vwap, [e, [pw, e[1]]], 1.2, [7, 4]);
}

const timeStep = pxSec => ([5, 10, 15, 30, 60, 120, 300, 600, 1800].find(n => n * pxSec >= 90) || 3600) * 1000;
