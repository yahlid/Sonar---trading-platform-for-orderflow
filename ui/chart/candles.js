/* Bars in the shapes you can choose. */

import { drawAbsorbed } from './absorption.js';
import { crossLabels, crossLines, heldX } from './crosshair.js';
import { drawFoot } from './footprint.js';
import { drawBigs, drawLevels, drawMarks, drawNews, drawVwap, newsLine, plotSeries } from './overlays.js';
import { drawPane } from './panes.js';
import { chartProfile } from './profile.js';
import { AXIS, fitPrices, priceMarks, priceScale } from './scale.js';
import { drawSplits } from './splits.js';
import { barLegend, indicatorTags, note, watermark } from './status-line.js';
import { gridLines, timeLeft, timeLine, timeMarks } from './time-axis.js';
import { boxed, clip, fit, font, rect, seg, spot, text, upright } from '../common/canvas.js';
import { tint } from '../common/colors.js';
import { clamp, nice } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { heatBehindBars } from '../heatmap/paint.js';
import { barAt, momentAt } from '../market/bars.js';
import { market } from '../market/data.js';
import { flowOf, settle } from '../market/footprint.js';
import { keyLevels } from '../market/levels.js';
import { openSingles, tpoGroup } from '../market/tpo.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { shown } from '../time/session.js';
import { TIME, nowMs } from '../time/zones.js';

/* ---- chart: candles that open into a footprint ---- */
export function drawBars() {
  const [g, W, H] = fit(chart.cv),
    z = chart.z.bars,
    bars = chart.bars;
  chart.spots = [];
  chart.tags = [];
  chart.panes = [];
  if (!bars.length) return note(g, 'Waiting for trades…', W, H);
  settle();
  const below = chart.inds.filter(x => x.on && x.out && x.out.pane === 'below');
  const panes = [...options.paneOrder.split(',').filter(k => options[k]), ...below];
  const sizes = panes.map(
      p =>
        ({ volume: options.volSize, delta: options.deltaSize, cvd: options.cvdSize, stats: options.statSize })[p] || 1,
    ),
    parts = sizes.reduce((a, b) => a + b, 0),
    unit = parts ? Math.min(92, ((H - TIME) * 0.5) / panes.length, ((H - TIME) * 0.65) / parts) : 0;
  const pw = W - AXIS,
    ph = H - TIME - unit * parts,
    lastI = bars.length - 1;
  chart.pw = pw;
  if (chart.refit) {
    chart.refit = false;
    z.w = 11;
    chart.off = options.padRight;
  }
  chart.off = clamp(chart.off, 2 - lastI, Math.max(0, pw / z.w - 2));
  const X = i => pw - (lastI - i + 1 + chart.off) * z.w;
  const from = clamp(Math.floor(lastI + 1 + chart.off - pw / z.w), 0, lastI),
    to = clamp(Math.ceil(lastI + chart.off), from, lastI);
  let low = Infinity,
    high = -Infinity;
  for (let i = from; i <= to; i++) {
    low = Math.min(low, bars[i].l);
    high = Math.max(high, bars[i].h);
  }
  if (options.lockRatio) z.h = clamp((chart.tick * z.w) / options.ratioN, 0.002, 60);
  if (chart.auto || chart.mid === null) fitPrices(z, low, high, ph); // the price scale fits the bars on screen, until you move it yourself
  chart.plotMid = ph / 2;
  const half = ph / 2 / z.h;
  const Y = p => ph / 2 - (p - chart.mid) * z.h,
    lo = Math.floor(chart.mid - half) - 1,
    hi = Math.ceil(chart.mid + half) + 1,
    timed = chart.frame.kind === 'time';
  const xAt = ms => {
    // any moment, also inside a bar or just ahead of the last one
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
    return X(i) + (i === lastI && timed ? f : Math.min(1, f)) * z.w;
  };
  const foot0 = options.footprint && z.w >= options.footOpen,
    grp = foot0 && !options.rows ? nice((options.footSize + 3) / z.h) : chart.group,
    rowPx = z.h * grp,
    foot = foot0 && rowPx >= 11,
    t0 = bars[from].t,
    t1 = to === lastI ? Infinity : bars[to].end;
  let hit = null,
    held = null;
  const marks = timeMarks(from, to, X, z.w, !timed || chart.frame.n < 6e4);
  clip(g, 0, 0, pw, ph, () => {
    watermark(g, pw, ph);
    if (options.heat) heatBehindBars(g, t0, Math.min(t1, market.ms), pw, xAt, Y, lo, hi);
    if (options.gridV)
      upright(
        g,
        marks.map(m => m.x),
        ph,
        palette.gridV,
        options.gridVW,
        options.gridVD,
      );
    gridLines(g, Y, lo, hi, z.h, pw);
    if (options.breaks) {
      const xs = [];
      for (let i = Math.max(1, from); i <= to; i++) if (bars[i].day !== bars[i - 1].day) xs.push(X(i));
      upright(g, xs, ph, palette.breaks, options.breaksW, options.breaksD);
    }
    if (options.profile) chartProfile(g, from, to, X, Y, z.h, pw);
    if (options.singles)
      for (const s of openSingles(tpoGroup())) {
        if (s.end && (s.end < t0 || !options.singOld)) continue;
        const a = xAt(Math.max(s.from, t0)),
          b = s.end ? xAt(s.end) : pw;
        if (a !== null) {
          const q = { x: a, y: Y(s.hi + 0.5), w: Math.max(2, (b ?? pw) - a), h: (s.hi - s.lo + 1) * z.h };
          rect(g, palette.singles, options.singAlpha, q.x, q.y, q.w, q.h);
          spot('singles', 4, (x, y) => boxed(q, x, y, 2));
        }
      }
    for (const q of chart.zones) {
      if (!(q.kind === 'stack' ? options.stacked : options.unfinished) || q.i > to || (q.end !== null && q.end < from))
        continue;
      const a = X(q.i) + z.w,
        b = q.end === null ? pw : X(q.end) + z.w / 2;
      if (q.kind === 'stack') {
        if (
          (q.end !== null && !options.stackOld) ||
          (options.stackSide === 'buy' && q.side < 0) ||
          (options.stackSide === 'sell' && q.side > 0)
        )
          continue;
        const r = { x: a, y: Y(q.hi + 0.5), w: Math.max(1, b - a), h: (q.hi - q.lo + 1) * z.h };
        rect(g, tint(q.side, 'stackBuy', 'stackSell'), options.stackAlpha, r.x, r.y, r.w, r.h);
        spot('stack', 4, (x, y) => boxed(r, x, y, 1));
      } else {
        const y0 = Y(q.lo);
        seg(
          g,
          palette.open,
          [
            [a, y0],
            [b, y0],
          ],
          1,
          [2, 3],
        );
        spot('imb', 1, (x, y) => x >= a && x <= b && Math.abs(y - y0) < 4);
      }
    }
    const levelNames = options.levels && drawLevels(g, keyLevels(false), Y, pw, ph, true);
    const cw = foot ? 5 : Math.max(1, Math.min((z.w * options.barWide) / 100, (26 * options.barWide) / 66));
    for (let i = from; i <= to; i++) {
      const b = bars[i],
        x = X(i),
        cx = foot ? x + 6 : x + z.w / 2;
      drawCandle(g, b, cx, cw, Y, bars[i - 1]);
      if (foot && !b.mins) drawFoot(g, b, flowOf(b, i, grp), x, z.w, Y, rowPx, lo, hi, grp);
    }
    spot(foot ? 'foot' : 'bars', 3, (x, y) => {
      const i = Math.floor((x - X(0)) / z.w),
        b = bars[i];
      return (
        x <= pw &&
        !!b &&
        y >= Y(b.h) - 3 &&
        y <= Y(b.l) + 3 &&
        (foot || Math.abs(x - X(i) - z.w / 2) <= Math.max(3, cw / 2 + 1))
      );
    });
    if (options.style === 'line')
      seg(
        g,
        palette.closeLine,
        Array.from({ length: to - from + 1 }, (_, k) => [X(from + k) + (foot ? 6 : z.w / 2), Y(bars[from + k].c)]),
        1.7,
      );
    if (options.vwap) drawVwap(g, from, to, i => X(i) + z.w / 2, Y);
    const taken = [],
      numbers = options.big && drawBigs(g, xAt, Y, t0, t1, foot, taken, pw);
    drawSplits(
      g,
      ms => {
        const i = Math.floor(barAt(ms));
        return i < from || i > to ? null : X(i) + (foot ? 6 : z.w / 2);
      },
      Y,
      t0,
      pw,
      taken,
    );
    if (options.absorb)
      held = drawAbsorbed(
        g,
        e => {
          const i = Math.floor(barAt(e.t)),
            b = bars[i];
          return !b || i < from || i > to || !shown(e.t)
            ? null
            : [X(i) + (foot ? 6 : z.w / 2), e.side > 0 ? Math.max(Y(e.p), Y(b.l)) : Math.min(Y(e.p), Y(b.h)), i];
        },
        Y,
        t0,
        t1,
        pw,
        ph,
        taken,
        ms => X(barAt(ms)),
      );
    if (numbers) numbers();
    for (const x of chart.inds)
      if (x.on && x.out) {
        if (x.out.pane === 'chart') {
          plotSeries(g, x, from, to, X, z.w, v => Y(v / chart.tick));
          spot(x, 1, (px, py) => {
            const i = Math.floor((px - X(0)) / z.w);
            return (
              px <= pw &&
              x.out?.series.some(s => {
                const a = s.data[i - x.out.from],
                  b = s.data[i + 1 - x.out.from];
                return (
                  Number.isFinite(a) &&
                  py > Math.min(Y(a / chart.tick), Y((b ?? a) / chart.tick)) - 5 &&
                  py < Math.max(Y(a / chart.tick), Y((b ?? a) / chart.tick)) + 5
                );
              })
            );
          });
        }
        drawMarks(g, x.out, from, to, i => X(i) + z.w / 2, Y);
      }
    if (levelNames) levelNames(taken);
    hit = drawNews(g, xAt, pw, ph);
    chart.geo = {
      pw,
      ph,
      X: ms => X(barAt(ms)),
      T: x => momentAt((x - X(0)) / z.w),
      Y,
      P: y => chart.mid + (ph / 2 - y) / z.h,
      h: z.h,
      w: z.w,
    };
    drawDrawings(g);
    drawShared(g);
    const left = timed && chart.frame.n > 1000 ? bars[lastI].t + chart.frame.n - nowMs() : 0;
    indicatorTags(Y);
    priceMarks(g, Y, pw, ph, high, low, options.countdown && left > 0 ? [timeLeft(left)] : []);
  });
  {
    let y = ph;
    panes.forEach((p, k) => {
      const y0 = y,
        h = unit * sizes[k];
      y += h;
      chart.panes.push({ id: p, y: y0, h });
      drawPane(g, p, y0, h, from, to, X, z.w, pw, W);
      spot(p, 6, (px, py) => py >= y0 && py < y0 + h);
    });
  }
  priceScale(g, Y, lo, hi, z.h, pw, ph, H - TIME);
  timeLine(g, W, H);
  font(g, options.axisNum);
  for (const m of marks) text(g, m.s, m.x, H - TIME / 2, m.day ? palette.text : palette.dim, 'center');
  const m = chart.mouse;
  if (m && m.x < pw && m.y < H - TIME) {
    const mx = heldX(m.x);
    crossLines(g, mx, m.y < ph ? m.y : null, pw, H - TIME);
    const i = Math.floor((mx - X(0)) / z.w),
      b = bars[i];
    crossLabels(
      g,
      mx < 0 || mx > pw ? null : mx,
      m.y < ph ? m.y : null,
      W,
      H,
      pw,
      Math.round(chart.mid + (ph / 2 - m.y) / z.h),
      b ? b.t : timed ? momentAt(i) : null,
      !timed || chart.frame.n < 6e4,
    );
    barLegend(g, b ? i : lastI, pw, hit ? newsLine(hit) : held);
  } else barLegend(g, lastI, pw);
}

function drawCandle(g, b, cx, cw, Y, prev) {
  if (options.style === 'line') return;
  const up = options.colorBy === 'delta' && b.known ? b.d >= 0 : options.byPrev && prev ? b.c >= prev.c : b.c >= b.o,
    k = up ? 'up' : 'down',
    top = Math.min(Y(b.o), Y(b.c)),
    h = Math.max(1.5, Math.abs(Y(b.o) - Y(b.c))),
    hollow = options.style === 'hollow' && b.c >= b.o && cw >= 3,
    open = hollow || !options.bodyOn;
  g.fillStyle = palette[k + 'Wick'];
  if (options.style === 'bars') {
    const t = Math.max(1, Math.min(2, cw / 5));
    g.fillRect(cx - t / 2, Y(b.h), t, Math.max(1, Y(b.l) - Y(b.h)));
    g.fillRect(cx - cw / 2, Y(b.o) - t / 2, cw / 2, t);
    g.fillRect(cx, Y(b.c) - t / 2, cw / 2, t);
    return;
  }
  if (options.wickOn) {
    if (open) {
      g.fillRect(cx - 0.5, Y(b.h), 1, Math.max(0, top - Y(b.h)));
      g.fillRect(cx - 0.5, top + h, 1, Math.max(0, Y(b.l) - top - h));
    } else g.fillRect(cx - 0.5, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h)));
  }
  if (!open) {
    g.fillStyle = palette[k + 'Body'];
    g.fillRect(cx - cw / 2, top, cw, h);
  }
  const edge = hollow || (options.edgeOn && (open || palette[k + 'Edge'] !== palette[k + 'Body']));
  if (!edge) return;
  if (cw >= 3) {
    g.strokeStyle = palette[k + 'Edge'];
    g.strokeRect(cx - cw / 2 + 0.5, top + 0.5, Math.max(1, cw - 1), Math.max(1, h - 1));
  } else if (open) {
    g.fillStyle = palette[k + 'Edge'];
    g.fillRect(cx - cw / 2, top, cw, h);
  }
}

/* Lines you can choose the look of: solid, dashed or dotted, in any thickness. */
const PATTERN = [[], [5, 4], [1.5, 3.5]];

export const styled = (g, color, pts, w = 1, d = 0) =>
  seg(
    g,
    color,
    pts,
    w,
    PATTERN[d].map(n => n * Math.max(1, w * 0.7)),
  );
