/* The chart with bars that open into a footprint when you zoom in.
   Everything about one picture is in v: where it is, which bars it shows, and how bars and prices become pixels. */

import { drawAbsorbed } from './absorption.js';
import { drawCandle } from './candles.js';
import { crossLabels, crossLines, heldX } from './crosshair.js';
import { drawFoot } from './footprint.js';
import { drawBigs, drawLevels, drawMarks, drawNews, drawVwap, newsLine, plotSeries } from './overlays.js';
import { drawPane } from './panes.js';
import { chartProfile } from './profile/of-chart.js';
import { AXIS, fitPrices, priceMarks, priceScale } from './scale.js';
import { drawSplits } from './splits.js';
import { barLegend, indicatorTags, note, watermark } from './status-line.js';
import { gridLines, timeLeft, timeLine, timeMarks } from './time-axis.js';
import { drawSingles, drawZones } from './zones.js';
import { clip, fit, font, seg, spot, text, upright } from '../common/canvas.js';
import { clamp, nice } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { heatBehindBars } from '../heatmap/paint.js';
import { barAt, momentAt } from '../market/bars.js';
import { market } from '../market/data.js';
import { flowOf, settle } from '../market/footprint.js';
import { keyLevels } from '../market/levels.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { shown } from '../time/session.js';
import { TIME, nowMs } from '../time/zones.js';

export function drawBars() {
  const [g, W, H] = fit(chart.cv);
  if (!chart.bars.length) return note(g, 'Waiting for trades…', W, H);
  settle();
  const v = placeBars(g, W, H);
  clip(g, 0, 0, v.pw, v.ph, () => drawPlot(v));
  drawPanes(v);
  priceScale(g, v.Y, v.lo, v.hi, v.h, v.pw, v.ph, H - TIME);
  timeLine(g, W, H);
  font(g, options.axisNum);
  for (const m of v.marks) text(g, m.s, m.x, H - TIME / 2, m.day ? palette.text : palette.dim, 'center');
  drawPointer(v);
}

/* ---- where everything goes ---- */

/* The parts below the chart and their heights: each its own share of a room that never takes more than half. */
function panesOf(H) {
  const below = chart.inds.filter(x => x.on && x.out && x.out.pane === 'below'),
    list = [...options.paneOrder.split(',').filter(k => options[k]), ...below],
    size = { volume: options.volSize, delta: options.deltaSize, cvd: options.cvdSize, stats: options.statSize },
    sizes = list.map(p => size[p] || 1),
    parts = sizes.reduce((a, b) => a + b, 0),
    unit = parts ? Math.min(92, ((H - TIME) * 0.5) / list.length, ((H - TIME) * 0.65) / parts) : 0;
  return { panes: list.map((id, k) => ({ id, h: unit * sizes[k] })), below: unit * parts };
}

/* The highest and lowest price of some bars. */
function rangeOf(bars, from, to) {
  let low = Infinity,
    high = -Infinity;
  for (let i = from; i <= to; i++) {
    low = Math.min(low, bars[i].l);
    high = Math.max(high, bars[i].h);
  }
  return { low, high };
}

/* Any moment as a place on the screen, also inside a bar or just ahead of the last one. Null when it is left of the picture. */
function placeOfTime({ bars, from, to, lastI, timed, X, w }, ms) {
  let a = from,
    b = to + 1;
  while (a < b) {
    const m = (a + b) >> 1;
    bars[m].t <= ms ? (a = m + 1) : (b = m);
  }
  const i = a - 1;
  if (i < from) return null;
  const len = timed ? chart.frame.n : (i < lastI ? bars[i + 1].t : Math.max(nowMs(), bars[i].t + 1)) - bars[i].t,
    f = (ms - bars[i].t) / (len || 1);
  return X(i) + (i === lastI && timed ? f : Math.min(1, f)) * w;
}

function placeBars(g, W, H) {
  const z = chart.z.bars,
    bars = chart.bars,
    { panes, below } = panesOf(H),
    pw = W - AXIS,
    ph = H - TIME - below,
    lastI = bars.length - 1;
  chart.pw = pw;
  if (chart.refit) {
    chart.refit = false;
    z.w = 11;
    chart.off = options.padRight;
  }
  chart.off = clamp(chart.off, 2 - lastI, Math.max(0, pw / z.w - 2));
  const X = i => pw - (lastI - i + 1 + chart.off) * z.w,
    from = clamp(Math.floor(lastI + 1 + chart.off - pw / z.w), 0, lastI),
    to = clamp(Math.ceil(lastI + chart.off), from, lastI),
    { low, high } = rangeOf(bars, from, to);
  if (options.lockRatio) z.h = clamp((chart.tick * z.w) / options.ratioN, 0.002, 60);
  if (chart.auto || chart.mid === null) fitPrices(z, low, high, ph); // the price scale fits the bars on screen, until you move it yourself
  chart.plotMid = ph / 2;
  const half = ph / 2 / z.h,
    timed = chart.frame.kind === 'time',
    wide = options.footprint && z.w >= options.footOpen,
    grp = wide && !options.rows ? nice((options.footSize + 3) / z.h) : chart.group,
    rowPx = z.h * grp,
    foot = wide && rowPx >= 11,
    v = { g, W, H, pw, ph, bars, lastI, from, to, low, high, X, timed, panes, grp, rowPx, foot, w: z.w, h: z.h };
  return Object.assign(v, {
    Y: p => ph / 2 - (p - chart.mid) * z.h,
    P: y => chart.mid + (ph / 2 - y) / z.h,
    lo: Math.floor(chart.mid - half) - 1,
    hi: Math.ceil(chart.mid + half) + 1,
    xAt: ms => placeOfTime(v, ms),
    centre: i => X(i) + (foot ? 6 : z.w / 2),
    t0: bars[from].t,
    t1: to === lastI ? Infinity : bars[to].end,
    short: !timed || chart.frame.n < 6e4,
    marks: timeMarks(from, to, X, z.w, !timed || chart.frame.n < 6e4),
    news: null, // the event under the pointer
    held: null, // the absorption under the pointer
  });
}

/* ---- the plot, from back to front ---- */
function drawPlot(v) {
  const { g, pw, ph, from, to, X, Y, w, t0, t1, xAt } = v;
  drawBackground(v);
  if (options.profile) chartProfile(g, from, to, X, Y, v.h, pw);
  if (options.singles) drawSingles(v);
  drawZones(v);
  const levelNames = options.levels && drawLevels(g, keyLevels(false), Y, pw, ph, true);
  drawCandles(v);
  if (options.vwap) drawVwap(g, from, to, i => X(i) + w / 2, Y);
  const taken = [],
    numbers = options.big && drawBigs(g, xAt, Y, t0, t1, v.foot, taken, pw);
  drawSplits(g, ms => onBar(v, ms), Y, t0, pw, taken);
  if (options.absorb) v.held = drawAbsorption(v, taken);
  if (numbers) numbers();
  for (const x of chart.inds) if (x.on && x.out) drawIndicator(v, x);
  if (levelNames) levelNames(taken);
  v.news = drawNews(g, xAt, pw, ph);
  chart.geo = {
    pw,
    ph,
    X: ms => X(barAt(ms)),
    T: x => momentAt((x - X(0)) / w),
    Y,
    P: v.P,
    h: v.h,
    w,
  };
  drawDrawings(g);
  drawShared(g);
  const left = v.timed && chart.frame.n > 1000 ? v.bars[v.lastI].t + chart.frame.n - nowMs() : 0;
  indicatorTags(Y);
  priceMarks(g, Y, pw, ph, v.high, v.low, options.countdown && left > 0 ? [timeLeft(left)] : []);
}

function drawBackground(v) {
  const { g, pw, ph, from, to, X, Y, bars, lo, hi } = v;
  watermark(g, pw, ph);
  if (options.heat) heatBehindBars(g, v.t0, Math.min(v.t1, market.ms), pw, v.xAt, Y, lo, hi);
  const lines = (xs, color, width, dash) => upright(g, xs, ph, color, width, dash);
  if (options.gridV)
    lines(
      v.marks.map(m => m.x),
      palette.gridV,
      options.gridVW,
      options.gridVD,
    );
  gridLines(g, Y, lo, hi, v.h, pw);
  if (!options.breaks) return;
  const xs = [];
  for (let i = Math.max(1, from); i <= to; i++) if (bars[i].day !== bars[i - 1].day) xs.push(X(i));
  lines(xs, palette.breaks, options.breaksW, options.breaksD);
}

function drawCandles(v) {
  const { g, bars, from, to, X, Y, w, foot, pw, lo, hi, grp, rowPx } = v,
    cw = foot ? 5 : Math.max(1, Math.min((w * options.barWide) / 100, (26 * options.barWide) / 66));
  for (let i = from; i <= to; i++) {
    const b = bars[i];
    drawCandle(g, b, v.centre(i), cw, Y, bars[i - 1]);
    if (foot && !b.mins) drawFoot(g, b, flowOf(b, i, grp), X(i), w, Y, rowPx, lo, hi, grp);
  }
  spot(foot ? 'foot' : 'bars', 3, (x, y) => {
    const i = Math.floor((x - X(0)) / w),
      b = bars[i];
    if (x > pw || !b || y < Y(b.h) - 3 || y > Y(b.l) + 3) return false;
    return foot || Math.abs(x - X(i) - w / 2) <= Math.max(3, cw / 2 + 1);
  });
  if (options.style !== 'line') return;
  const closes = Array.from({ length: to - from + 1 }, (_, k) => [v.centre(from + k), Y(bars[from + k].c)]);
  seg(g, palette.closeLine, closes, 1.7);
}

/* The middle of the bar that holds a moment, or null when it is not on screen. */
function onBar(v, ms) {
  const i = Math.floor(barAt(ms));
  return i < v.from || i > v.to ? null : v.centre(i);
}

function drawAbsorption(v, taken) {
  const { g, bars, from, to, X, Y } = v,
    at = e => {
      const i = Math.floor(barAt(e.t)),
        b = bars[i];
      if (!b || i < from || i > to || !shown(e.t)) return null;
      return [v.centre(i), e.side > 0 ? Math.max(Y(e.p), Y(b.l)) : Math.min(Y(e.p), Y(b.h)), i];
    };
  return drawAbsorbed(g, at, Y, v.t0, v.t1, v.pw, v.ph, taken, ms => X(barAt(ms)));
}

/* An indicator of your own: its lines on the chart, and its marks. */
function drawIndicator(v, x) {
  const { g, from, to, X, Y, w } = v,
    y = value => Y(value / chart.tick);
  if (x.out.pane === 'chart') {
    plotSeries(g, x, from, to, X, w, y);
    spot(x, 1, (px, py) => {
      const i = Math.floor((px - X(0)) / w),
        near = s => {
          const a = s.data[i - x.out.from],
            b = s.data[i + 1 - x.out.from] ?? a;
          return Number.isFinite(a) && py > Math.min(y(a), y(b)) - 5 && py < Math.max(y(a), y(b)) + 5;
        };
      return px <= v.pw && x.out?.series.some(near);
    });
  }
  drawMarks(g, x.out, from, to, i => X(i) + w / 2, Y);
}

/* ---- around the plot ---- */
function drawPanes(v) {
  let y = v.ph;
  for (const { id, h } of v.panes) {
    const y0 = y;
    y += h;
    chart.panes.push({ id, y: y0, h });
    drawPane({ ...v, y0, h }, id);
    spot(id, 6, (_, py) => py >= y0 && py < y0 + h);
  }
}

function drawPointer(v) {
  const { g, W, H, pw, ph, bars, X } = v,
    m = chart.mouse;
  if (!m || m.x >= pw || m.y >= H - TIME) return barLegend(g, v.lastI, pw);
  const x = heldX(m.x),
    y = m.y < ph ? m.y : null,
    i = Math.floor((x - X(0)) / v.w),
    b = bars[i],
    time = b ? b.t : v.timed ? momentAt(i) : null;
  crossLines(g, x, y, pw, H - TIME);
  crossLabels(g, x < 0 || x > pw ? null : x, y, W, H, pw, Math.round(v.P(m.y)), time, v.short);
  barLegend(g, b ? i : v.lastI, pw, v.news ? newsLine(v.news) : v.held);
}
