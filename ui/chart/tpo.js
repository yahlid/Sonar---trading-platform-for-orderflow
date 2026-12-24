/* The TPO view: which prices were touched in which half hour, one profile for every day. */

import { crossLabels, crossLines } from './crosshair.js';
import { AXIS, fitPrices, priceMarks, priceScale } from './scale.js';
import { legend, note, shownAs, watermark } from './status-line.js';
import { gridLines } from './time-axis.js';
import { boxed, clip, fit, font, rect, seg, spot, text, upright } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { fmt } from '../common/format.js';
import { clamp } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { LETTERS, openSingles, tpoGroup, tpoProfile } from '../market/tpo.js';
import { chart, options, settings } from '../state.js';
import { palette, tint } from '../theme/palettes.js';
import { DAY } from '../time/session.js';
import { DATES, TIME } from '../time/zones.js';

const LEAST = 56; // how wide a day is at least, in pixels
const BETWEEN = 26;

export function drawTpo() {
  const [g, W, H] = fit(chart.cv),
    list = chart.tpo[options.tpoDay];
  if (!list.length)
    return note(g, 'No session data yet. TPO needs past 1-minute bars or trades from the day session.', W, H);
  const v = placeDays(g, W, H, list);
  clip(g, 0, 0, v.pw, v.ph, () => drawPlot(v));
  drawDates(v);
  seg(g, palette.scaleLine, [
    [0, v.ph + 0.5],
    [W, v.ph + 0.5],
  ]);
  priceScale(g, v.Y, v.lo, v.hi, v.h, v.pw, v.ph, v.ph);
  drawPointer(v);
}

/* ---- where everything goes ---- */

/* One entry for every day: its session s, its profile p, its left side x and its width w. */
function placeDays(g, W, H, list) {
  const z = chart.z.tpo,
    pw = W - AXIS,
    ph = H - TIME - 20,
    grp = tpoGroup(),
    profiles = list.map(s => tpoProfile(s, grp)),
    columns = profiles.map((p, i) =>
      options.tpoSplit ? list[i].periods.length : Math.max(...[...p.rows.values()].map(r => r.length)),
    );
  chart.pw = pw;
  if (chart.refit) {
    chart.refit = false;
    const shown = columns.slice(-3);
    z.w = clamp((pw - 120) / shown.length / (Math.max(...shown) + 3), 3, 13);
    chart.tx = 0;
  }
  const widths = columns.map(n => n * z.w),
    line = () => {
      const xs = [];
      let x = pw - 34 + chart.tx;
      for (let i = list.length - 1; i >= 0; i--) {
        x -= Math.max(LEAST, widths[i]);
        xs[i] = x;
        x -= BETWEEN;
      }
      return xs;
    };
  let xs = line();
  if (xs[0] > pw - 120) {
    chart.tx -= xs[0] - pw + 120; // the first day never leaves the picture
    xs = line();
  }
  const days = list.map((s, i) => ({ s, p: profiles[i], x: xs[i], w: widths[i] })),
    isSeen = d => d.x < pw && d.x + Math.max(LEAST, d.w) > 0,
    seen = days.some(isSeen) ? days.filter(isSeen) : days.slice(-1),
    low = Math.min(...seen.map(d => d.s.lo)),
    high = Math.max(...seen.map(d => d.s.hi));
  if (chart.auto || chart.mid === null) fitPrices(z, low, high, ph);
  chart.plotMid = ph / 2;
  const half = ph / 2 / z.h,
    rowPx = z.h * grp,
    Y = p => ph / 2 - (p - chart.mid) * z.h,
    look = options.tpoLook,
    letters = look === 'letters' ? rowPx >= 5 && z.w >= 4 : look === 'auto' && rowPx >= 8 && z.w >= 7;
  return {
    ...{ g, W, H, pw, ph, days, low, high, grp, rowPx, letters, Y, w: z.w, h: z.h },
    P: y => chart.mid + (ph / 2 - y) / z.h,
    yOf: q => Y((q + 1) * grp - 0.5),
    lo: Math.floor(chart.mid - half) - 1,
    hi: Math.ceil(chart.mid + half) + 1,
    fontSize: Math.min(13, rowPx, z.w * 1.35),
  };
}

/* ---- the plot, from back to front ---- */
function drawPlot(v) {
  const { g, pw, ph, days, Y } = v,
    lines = (xs, color, width, dash) => upright(g, xs, ph, color, width, dash);
  watermark(g, pw, ph);
  if (options.gridV)
    lines(
      days.map(d => d.x),
      palette.gridV,
      options.gridVW,
      options.gridVD,
    );
  gridLines(g, Y, v.lo, v.hi, v.h, pw);
  if (options.breaks)
    lines(
      days.slice(1).map(d => d.x - 16),
      palette.breaks,
      options.breaksW,
      options.breaksD,
    );
  if (options.tpoExtend) for (const s of openSingles(v.grp)) carrySingle(v, s);
  days.forEach((d, i) => {
    if (d.x <= pw && d.x + Math.max(LEAST, d.w) >= 0) drawDay(v, d, i);
  });
  chart.geo = { pw, ph, X: null, T: null, Y, P: v.P, h: v.h, w: 0 };
  drawDrawings(g);
  drawShared(g);
  priceMarks(g, Y, pw, ph, v.high, v.low);
}

/* Single prints reach to the day that traded there again. */
function carrySingle({ g, pw, days, Y, h }, s) {
  const n = s.end ? days.findIndex(d => d.s.end >= s.end) : -1,
    a = days[s.n].x + days[s.n].w,
    b = n < 0 ? pw : days[n].x;
  if (b > a) rect(g, palette.tpoSingle, 0.13, a, Y(s.hi + 0.5), b - a, (s.hi - s.lo + 1) * h);
}

function drawDay(v, d, i) {
  const { g, rowPx, yOf } = v,
    { p, x, w } = d,
    area = { x: x - 12, y: yOf(p.hi), w: w + 16, h: (p.hi - p.lo + 1) * rowPx };
  spot('tpo', 4, (px, py) => boxed(area, px, py));
  if (options.tpoLine) carryPoc(v, d, i);
  if (options.tpoBox) rect(g, palette.tpoValue, 0.07, x - 4, yOf(p.vah), w + 8, (p.vah - p.val + 1) * rowPx);
  rect(g, palette.tpoPoc, 0.3, x - 4, yOf(p.poc), w + 8, Math.max(1, rowPx - 1));
  drawRows(v, d);
  if (options.tpoHour) drawFirstHour(v, d);
  if (options.tpoEnds) drawEnds(v, d, i);
}

/* The POC goes on until a later day traded there. */
function carryPoc({ g, pw, days, grp, rowPx, yOf }, { p, x, w }, i) {
  const y = yOf(p.poc) + rowPx / 2,
    price = p.poc * grp + (grp - 1) / 2,
    n = days.findIndex((d, k) => k > i && d.s.lo <= price && d.s.hi >= price),
    line = [
      [x + w + 4, y],
      [n < 0 ? pw : days[n].x, y],
    ];
  seg(g, palette.tpoPoc, line, 1.2, [5, 4]);
}

const rowsOf = stretches => new Set(stretches.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)));

function drawRows({ g, ph, rowPx, w, letters, yOf, fontSize }, { p, x }) {
  const singles = rowsOf(p.singles),
    tails = rowsOf(p.tails),
    bh = Math.max(1, rowPx - 1);
  font(g, fontSize);
  for (const [q, periods] of p.rows) {
    const y = yOf(q);
    if (y < -rowPx || y > ph) continue;
    const single = singles.has(q),
      color = tails.has(q) ? palette.tpoTail : q >= p.val && q <= p.vah ? palette.tpoIn : palette.tpoOut;
    periods.forEach((k, n) => {
      const cx = x + (options.tpoSplit ? k : n) * w;
      if (single) rect(g, palette.tpoSingle, letters ? 0.85 : 1, cx, y, w - 1, bh);
      if (letters) text(g, LETTERS[k], cx + w / 2, y + rowPx / 2, single ? ink(palette.tpoSingle) : color, 'center');
      else if (!single) rect(g, color, 0.75, cx, y, Math.max(1, w - 1), bh);
    });
  }
}

/* The range of the first hour, as a line at the left. */
function drawFirstHour({ g, Y, h }, { s, x }) {
  const hour = s.periods.slice(0, 2).filter(Boolean);
  if (!s.periods[0]) return;
  const a = Math.max(...hour.map(v => v.hi)),
    b = Math.min(...hour.map(v => v.lo));
  rect(g, palette.tpoHour, 0.9, x - 9, Y(a + 0.5), 3, (a - b + 1) * h);
}

/* Small arrows at the open and the close. */
function drawEnds({ g, Y, days }, { s, x }, i) {
  const now = i === days.length - 1;
  for (const [price, color] of [
    [s.open, palette.text],
    [s.close, now ? tint(chart.last[3] || 1, 'tagUp', 'tagDown') : palette.tagDown],
  ]) {
    const y = Y(price);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - 12, y - 4);
    g.lineTo(x - 5, y);
    g.lineTo(x - 12, y + 4);
    g.fill();
  }
}

/* ---- around the plot ---- */
function dateOf(day) {
  const at = new Date(day * DAY),
    word = what => at.toLocaleDateString([], { timeZone: 'UTC', ...what }),
    date = DATES[settings.time.date][1](at.getUTCDate(), at.getUTCMonth() + 1, word({ month: 'short' }));
  return settings.time.day ? `${word({ weekday: 'short' })} ${date}` : date;
}

function drawDates({ g, pw, ph, H, days, grp }) {
  font(g, 11);
  clip(g, 0, ph, pw, H - ph, () => {
    for (const { s, p, x } of days) {
      text(g, dateOf(s.day), x, ph + 12, palette.text);
      text(g, `POC ${shownAs(p.poc * grp)}`, x, ph + 28, palette.dim);
    }
  });
}

function drawPointer(v) {
  const { g, W, H, pw, ph, days, grp } = v,
    m = chart.mouse;
  if (!m || m.x >= pw || m.y >= ph) return legend(g, [], pw);
  crossLines(g, m.x, m.y, pw, ph);
  crossLabels(g, null, m.y, W, H, pw, Math.round(v.P(m.y)), null);
  const day = days.find(d => m.x >= d.x - 14 && m.x < d.x + Math.max(LEAST, d.w) + 12);
  if (!day) return legend(g, [], pw);
  const { s, p } = day,
    up = q => (q + 1) * grp - 1,
    singles = p.singles.map(([a, b]) => `${fmt(a * grp)}–${fmt(up(b))}`).join(', '),
    words = [
      [`High ${fmt(s.hi)}`, palette.text],
      [`Low ${fmt(s.lo)}`, palette.text],
      [`Value ${fmt(p.val * grp)}–${fmt(up(p.vah))}`, palette.text],
      [`POC ${fmt(p.poc * grp)}`, palette.tpoPoc],
      [`Single prints ${singles || 'none'}`],
    ];
  legend(g, words, pw);
}
