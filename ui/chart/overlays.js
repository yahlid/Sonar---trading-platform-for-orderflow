/* What lies over the bars: VWAP, levels, big trades, news. */

import { shownAs } from './status-line.js';
import { figure, font, onPath, rect, seg, spot, text } from '../common/canvas.js';
import { ink, mix } from '../common/colors.js';
import { fmt } from '../common/format.js';
import { DASH } from '../drawings/fields.js';
import { barAt, vwapDay } from '../market/bars.js';
import { bigSize } from '../market/big-trades.js';
import { covers } from '../market/cvd.js';
import { chart, options, settings } from '../state.js';
import { palette, tint } from '../theme/palettes.js';
import { shown } from '../time/session.js';
import { clock } from '../time/zones.js';

export function drawBigs(g, xAt, Y, from, to, foot, taken, pw) {
  const hollow = foot || options.bigLook === 'ring',
    glow = !foot && options.bigLook === 'glow',
    least = bigSize(),
    hot = b => b.size >= least * options.bigHot;
  let list = [],
    left = Infinity,
    right = -Infinity;
  const size = b =>
      (glow ? Math.min(16, 6.5 * Math.sqrt(b.size / least)) : Math.min(30, 4 + Math.sqrt(b.size) * 0.95)) *
      options.bigScale,
    wanted = b =>
      !(
        (options.bigSide === 'buy' && b.side <= 0) ||
        (options.bigSide === 'sell' && b.side >= 0) ||
        (options.bigMost && b.size > options.bigMost) ||
        !shown(b.t)
      );
  if (options.bigLine)
    for (let k = chart.bigs.length - 1; k >= 0; k--) {
      // lines from the largest, until the price has left and comes back
      const b = chart.bigs[k];
      if (b.size < options.bigLine || !wanted(b) || b.t > to) continue;
      const x = b.t < from ? 0 : xAt(b.t),
        e = backAt(b);
      if (x === null || (e !== null && e < from)) continue;
      const z = e === null ? pw : (xAt(e) ?? pw),
        y = Y(b.p);
      g.globalAlpha = 0.8;
      seg(
        g,
        tint(b.side, 'bigBuy', 'bigSell'),
        [
          [x, y],
          [z, y],
        ],
        1.3,
      );
      g.globalAlpha = 1;
      spot('big', 1, (px, py) => px >= x && px <= z && Math.abs(py - y) < 4);
    }
  for (let k = lowerBig(from); k < chart.bigs.length && chart.bigs[k].t <= to; k++) {
    if (!wanted(chart.bigs[k])) continue;
    const x = xAt(chart.bigs[k].t);
    if (x !== null) {
      list.push([chart.bigs[k], x]);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  const room = options.bigAll ? 1500 : Math.max(3, Math.round((right - left) / 30)); // when squeezed, keep the largest that fit
  if (list.length > room) list = list.sort((a, b) => b[0].size - a[0].size).slice(0, room);
  list.sort((a, b) => a[0].size - b[0].size);
  const shape = figure[options.bigShape];
  for (const [b, x] of list) {
    const r = size(b),
      y = Y(b.p);
    g.beginPath();
    shape(g, x, y, r);
    if (!hollow) {
      g.globalAlpha = glow ? (hot(b) ? 0.72 : 0.2) : options.bigLook === 'soft' ? 0.38 : 0.8;
      g.fillStyle = tint(b.side, 'bigBuy', 'bigSell');
      g.fill();
      g.globalAlpha = 1;
    }
    g.strokeStyle = hollow || glow || options.bigLook === 'soft' ? tint(b.side, 'bigBuy', 'bigSell') : palette.bg;
    g.lineWidth = hollow ? 2 : 1.5;
    g.stroke();
    g.lineWidth = 1;
  }
  const at = list.map(([b, x]) => [x, Y(b.p), Math.max(6, size(b))]);
  spot('big', 0, (x, y) => at.some(([a, b, r]) => Math.hypot(x - a, y - b) <= r));
  const numbers = [],
    px = options.bigNum;
  font(g, px, 600);
  if (options.bigText && !(foot && hollow))
    for (const [b, x] of list.reverse()) {
      // the largest first; a number that would sit on another one is left out
      const r = size(b),
        y = Y(b.p),
        w = g.measureText(b.size).width,
        q = { x: x - 1 - w / 2, y: y - px * 0.64, w: w + 2, h: px * 1.28 };
      if (r * 2 < w * 0.9 || r < 7 || covers(taken, q)) continue;
      taken.push(q);
      numbers.push([b, x, y]);
    }
  return () => {
    font(g, px, 600);
    for (const [b, x, y] of numbers) {
      const col = hollow
          ? palette.bg
          : mix(
              palette.bg,
              tint(b.side, 'bigBuy', 'bigSell'),
              glow ? (hot(b) ? 0.72 : 0.2) : options.bigLook === 'soft' ? 0.42 : 0.8,
            ),
        w = g.measureText(b.size).width;
      rect(g, col, 1, x - w / 2 - 1, y - px * 0.45, w + 2, px * 0.9);
      text(g, b.size, x, y + 0.5, ink(col), 'center');
    }
  };
}

/* When the price came back to a big trade after a whole bar away from it, or null. What was found stays, it never changes. */
function backAt(b) {
  if (b.back && b.back.gen === chart.gen) {
    if (b.back.t !== undefined) return b.back.t;
  } else b.back = { gen: chart.gen, i: Math.floor(barAt(b.end)) + 1, away: false };
  const s = b.back;
  for (; s.i < chart.bars.length; s.i++) {
    const q = chart.bars[s.i],
      on = q.l <= b.p && q.h >= b.p;
    if (on && s.away) return (s.t = q.t);
    if (!on && s.i < chart.bars.length - 1) s.away = true;
    if (s.i === chart.bars.length - 1) break;
  }
  return null;
}

/* Key levels. The lines are drawn right away; the names are returned as a function, so that they can go on top of everything
   else. Names that would sit on each other share one text, and step aside for marks that are already there.
   The next level above and below the screen is named at the edge, with how far away it is. */
export function drawLevels(g, list, Y, pw, ph, right) {
  list = list
    .map(([group, name, p]) => ({ name, p, y: Y(p), col: group === 'lvVwap' ? palette.vwap : palette.levels }))
    .sort((a, b) => b.p - a.p);
  let last = null;
  const names = [];
  for (const l of list) {
    if (l.y < 0 || l.y > ph) continue;
    if (options.lvPrice) l.name += ' ' + shownAs(Math.round(l.p));
    if (!l.name.startsWith('VWAP'))
      seg(
        g,
        l.col,
        [
          [0, l.y],
          [pw, l.y],
        ],
        options.lvWidth,
        options.lvDash === 1 ? [7, 4] : DASH[options.lvDash],
      );
    if (last && l.y - last.y < 14 * settings.theme.scale)
      last.name += ', ' + (l.name.startsWith('VWAP') ? l.name : l.name[0].toLowerCase() + l.name.slice(1));
    else names.push((last = { ...l }));
  }
  spot('levels', 1, (x, y) => x <= pw && list.some(l => Math.abs(l.y - y) < 5));
  return taken => {
    font(g, 11, 600);
    const up = list.filter(l => l.y < 0).pop(),
      down = list.find(l => l.y > ph),
      far = l => `${l.name} ${fmt(Math.round(l.p))}, ${fmt(Math.abs(Math.round(l.p) - chart.last[1]))}`;
    const say = (s, ys, col) => {
      const w = g.measureText(s).width + 6;
      let at = null;
      for (const x of right ? [pw - w - 3] : [3, w + 14, pw * 0.5])
        for (const y of ys) {
          const q = { x, y: y - 7, w, h: 14 };
          if (!at && y > 6 && y < ph - 6 && !covers(taken, q)) at = q;
        }
      if (!at) return;
      taken.push(at);
      rect(g, palette.bg, 0.9, at.x, at.y, w, 14);
      text(g, s, at.x + 3, at.y + 7.5, col);
    };
    if (options.lvNext && chart.last) {
      if (up) say(far(up) + ' above', [11], up.col);
      if (down) say(far(down) + ' below', [ph - 11], down.col);
    }
    if (options.lvNames) for (const l of names) say(l.name, [l.y - 9, l.y + 10], l.col);
  };
}

const lowerBig = ms => {
  let a = 0,
    b = chart.bigs.length;
  while (a < b) {
    const m = (a + b) >> 1;
    chart.bigs[m].t < ms ? (a = m + 1) : (b = m);
  }
  return a;
};

const RANK = { High: 3, Medium: 2, Low: 1 };
export const newsShown = () =>
  chart.news.filter(
    e =>
      (settings.country === 'All' || e.country === settings.country || e.mine) &&
      (e.mine || (RANK[e.impact] || 0) >= RANK[settings.impact]),
  );

export function drawNews(g, xAt, w, h) {
  if (!options.news) return null;
  let hit = null;
  for (const e of newsShown()) {
    const x = xAt(e.t);
    if (x === null || x < 0 || x > w) continue;
    const col = e.impact === 'High' ? palette.newsHigh : palette.newsOther;
    seg(
      g,
      col,
      [
        [x, 0],
        [x, h],
      ],
      1,
      [5, 4],
    );
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - 6, h);
    g.lineTo(x + 6, h);
    g.lineTo(x, h - 9);
    g.fill();
    if (options.newsText) {
      font(g, 11, 600);
      const s = `${e.country} ${e.title}`.slice(0, 40);
      g.save();
      g.translate(x - 8, h - 14);
      g.rotate(-Math.PI / 2);
      rect(g, palette.bg, 0.8, -3, -7, g.measureText(s).width + 6, 14);
      text(g, s, 0, 0.5, col);
      g.restore();
    }
    if (chart.mouse && Math.abs(chart.mouse.x - x) < 6) hit = e;
    spot('news', 1, (a, b) => Math.abs(a - x) < 5 && b <= h);
  }
  return hit;
}

export const newsLine = e =>
  [
    `${clock(e.t)}  ${e.country} ${e.title}`,
    e.actual && `Actual ${e.actual}`,
    e.forecast && `Forecast ${e.forecast}`,
    e.previous && `Previous ${e.previous}`,
  ].filter(Boolean);

export function drawVwap(g, from, to, X, Y) {
  let day = null,
    pv = 0,
    v = 0,
    pvv = 0,
    parts = [];
  const lines = [];
  chart.vwapNow = null;
  chart.vwapVals = { from, list: [] };
  const flush = () => {
    if (parts.length > 1) {
      const at = k => parts.map(([x, m, s]) => [x, Y(m + k * options.bandDev * s)]);
      if (options.bands) {
        if (options.bandFill)
          for (let k = options.bandN; k > 0; k--) {
            g.globalAlpha = 0.06;
            g.fillStyle = palette.vwap;
            g.beginPath();
            [...at(k), ...at(-k).reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
            g.fill();
          }
        for (let k = 1; k <= options.bandN; k++)
          for (const q of [k, -k]) {
            g.globalAlpha = [0, 0.55, 0.35, 0.25][k];
            const l = at(q);
            seg(g, palette.vwap, l, 1);
            lines.push(l);
          }
      }
      g.globalAlpha = 1;
      const l = at(0);
      seg(g, palette.vwap, l, options.vwapWidth, DASH[options.vwapDash]);
      lines.push(l);
    }
    g.globalAlpha = 1;
    parts = [];
  };
  let i = from;
  const first = vwapDay(chart.bars[from].t);
  while (i > 0 && vwapDay(chart.bars[i - 1].t) === first) i--;
  for (; i <= to; i++) {
    const b = chart.bars[i],
      d = vwapDay(b.t);
    if (d !== day) {
      flush();
      day = d;
      [pv, v, pvv] = chart.seed.get(day) || [0, 0, 0];
    }
    pv += b.pv;
    v += b.v;
    pvv += b.pvv;
    if (i >= from && v) {
      const m = pv / v;
      chart.vwapVals.list[i - from] = m;
      parts.push([X(i), m, Math.sqrt(Math.max(0, pvv / v - m * m))]);
      if (i === chart.bars.length - 1) chart.vwapNow = m;
    }
  }
  flush();
  spot('vwap', 1, (x, y) => lines.some(l => onPath(l, x, y)));
}

export function plotSeries(g, ind, from, to, X, w, Y, zero = 0) {
  const out = ind.out;
  for (const s of out.series) {
    const own = ind.colors[s.name],
      col = own || s.color || palette.accent;
    g.strokeStyle = col;
    g.lineWidth = 1.5;
    g.beginPath();
    let pen = false,
      py = 0;
    for (let i = Math.max(from, out.from); i <= to; i++) {
      const v = s.data[i - out.from];
      if (!Number.isFinite(v)) {
        pen = false;
        continue;
      }
      const x = X(i) + w / 2,
        y = Y(v);
      if (s.style === 'bars') {
        g.fillStyle = own || (v >= 0 ? s.up || s.color || palette.deltaUp : s.down || s.color || palette.deltaDown);
        g.globalAlpha = 0.7;
        g.fillRect(x - w * 0.33, Math.min(y, Y(zero)), Math.max(1, w * 0.66), Math.max(1, Math.abs(y - Y(zero))));
        g.globalAlpha = 1;
      } else if (s.style === 'dots') {
        g.fillStyle = col;
        g.fillRect(x - 1.5, y - 1.5, 3, 3);
      } else {
        if (!pen) g.moveTo(x, y);
        else {
          if (s.style === 'step') g.lineTo(x, py);
          g.lineTo(x, y);
        }
        pen = true;
        py = y;
      }
    }
    if (pen || s.style === 'line' || s.style === 'step') g.stroke();
    g.lineWidth = 1;
  }
}

export function drawMarks(g, out, from, to, X, Y) {
  font(g, 11, 600);
  for (const m of out.markers) {
    const i = m.i + out.from;
    if (i < from || i > to || !chart.bars[i]) continue;
    const y = m.below ? Y(chart.bars[i].l) + 16 : Y(chart.bars[i].h) - 16;
    m.text
      ? text(g, m.text, X(i), y, m.color || palette.accent, 'center')
      : rect(g, m.color || palette.accent, 1, X(i) - 3, y - 3, 6, 6);
  }
}
