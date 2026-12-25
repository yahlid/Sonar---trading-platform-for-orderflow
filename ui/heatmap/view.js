/* The heatmap view.
   Everything about one picture is in v: where its parts are, how time and prices become pixels, and the order book in slices of time. */

import { bestLines } from './best.js';
import { bubbles, drawBubble, inLook } from './bubbles.js';
import { sheet } from './colors.js';
import { tradedColumn, waitingColumn } from './columns.js';
import { paintHeat } from './paint.js';
import { flowPane } from './pane.js';
import { drawFilter } from './size-filter.js';
import { sliceRange, strength } from './slices.js';
import { flowVwap } from './vwap.js';
import { drawAbsorbed } from '../chart/absorption.js';
import { crossLabels, crossLines, heldAt } from '../chart/crosshair.js';
import { drawEvents, placeEvents } from '../chart/order-events.js';
import { drawLevels, drawNews, newsLine } from '../chart/overlays.js';
import { cvdPane } from '../chart/panes/cvd.js';
import { AXIS, priceMarks, priceScale } from '../chart/scale.js';
import { drawSplits, splitLines } from '../chart/splits.js';
import { legend, note, watermark } from '../chart/status-line.js';
import { gridLines } from '../chart/time-axis.js';
import { clip, fit, font, rect, seg, spot, styled, text, upright } from '../common/canvas.js';
import { fmt, short } from '../common/format.js';
import { clamp, seek } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { countFrom, deltaTo } from '../market/cvd.js';
import { market } from '../market/data.js';
import { keyLevels } from '../market/levels.js';
import { LENGTHS, bookNow, current } from '../market/order-book.js';
import { chart, leastOf, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { DAY, fullStart } from '../time/session.js';
import { TIME, clock, nowMs } from '../time/zones.js';

export const drawFlow = () => inLook(options.look, flowView);

function flowView() {
  const [g, W, H] = fit(chart.cv);
  rect(g, palette.bg, 1, 0, 0, W, H);
  if (!chart.last) return note(g, 'Waiting for trades…', W, H);
  const v = { g, W, H, ...placeParts(W, H), live: chart.end === null };
  placePrices(v);
  placeTime(v);
  sliceBook(v);
  clip(g, 0, 0, v.pw, v.ph, () => drawPlot(v));
  drawColumns(v);
  drawPanes(v);
  seg(g, palette.edge, [
    [0, v.ph + 0.5],
    [W, v.ph + 0.5],
  ]);
  priceScale(g, v.Y, v.lo, v.hi, v.h, v.ax, v.ph, v.ph);
  drawTimes(v);
  drawFilter();
  drawPointer(v);
}

/* ---- where everything goes ---- */

/* pw and ph: the heatmap itself. ax: where the prices stand. side: where the two columns begin. edge: where now is. */
function placeParts(W, H) {
  const band = Math.min(110, H * 0.16),
    within = options.paneIn && options.pane !== 'none', // the volume stands inside the heatmap
    volH = options.pane === 'none' || within ? 0 : band,
    cvdH = options.cvd ? Math.min(H * 0.4, band * options.cvdSize) : 0,
    roomy = W > 560,
    waitW = options.waiting && roomy ? Math.min(92, W * 0.1) : 0,
    tradeW = options.traded && roomy ? Math.min(82, W * 0.09) : 0,
    pw = W - AXIS - waitW - tradeW,
    ph = H - TIME - volH - cvdH,
    outer = options.look === 'deep'; // DeepCharts has its prices on the outside
  chart.pw = pw;
  chart.edge = pw - (options.extend ? Math.min(110, pw * 0.12) : 14);
  return {
    ...{ pw, ph, volH, cvdH, waitW, tradeW, outer },
    inH: within ? band * 0.8 : 0,
    ax: outer ? W - AXIS : pw,
    side: outer ? pw : pw + AXIS,
    edge: chart.edge,
  };
}

/* The highest and lowest traded price between two moments. */
function rangeOf(from, to, low = Infinity, high = -Infinity) {
  for (let k = seek(chart.trades, from); k < chart.trades.length && chart.trades[k][0] <= to; k++) {
    const p = chart.trades[k][1];
    if (p < low) low = p;
    if (p > high) high = p;
  }
  return { low, high };
}

function fitView({ ph, edge, live }) {
  const z = chart.z.flow,
    last = chart.last[1];
  if (chart.refit) {
    z.w = 1.6;
    chart.ahead = 0;
  }
  const from = (chart.end ?? nowMs()) - (edge / z.w) * 1000,
    { low, high } = live ? rangeOf(from, Infinity, last, last) : rangeOf(from, chart.end);
  if (high >= low) {
    z.h = clamp((ph * 0.55) / (high - low + 1), 0.3, 14);
    chart.mid = (low + high) / 2;
  }
  chart.refit = chart.fitPrice = chart.glide = false;
}

/* Slides back to the price instead of jumping. */
function follow(half) {
  const d = chart.last[1] - chart.mid;
  if (Math.abs(d) > half * 3) chart.mid = chart.last[1];
  else if (Math.abs(d) > half * 0.72) chart.glide = true;
  if (!chart.glide) return;
  chart.mid += d * 0.1;
  chart.dirty = true;
  if (Math.abs(d) < half * 0.1) chart.glide = false;
}

function placePrices(v) {
  if (chart.refit || chart.fitPrice) fitView(v);
  const h = chart.z.flow.h,
    middle = v.ph / 2,
    half = middle / h;
  chart.plotMid = middle;
  if (chart.mid === null) chart.mid = chart.last[1];
  if (chart.auto && v.live) follow(half);
  Object.assign(v, {
    h,
    Y: p => middle - (p - chart.mid) * h,
    P: y => chart.mid + (middle - y) / h,
    lo: Math.floor(chart.mid - half) - 1,
    hi: Math.ceil(chart.mid + half) + 1,
  });
}

function placeTime(v) {
  const { pw, edge, live } = v,
    w = chart.z.flow.w, // pixels per second
    // between updates the picture keeps moving at an even pace, up to a quarter second
    smooth = live && w >= 8 && current() && market.ms && market.pace;
  if (smooth) chart.dirty = true;
  const on = smooth ? Math.min(250, performance.now() - market.at) * market.pace : 0,
    end = chart.end ?? nowMs() + chart.ahead + on,
    T = x => end + ((x - edge) / w) * 1000,
    t1 = T(pw);
  Object.assign(v, { w, end, T, t0: T(0), t1, stop: Math.min(t1, nowMs()), X: ms => edge + ((ms - end) / 1000) * w });
}

/* cols: the order book in slices of ms each, the first one is number `first`. now: how far the picture is recorded.
   fresh: the book of this moment is known. */
function sliceBook(v) {
  const { t0, t1, w, end, X } = v,
    ms = LENGTHS.find(n => (n / 1000) * w >= 0.99) || LENGTHS.at(-1),
    first = Math.floor(Math.max(t0, market.book[0]?.t ?? t1) / ms),
    last = Math.floor(Math.min(t1, market.ms) / ms),
    cols = [];
  if (last >= first) {
    const cache = sliceRange(ms, first, last);
    for (let i = first; i <= last; i++) cols.push(cache.get(i));
  }
  Object.assign(v, {
    ...{ ms, first, last, cols },
    now: X(Math.max(end, market.ms)),
    fresh: v.live && market.depth.size && current(),
    dots: options.show === 'none' ? [] : bubbles(t0 - 3e4 / w, v.stop, w, v.h),
    news: null, // the event under the pointer
    mark: null, // the order event or absorption under the pointer
  });
}

/* The book at a moment: a slice, or how it is right now. */
const bookAt = (v, t) => (t > market.ms ? v.fresh && bookNow() : v.cols[Math.floor(t / v.ms) - v.first]);

/* ---- the heatmap, from back to front ---- */
function drawPlot(v) {
  const { g, pw, ph, X, Y, t0, stop } = v;
  g.imageSmoothingEnabled = false;
  drawHeat(v);
  drawBackground(v);
  if (v.inH) flowPane(v, ph - v.inH, v.inH);
  if (options.flowLevels && options.lvVwap) flowVwap(v);
  const names = options.flowLevels && drawLevels(g, keyLevels(true), Y, pw, ph, false);
  if (options.best !== 'none') bestLines(v);
  drawDots(v);
  drawNow(v);
  const taken = [],
    marks = options.marks ? placeEvents(g, X, Y, t0, stop, pw, ph, taken) : [];
  drawSplits(g, X, Y, t0, pw, taken);
  const held = options.absorb && drawAbsorbed(g, e => [X(e.t), Y(e.p)], Y, t0, stop, pw, ph, taken, X);
  v.mark = drawEvents(g, marks, X) || held;
  if (names) names(taken);
  addSpots(v, marks);
  v.news = drawNews(g, X, pw, ph);
  const bar = chart.frame.kind === 'time' ? (chart.frame.n / 1000) * v.w : 0;
  chart.geo = { pw, ph, ax: v.ax, X, T: v.T, Y, P: v.P, h: v.h, w: bar };
  drawDrawings(g);
  drawShared(g);
  const { low, high } = options.hlTag || options.hlLine ? rangeOf(t0, v.t1) : {};
  priceMarks(g, Y, pw, ph, high, low);
}

function drawHeat({ g, cols, first, last, ms, X, Y, lo, hi, h, now, pw, ph, fresh }) {
  const paint = (list, x, w) => {
      const m = paintHeat(list, lo, hi, h, options.look);
      g.drawImage(sheet, 0, 0, m.w, m.rows, x, m.y(Y), w, m.h * h);
    },
    end = X((last + 1) * ms);
  if (cols.length) {
    const x = X(first * ms);
    paint(cols, x, Math.min(end, now) > x ? end - x : 0);
    if (end > now) rect(g, palette.bg, 1, now, 0, pw, ph);
  }
  // from the last recorded moment on: the book as it is now, carried to the right edge if wanted
  const seam = Math.floor(Math.min(now, end)),
    reach = options.extend ? pw : now;
  if (fresh && seam < reach) paint([bookNow()], seam, reach - seam);
}

function drawBackground(v) {
  const { g, pw, ph, t0, t1, X } = v;
  if (options.breaks) {
    const xs = [];
    for (let t = fullStart(t0) + DAY; t < t1; t = fullStart(t + DAY / 2) + DAY) xs.push(X(t));
    upright(g, xs, ph, palette.breaks, options.breaksW, options.breaksD);
  }
  watermark(g, pw, ph);
  if (options.flowGrid) GRIDS[options.look](v);
}

/* Every style has its own grid. */
const GRIDS = {
  bookmap({ g, ph, t0, end, X, w }) {
    const every = timeStep(w);
    g.globalAlpha = 0.45;
    for (let t = Math.ceil(t0 / every) * every; t < end; t += every) {
      const line = [
        [X(t), 0],
        [X(t), ph],
      ];
      seg(g, palette.line, line, 1, [2, 4]);
    }
    g.globalAlpha = 1;
  },
  atas({ g, pw, Y, lo, hi, h }) {
    if (h >= 7) for (let p = lo; p <= hi; p++) rect(g, palette.line, 0.3, 0, Math.round(Y(p - 0.5)), pw, 1);
  },
  deep({ g, pw, Y, lo, hi, h }) {
    g.globalAlpha = 0.4;
    gridLines(g, Y, lo, hi, h, pw, true);
    g.globalAlpha = 1;
  },
  mine: v => GRIDS.deep(v),
};

function drawDots({ g, dots, X, Y, lo, hi }) {
  for (const b of dots) {
    b.x = X(b.t);
    b.y = Y(b.p);
    if (b.p >= lo - 2 && b.p <= hi + 2 && b.x > -30) drawBubble(g, b, b.x, b.y);
  }
}

/* An upright line at this moment, when the book is carried on to its right. */
function drawNow({ g, live, now, pw, ph }) {
  if (!options.extend || !live || now >= pw) return;
  const x = Math.round(now) + 0.5;
  g.globalAlpha = 0.6;
  seg(g, palette.line, [
    [x, 0],
    [x, ph],
  ]);
  g.globalAlpha = 1;
}

/* What opens its settings with a double-click. */
function addSpots(v, marks) {
  const { dots, pw, ph, now, Y } = v,
    least = Math.max(leastOf('orders'), strength()[0], 1);
  spot('dots', 0, (x, y) => dots.some(b => Math.hypot(b.x - x, b.y - y) <= Math.max(4, b.r)));
  spot('marks', 0, (x, y) => marks.some(m => x >= m.l - 1 && x <= m.l + m.w + 1 && Math.abs(y - m.y) <= m.h / 2 + 1));
  if (options.best !== 'none')
    spot('best', 1, (x, y) => {
      const s = x >= now ? market : bookAt(v, v.T(x));
      return !!s && [s.bid, s.ask].some(p => p !== null && p !== undefined && Math.abs(Y(p) - y) < 5);
    });
  spot('orders', 5, (x, y) => {
    const s = x <= pw && y <= ph && bookAt(v, v.T(x));
    return !!s?.v && Math.abs(s.v[Math.round(v.P(y)) - s.lo] || 0) >= least;
  });
}

/* ---- around the heatmap ---- */

/* Waiting and traded contracts face each other. */
function drawColumns(v) {
  const { pw, ph, ax } = v;
  if (v.waitW) waitingColumn(v, v.side + v.tradeW, v.waitW);
  if (v.tradeW) tradedColumn(v, v.side, v.tradeW);
  spot('orders', 6, (x, y) => y < ph && x > pw && (x < ax || x > ax + AXIS));
}

function drawPanes(v) {
  const { pw, ph, volH, cvdH, inH } = v,
    add = (id, y, h) => {
      chart.panes.push({ id, y, h });
      spot(id, 6, (_, py) => py >= y && py < y + h);
    };
  if (inH) spot('best', 5.5, (x, y) => x < pw && y > ph - inH && y < ph);
  if (volH) {
    add('best', ph, volH);
    flowPane(v, ph, volH);
  }
  if (cvdH) {
    add('cvd', ph + volH, cvdH);
    drawCvd(v, ph + volH);
  }
}

function drawCvd(v, y0) {
  const { t0, stop, X, T } = v,
    pts = [];
  for (let x = Math.max(0, X(Math.max(t0, chart.trades[0]?.[0] ?? t0))); ; x += 2) {
    const t = Math.min(stop, T(x)),
      start = countFrom(t, t0);
    pts.push([Math.min(x, X(stop)), deltaTo(t + 1) - deltaTo(start), start]);
    if (t >= stop) break;
  }
  const beside = v.waitW + v.tradeW; // under the two columns nothing else is drawn
  cvdPane({ ...v, y0, h: v.cvdH }, pts, v.live && current(), splitLines(X, t0), beside ? [v.side, beside] : null);
}

const timeStep = w => ([5, 10, 15, 30, 60, 120, 300, 600, 1800].find(n => n * w >= 90) || 3600) * 1000;

function drawTimes({ g, H, pw, w, t0, t1, X }) {
  const every = timeStep(w);
  font(g, options.axisNum);
  for (let t = Math.ceil(t0 / every) * every; t < t1; t += every)
    if (X(t) > 30 && X(t) < pw - 25) text(g, clock(t, every < 6e4), X(t), H - TIME / 2, palette.dim, 'center');
}

/* ---- under the pointer ---- */
const aboutBubble = b => [
  `${short(b.n)} traded`,
  `${short(b.buy)} bought, ${short(b.sell)} sold`,
  `around ${fmt(Math.round(b.p))}`,
  clock(b.t0, true) + (b.t1 - b.t0 > 1000 ? '–' + clock(b.t1, true) : ''),
];

/* How many contracts wait at a price, in the color of their side. */
function aboutBook(book, p) {
  const n = book?.v?.[p - book.lo];
  if (n) return [`${Math.abs(n)} waiting to ${n < 0 ? 'buy' : 'sell'}`, n < 0 ? palette.bestBid : palette.bestAsk];
  return book?.v ? 'nothing waiting' : 'not recorded';
}

function drawPointer(v) {
  const { g, W, H, pw, ph, ax } = v,
    m = chart.mouse;
  if (!m || (m.x >= ax && m.x < ax + AXIS) || m.y >= ph) return legend(g, [], pw);
  const p = Math.round(v.P(m.y)),
    t = v.T(m.x),
    held = heldAt === null ? m.x : v.X(heldAt),
    x = held >= 0 && held < pw ? held : null;
  crossLines(g, x, m.y, ax, H - TIME);
  if (!v.outer) {
    const y = Math.round(m.y) + 0.5, // the line goes on across the columns
      line = [
        [ax + AXIS, y],
        [W, y],
      ];
    styled(g, palette.cross, line, options.crossW, options.crossD);
  }
  crossLabels(g, x, m.y, W, H, ax, p, x === null ? null : (heldAt ?? t), true);
  if (m.x >= pw) return legend(g, [], pw);
  const book = t > market.ms ? current() && bookNow() : bookAt(v, t),
    dot = v.dots.findLast(b => Math.hypot(b.x - m.x, b.y - m.y) <= Math.max(5, b.r)),
    more = v.news ? newsLine(v.news) : v.mark || (dot ? aboutBubble(dot) : null);
  legend(g, [[fmt(p), palette.text], aboutBook(book, p)], pw, more);
}
