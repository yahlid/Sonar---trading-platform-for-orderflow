/* The scale at the right: prices, labels, and how much of them is shown. */

import { shownAs } from './status-line.js';
import { font, rect, seg, styled, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp, nice } from '../common/math.js';
import { market } from '../market/data.js';
import { dayLevels } from '../market/levels.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export const AXIS = 74;
/* Fits the prices from low to high between the two margins. With a locked ratio only the middle moves. */
export function fitPrices(z, low, high, ph) {
  const top = options.padTop / 100,
    room = Math.max(0.1, 1 - top - options.padBottom / 100);
  if (options.view === 'bars' && options.lockRatio) {
    chart.mid = (high - low + 1) * z.h > ph ? chart.last[1] : (high + low) / 2;
    return;
  }
  z.h = clamp((ph * room) / (high - low + 1), 0.002, 40);
  chart.mid = high + 0.5 - (ph * (0.5 - top)) / z.h;
}

/* Ticks in one row: as many as the zoom needs, as many as you want, or so many that there are about the rows you asked for. */
export function rowSize(from, to, h, o) {
  if (o.profBy === 'ticks' && o.profRow >= 1) return Math.round(o.profRow);
  if (o.profBy !== 'rows') return Math.max(1, nice(3 / h));
  let lo = Infinity,
    hi = -Infinity;
  for (let i = from; i <= to; i++) {
    const b = chart.bars[i];
    if (b.l < lo) lo = b.l;
    if (b.h > hi) hi = b.h;
  }
  return Math.max(1, Math.ceil((hi - lo + 1) / Math.max(1, o.profCount)));
}

/* How the busiest price and the value area moved while the profile was being built. Finished bars are counted once. */
export const growing = new Map();

/* The rows a little evened out, for the eye only: POC and value area are always counted from the real numbers. */
export function evened(prof, lo, hi, n) {
  const out = new Map();
  for (let q = lo; q <= hi; q++) {
    let v = 0,
      d = 0,
      k = 0,
      t = 0,
      m = 0;
    for (let j = Math.max(lo, q - n); j <= Math.min(hi, q + n); j++) {
      const r = prof.get(j);
      m++;
      if (r) {
        v += r[0];
        d += r[1];
        k += r[2];
        t += r[3];
      }
    }
    if (v) out.set(q, [v / m, d / m, k / m, t / m]);
  }
  return out;
}

export const onLeft = () => options.side === 'left';

/* The pointer's price and time, each centered on its line, on the scales. Beside the price stands the plus button. */
export const plusX = ax => (onLeft() ? 2 : ax - 20);

/* ---- the price scale ----
   Everything that wants a label on it calls putTag while it is drawn. They are laid out together at the end, so that none covers another.
   y, text, bg; name: stands on the chart in front of it; more: smaller lines under it; first: stays where it is, the others make room */
export const putTag = t => chart.tags.push(t);

function layTags(H0) {
  const high = t => 18 + 15 * (t.more?.length || 0),
    list = chart.tags.filter(t => t.y > 0 && t.y < H0).map(t => ({ ...t, top: t.y - 9 }));
  chart.tags = [];
  if (!options.noOverlap || list.length < 2) return list;
  const base =
      list.find(t => t.first) || list.reduce((a, b) => (Math.abs(a.y - H0 / 2) < Math.abs(b.y - H0 / 2) ? a : b)),
    rest = list.filter(t => t !== base).sort((a, b) => a.y - b.y);
  let up = base.top,
    down = base.top + high(base);
  for (const t of rest.filter(t => t.y < base.y).reverse()) {
    t.top = Math.min(t.top, up - high(t));
    up = t.top;
  }
  for (const t of rest.filter(t => t.y >= base.y)) {
    t.top = Math.max(t.top, down);
    down = t.top + high(t);
  }
  return list;
}

export function priceScale(g, Y, lo, hi, h, ax, H0, H) {
  const tags = layTags(H0),
    every = nice(44 / h),
    line = onLeft() ? ax + AXIS - 0.5 : ax + 0.5;
  seg(g, palette.scaleLine, [
    [line, 0],
    [line, H],
  ]);
  font(g, options.axisNum);
  const half = options.axisNum * 0.55;
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every) {
    const y = Y(p);
    if (y > 8 && y < H0 - 6 && !tags.some(t => y + half > t.top && y - half < t.top + 18 + 15 * (t.more?.length || 0)))
      text(g, shownAs(p), ax + 8, y, palette.dim);
  }
  for (const t of tags) {
    if (t.text) {
      rect(g, t.bg, 1, ax, t.top, AXIS, 18);
      font(g, 12, 600);
      text(g, t.text, ax + 8, t.top + 9.5, ink(t.bg));
    }
    if (t.more?.length) {
      rect(g, palette.bg, 1, ax, t.top + (t.text ? 18 : 2), AXIS, 15 * t.more.length);
      font(g, 11);
      t.more.forEach((s, i) => text(g, s, ax + 8, t.top + (t.text ? 26 : 10) + 15 * i, palette.dim));
    }
    if (t.name) {
      font(g, 12, 600);
      const w = g.measureText(t.name).width + 12,
        x = onLeft() ? 1 : ax - w - 1;
      rect(g, t.bg, 1, x, t.top, w, 18);
      text(g, t.name, x + w / 2, t.top + 9.5, ink(t.bg), 'center');
    }
  }
}

/* The lines and labels everybody can switch on: last price, the close of the day before, high and low on screen, best bid and ask. */
const lastClose = () => dayLevels().find(l => l[1] === 'Prior close')?.[2];

export function priceMarks(g, Y, pw, ph, high, low, more = []) {
  const p = chart.last[1],
    y = Y(p),
    col = chart.last[3] >= 0 ? palette.tagUp : palette.tagDown,
    was = options.prevTag || options.prevLine || options.lastShow === 'both' ? lastClose() : undefined,
    mark = (v, on, tagOn, color, w, d, name) => {
      const q = Y(v);
      if (!(q > 0 && q < ph)) return;
      if (on)
        styled(
          g,
          color,
          [
            [0, q],
            [pw, q],
          ],
          w,
          d,
        );
      if (tagOn) putTag({ y: q, text: shownAs(v), bg: color, name });
    };
  if (was !== undefined)
    mark(was, options.prevLine, options.prevTag, palette.prevClose, options.prevW, options.prevD, 'Prev close');
  if ((options.hlTag || options.hlLine) && high !== undefined && high >= low) {
    mark(high, options.hlLine, options.hlTag, palette.highLow, options.hlW, options.hlD, 'High');
    mark(low, options.hlLine, options.hlTag, palette.highLow, options.hlW, options.hlD, 'Low');
  }
  if (options.baTag || options.baLine)
    for (const [q, c, n] of [
      [market.bids[0]?.[0], palette.bidLine, 'Bid'],
      [market.asks[0]?.[0], palette.askLine, 'Ask'],
    ])
      if (q !== undefined) mark(q, options.baLine, options.baTag, c, options.baW, options.baD, n);
  if (!(y > 0 && y < ph)) return;
  if (options.view === 'bars' ? options.lastLine : options.lastLineF)
    styled(
      g,
      palette.priceLine,
      [
        [0, y],
        [pw, y],
      ],
      options.lastW,
      options.lastD,
    );
  if (options.lastShow === 'both' && was)
    more = [`${p >= was ? '+' : ''}${(((p - was) / was) * 100).toFixed(2)}%`, ...more];
  if (options.lastTag || options.nameTag || more.length)
    putTag({
      y,
      text: options.lastTag ? shownAs(p) : '',
      bg: col,
      name: options.nameTag ? market.root : '',
      more,
      first: true,
    });
}

/* With the prices on the left the finished picture is turned: the strip with the prices goes in front, the chart moves to the right.
   Everything else keeps counting as if the prices were on the right, and seat() turns the place of the pointer the same way. */
let turned = null;

export function moveScale(cv, ax) {
  const d = devicePixelRatio || 1,
    a = Math.round(ax * d),
    n = Math.round(AXIS * d),
    H = cv.height,
    g = cv.getContext('2d');
  turned ||= document.createElement('canvas');
  if (turned.width < a + n || turned.height < H) {
    turned.width = Math.max(turned.width, a + n);
    turned.height = Math.max(turned.height, H);
  }
  const t = turned.getContext('2d');
  t.clearRect(0, 0, a + n, H);
  t.drawImage(cv, 0, 0, a + n, H, 0, 0, a + n, H);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, a + n, H);
  g.drawImage(turned, a, 0, n, H, 0, 0, n, H);
  g.drawImage(turned, 0, 0, a, H, n, 0, a, H);
  g.restore();
}

export const scaleAt = () => chart.geo?.ax ?? chart.geo?.pw ?? chart.pw;

export const seat = x => {
  const ax = scaleAt();
  return !onLeft() || ax === undefined ? x : x < AXIS ? ax + x : x < ax + AXIS ? x - AXIS : x;
};
