/* The TPO view. */

import { crossLabels, crossLines } from './crosshair.js';
import { AXIS, fitPrices, priceMarks, priceScale } from './scale.js';
import { legend, note, shownAs, watermark } from './status-line.js';
import { gridLines } from './time-axis.js';
import { boxed, clip, fit, font, rect, seg, spot, text, upright } from '../common/canvas.js';
import { ink, tint } from '../common/colors.js';
import { fmt } from '../common/format.js';
import { clamp } from '../common/math.js';
import { drawDrawings, drawShared } from '../drawings/draw.js';
import { LETTERS, openSingles, tpoGroup, tpoProfile } from '../market/tpo.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { DAY } from '../time/session.js';
import { DATES, TIME } from '../time/zones.js';

/* ---- TPO ---- */
export function drawTpo() {
  const [g, W, H] = fit(chart.cv),
    z = chart.z.tpo,
    list = chart.tpo[options.tpoDay],
    pw = W - AXIS,
    ph = H - TIME - 20;
  chart.spots = [];
  chart.tags = [];
  chart.panes = [];
  if (!list.length)
    return note(g, 'No session data yet. TPO needs past 1-minute bars or trades from the day session.', W, H);
  const grp = tpoGroup(),
    profs = list.map(s => tpoProfile(s, grp));
  const wide = profs.map((p, i) =>
    options.tpoSplit ? list[i].periods.length : Math.max(...[...p.rows.values()].map(r => r.length)),
  );
  chart.pw = pw;
  if (chart.refit) {
    chart.refit = false;
    const s = list.slice(-3),
      n = Math.max(...wide.slice(-3));
    z.w = clamp((pw - 120) / s.length / (n + 3), 3, 13);
    chart.tx = 0;
  }
  const place = () => {
    const xs = [];
    let x = pw - 34 + chart.tx;
    for (let i = list.length - 1; i >= 0; i--) {
      x -= Math.max(56, wide[i] * z.w);
      xs[i] = x;
      x -= 26;
    }
    return xs;
  };
  let xs = place();
  if (xs[0] > pw - 120) {
    chart.tx -= xs[0] - pw + 120;
    xs = place();
  }
  const seen = list.filter((_, i) => xs[i] < pw && xs[i] + Math.max(56, wide[i] * z.w) > 0),
    t = seen.length ? seen : list.slice(-1),
    low = Math.min(...t.map(x => x.lo)),
    high = Math.max(...t.map(x => x.hi));
  if (chart.auto || chart.mid === null) fitPrices(z, low, high, ph);
  chart.plotMid = ph / 2;
  const Y = p => ph / 2 - (p - chart.mid) * z.h,
    half = ph / 2 / z.h,
    lo = Math.floor(chart.mid - half) - 1,
    hi = Math.ceil(chart.mid + half) + 1,
    rowPx = z.h * grp,
    letters =
      options.tpoLook === 'letters' ? rowPx >= 5 && z.w >= 4 : options.tpoLook === 'auto' && rowPx >= 8 && z.w >= 7,
    px = Math.min(13, rowPx, z.w * 1.35);
  const yOf = q => Y((q + 1) * grp - 0.5);
  clip(g, 0, 0, pw, ph, () => {
    watermark(g, pw, ph);
    if (options.gridV) upright(g, xs, ph, palette.gridV, options.gridVW, options.gridVD);
    gridLines(g, Y, lo, hi, z.h, pw);
    if (options.breaks)
      upright(
        g,
        xs.slice(1).map(x => x - 16),
        ph,
        palette.breaks,
        options.breaksW,
        options.breaksD,
      );
    if (options.tpoExtend)
      for (const s of openSingles(grp)) {
        let n = s.end ? list.findIndex(q => q.end >= s.end) : -1;
        const a = xs[s.n] + wide[s.n] * z.w,
          b = n < 0 ? pw : xs[n];
        if (b > a) rect(g, palette.tpoSingle, 0.13, a, Y(s.hi + 0.5), b - a, (s.hi - s.lo + 1) * z.h);
      }
    list.forEach((s, i) => {
      const p = profs[i],
        x0 = xs[i];
      if (x0 > pw || x0 + Math.max(56, wide[i] * z.w) < 0) return;
      const single = new Set(p.singles.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k))),
        tail = new Set(p.tails.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)));
      const full = { x: x0 - 12, y: yOf(p.hi), w: wide[i] * z.w + 16, h: (p.hi - p.lo + 1) * rowPx };
      spot('tpo', 4, (x, y) => boxed(full, x, y));
      if (options.tpoLine) {
        const y = yOf(p.poc) + rowPx / 2,
          at = p.poc * grp + (grp - 1) / 2,
          n = list.findIndex((q, k) => k > i && q.lo <= at && q.hi >= at);
        seg(
          g,
          palette.tpoPoc,
          [
            [x0 + wide[i] * z.w + 4, y],
            [n < 0 ? pw : xs[n], y],
          ],
          1.2,
          [5, 4],
        );
      }
      if (options.tpoBox)
        rect(g, palette.tpoValue, 0.07, x0 - 4, yOf(p.vah), wide[i] * z.w + 8, (p.vah - p.val + 1) * rowPx);
      rect(g, palette.tpoPoc, 0.3, x0 - 4, yOf(p.poc), wide[i] * z.w + 8, Math.max(1, rowPx - 1));
      font(g, px);
      for (const [q, r] of p.rows) {
        const y = yOf(q);
        if (y < -rowPx || y > ph) continue;
        const isS = single.has(q),
          inside = q >= p.val && q <= p.vah;
        r.forEach((k, n) => {
          const cx = x0 + (options.tpoSplit ? k : n) * z.w;
          if (isS) rect(g, palette.tpoSingle, letters ? 0.85 : 1, cx, y, z.w - 1, Math.max(1, rowPx - 1));
          if (letters)
            text(
              g,
              LETTERS[k],
              cx + z.w / 2,
              y + rowPx / 2,
              isS ? ink(palette.tpoSingle) : tail.has(q) ? palette.tpoTail : inside ? palette.tpoIn : palette.tpoOut,
              'center',
            );
          else if (!isS)
            rect(
              g,
              tail.has(q) ? palette.tpoTail : inside ? palette.tpoIn : palette.tpoOut,
              0.75,
              cx,
              y,
              Math.max(1, z.w - 1),
              Math.max(1, rowPx - 1),
            );
        });
      }
      const ib = s.periods.slice(0, 2).filter(Boolean);
      if (options.tpoHour && ib.length && s.periods[0]) {
        const a = Math.max(...ib.map(v => v.hi)),
          b = Math.min(...ib.map(v => v.lo));
        rect(g, palette.tpoHour, 0.9, x0 - 9, Y(a + 0.5), 3, (a - b + 1) * z.h);
      }
      if (options.tpoEnds)
        for (const [v, col] of [
          [s.open, palette.text],
          [s.close, i === list.length - 1 ? tint(chart.last[3] || 1, 'tagUp', 'tagDown') : palette.tagDown],
        ]) {
          g.fillStyle = col;
          const y = Y(v);
          g.beginPath();
          g.moveTo(x0 - 12, y - 4);
          g.lineTo(x0 - 5, y);
          g.lineTo(x0 - 12, y + 4);
          g.fill();
        }
    });
    chart.geo = { pw, ph, X: null, T: null, Y, P: y => chart.mid + (ph / 2 - y) / z.h, h: z.h, w: 0 };
    drawDrawings(g);
    drawShared(g);
    priceMarks(g, Y, pw, ph, high, low);
  });
  font(g, 11);
  clip(g, 0, ph, pw, H - ph, () =>
    list.forEach((s, i) => {
      const at = new Date(s.day * DAY),
        d =
          (settings.time.day ? at.toLocaleDateString([], { timeZone: 'UTC', weekday: 'short' }) + ' ' : '') +
          DATES[settings.time.date][1](
            at.getUTCDate(),
            at.getUTCMonth() + 1,
            at.toLocaleDateString([], { timeZone: 'UTC', month: 'short' }),
          );
      text(g, d, xs[i], ph + 12, palette.text);
      text(g, `POC ${shownAs(profs[i].poc * grp)}`, xs[i], ph + 28, palette.dim);
    }),
  );
  seg(g, palette.scaleLine, [
    [0, ph + 0.5],
    [W, ph + 0.5],
  ]);
  priceScale(g, Y, lo, hi, z.h, pw, ph, ph);
  const m = chart.mouse;
  if (m && m.x < pw && m.y < ph) {
    const v = Math.round(chart.mid + (ph / 2 - m.y) / z.h),
      i = xs.findIndex((a, k) => m.x >= a - 14 && m.x < a + Math.max(56, wide[k] * z.w) + 12);
    crossLines(g, m.x, m.y, pw, ph);
    crossLabels(g, null, m.y, W, H, pw, v, null);
    if (i >= 0) {
      const p = profs[i],
        up = q => (q + 1) * grp - 1,
        singles = p.singles.map(([a, b]) => `${fmt(a * grp)}–${fmt(up(b))}`).join(', ');
      legend(
        g,
        [
          [`High ${fmt(list[i].hi)}`, palette.text],
          [`Low ${fmt(list[i].lo)}`, palette.text],
          [`Value ${fmt(p.val * grp)}–${fmt(up(p.vah))}`, palette.text],
          [`POC ${fmt(p.poc * grp)}`, palette.tpoPoc],
          [`Single prints ${singles || 'none'}`],
        ],
        pw,
      );
      return;
    }
  }
  legend(g, [], pw);
}
