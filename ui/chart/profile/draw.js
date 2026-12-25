/* Draws one volume profile. */

import { profilePath } from './path.js';
import { evened, putTag, rowSize } from '../scale.js';
import { shownAs } from '../status-line.js';
import { font, rect, seg, styled, text } from '../../common/canvas.js';
import { light, mix } from '../../common/colors.js';
import { short, signed } from '../../common/format.js';
import { clamp } from '../../common/math.js';
import { largeOnly, profileNodes, profileRows, valueArea } from '../../market/value-area.js';
import { palette } from '../../theme/palettes.js';

/* What traded at each price. Everything starts at one upright line at ax: the main side (volume, number of trades, bought and sold,
   or delta) on one side of it, something else on the other side or on top of the main one.
   o       the settings: those of the chart or of a drawing
   way     1 when the main side grows to the right, -1 to the left
   vol del the longest bar of each, in pixels
   x0      where lines that are carried start; end(price, which) says where they stop
   at      the middle of bar i on the screen, for the lines that show how it was built
   Returns the outline of what was drawn, so that it can be clicked, and the prices of POC, VAH and VAL. */
export function drawProfile(g, from, to, Y, h, o, where) {
  const sums = addUp(from, to, h, o);
  if (!sums) return null;
  if (!sums.total[o.profMain]) return missing(g, sums, Y, o, where);
  const p = placeRows(g, Y, h, o, sums, where);
  if (o.profBox) fillValueArea(p);
  if (p.bars) for (const row of p.list) volumeRow(p, row);
  for (const row of p.list) {
    if (!p.bars) sideRow(p, row, 'delta', p.vol, false);
    if (o.profOther !== 'none') sideRow(p, row, o.profOther, p.del, p.beside);
  }
  if (p.list.length)
    seg(g, palette.dim, [
      [Math.round(p.ax) + 0.5, p.top],
      [Math.round(p.ax) + 0.5, p.bottom],
    ]);
  if (o.profNodes && p.bars) nodes(p);
  if (where.at && !p.some && p.bars) builtUp(p, from, to, where.at); // only when every trade counts, otherwise it would show something else than the bars
  if (p.bars) for (const l of p.lines) if (o[l.key]) levelLine(p, l);
  if (o.profNums && p.rh >= 11) numbers(p);
  if (p.bars) for (const l of p.lines) levelName(p, l);
  if (o.profSum) summary(p);
  return { shape: shapeOf(p), top: p.top, bottom: p.bottom, ...p.prices };
}

/* ---- the numbers ---- */

/* A row is [volume, delta, volume of known side, number of trades]. This is what each kind of bar shows of it. */
const VALUE = { volume: r => r[0], split: r => r[0], trades: r => r[3], delta: r => Math.abs(r[1]) };
const countBy = o => (o.profMain === 'trades' ? 3 : 0); // what POC and value area are counted from

/* real: what traded in every row. smooth: the same after smoothing, as it is drawn. total and max: of every kind. */
function addUp(from, to, h, o) {
  const grp = rowSize(from, to, h, o),
    some = o.profMin > 1 || o.profMax > 0,
    real = some ? largeOnly(from, to, grp, o.profMin, o.profMax) : profileRows(from, to, grp);
  if (!real.size) return null;
  let lo = Infinity,
    hi = -Infinity,
    net = 0;
  const total = { volume: 0, split: 0, trades: 0, delta: 0 },
    max = { volume: 1e-9, split: 1e-9, trades: 1e-9, delta: 1e-9 },
    kinds = Object.keys(VALUE);
  for (const [q, r] of real) {
    lo = Math.min(lo, q);
    hi = Math.max(hi, q);
    net += r[1];
    for (const k of kinds) total[k] += VALUE[k](r);
  }
  const smooth = o.profSoft >= 1 ? evened(real, lo, hi, Math.round(o.profSoft)) : real;
  for (const r of smooth.values()) for (const k of kinds) max[k] = Math.max(max[k], VALUE[k](r));
  const va = valueArea(new Map([...real].map(([q, r]) => [q, r[countBy(o)]])), lo, hi, o.profVa / 100);
  return { grp, some, real, smooth, lo, hi, total, net, max, va };
}

/* The number of trades is only known where every single trade is there. */
function missing(g, { lo, hi, grp }, Y, o, { ax, way = 1 }) {
  font(g, 11);
  const words = o.profMain === 'delta' ? 'Bought and sold are not known here' : 'Number of trades is not known here';
  text(g, words, ax + way * 6, Y(((lo + hi) / 2) * grp), palette.dim, way > 0 ? 'left' : 'right');
  return null;
}

/* ---- where everything goes ---- */
function placeRows(g, Y, h, o, sums, { ax, way = 1, vol, del, x0 = ax, end, col = k => palette[k] }) {
  const { grp, lo, hi, va, smooth } = sums,
    rh = h * grp,
    y = q => Y((q + 1) * grp - 0.5),
    mid = q => y(q) + rh / 2,
    bars = o.profMain !== 'delta',
    beside = o.profOther !== 'none' && o.profSide !== 'over', // it stands on the other side of the line
    tip = ax + way * vol;
  const poc = (va.poc + 0.5) * grp - 0.5,
    prices = { poc: Math.round(poc), vah: (va.vah + 1) * grp - 1, val: va.val * grp },
    line = (key, name, price, exact, yy, width, dash) => {
      return { key, name, price, y: yy, width, dash, stop: Math.max(end(exact, key), ax, tip) };
    };
  return {
    ...sums,
    ...{ g, o, ax, way, vol, del, x0, col, rh, y, mid, bars, beside, tip, prices },
    vh: o.profGap && rh > 2.5 ? rh - 1 : rh + 0.3, // height of a volume bar
    bh: Math.max(1, rh - (rh > 4 ? 1 : 0)), // and of a delta bar
    top: y(hi),
    bottom: y(lo) + rh,
    list: [...smooth].filter(([q]) => y(q) < 1e4 && y(q) > -200).sort((a, b) => b[0] - a[0]),
    side: d => col(d >= 0 ? 'profBuy' : 'profSell'),
    lines: [
      line('profPoc', 'POC', prices.poc, poc, mid(va.poc), o.profPocW, o.profDash),
      line('profVah', 'VAH', prices.vah, prices.vah, y(va.vah), o.profVahW, o.profVahD),
      line('profVal', 'VAL', prices.val, prices.val, y(va.val) + rh, o.profValW, o.profValD),
    ],
  };
}

/* A bar that starts `from` pixels away from the line. */
function bar({ g, ax, way, o }, color, alpha, from, w, y, h) {
  rect(g, color, alpha * o.profAlpha, way > 0 ? ax + from : ax - from - w, y, w, h);
}

const level = (g, color, x, x2, y, width, dash) =>
  styled(
    g,
    color,
    [
      [x, y],
      [x2, y],
    ],
    width,
    dash,
  );

/* ---- the rows ---- */
function fillValueArea({ g, va, x0, y, rh, lines, col }) {
  const right = Math.max(lines[1].stop, lines[2].stop);
  rect(g, col('profValue'), 0.08, x0, y(va.vah), right - x0, (va.vah - va.val + 1) * rh);
}

/* How a row compares with the ones around it: 1 far more, -1 far less, 0 neither. */
function standsOut({ smooth, max, o }, q, part) {
  if (!o.profPeaks) return 0;
  let sum = 0,
    n = 0;
  for (let d = -4; d <= 4; d++) {
    const r = d && smooth.get(q + d);
    if (!r) continue;
    sum += VALUE[o.profMain](r);
    n++;
  }
  if (n < 5) return 0;
  const usual = sum / n / max[o.profMain];
  return part > 0.3 && part > usual * 1.8 ? 1 : part < usual * 0.62 && usual > 0.15 ? -1 : 0;
}

function volumeRow(p, [q, r]) {
  const { o, max, vol, va, col, vh } = p,
    y = p.y(q),
    inside = q >= va.val && q <= va.vah,
    part = VALUE[o.profMain](r) / max[o.profMain],
    w = part * vol;
  if (o.profMain === 'split') {
    const sold = ((r[2] - r[1]) / 2 / max.split) * vol,
      bought = ((r[2] + r[1]) / 2 / max.split) * vol,
      rest = w - sold - bought,
      alpha = inside ? 0.85 : 0.42;
    bar(p, col('profSell'), alpha, 0, sold, y, vh);
    bar(p, col('profBuy'), alpha, sold, bought, y, vh);
    if (rest > 0.5) bar(p, palette.dim, 0.4, sold + bought, rest, y, vh);
    return;
  }
  const stands = standsOut(p, q, part),
    c = o.sideColor
      ? p.side(r[1])
      : col(stands > 0 ? 'profPeak' : !inside ? 'profOut' : stands < 0 ? 'profThin' : 'profValue');
  bar(p, c, o.sideColor && !inside ? 0.45 : 0.92, 0, w, y, vh);
  if (o.profLine && w > 3) bar(p, mix(c, light(palette.bg) ? '#000000' : '#ffffff', 0.45), 0.92, w - 1.5, 1.5, y, vh); // lighter ends show the shape
}

/* The other side of the line, or the only bars when delta is all there is. */
function sideRow(p, [q, r], kind, wide, back) {
  const w = (VALUE[kind](r) / p.max[kind]) * wide,
    color = kind === 'delta' ? p.side(r[1]) : p.col('profSecond');
  bar(p, color, back ? 0.9 : p.bars ? 0.8 : 0.85, back ? -w : 0, w, p.y(q), p.bh);
}

/* ---- lines and names ---- */
function nameAt(g, name, x, y, color, right) {
  font(g, 11, 600);
  const w = g.measureText(name).width + 6,
    left = right ? x - w : x;
  rect(g, palette.bg, 0.8, left, y - 7, w, 14);
  text(g, name, left + 3, y + 0.5, color);
}

/* Prices with clearly more or less volume than around them. */
function nodes(p) {
  const { g, ax, tip, mid, way, va } = p,
    [high, low] = profileNodes(p.smooth, p.lo, p.hi, countBy(p.o)),
    draw = (q, name, color, dash) => {
      const line = [
        [ax, mid(q)],
        [tip, mid(q)],
      ];
      seg(g, color, line, 1.2, dash);
      nameAt(g, name, tip, mid(q), color, way > 0);
    };
  for (const q of high) if (Math.abs(q - va.poc) >= 2) draw(q, 'HVN', p.col('profValue'), []);
  for (const q of low) draw(q, 'LVN', palette.dim, [2, 3]);
}

function builtUp({ g, o, y, mid, rh, grp, col }, from, to, at) {
  if (!o.profDevPoc && !o.profDevVa) return;
  const path = profilePath(from, to, grp, o.profVa / 100, countBy(o)),
    steps = (yOf, color, w) => {
      const pts = [];
      for (const [i, va] of path) {
        if (pts.length) pts.push([at(i), pts.at(-1)[1]]);
        pts.push([at(i), yOf(va)]);
      }
      if (pts.length > 1) seg(g, color, pts, w);
    };
  if (o.profDevVa) {
    steps(va => y(va.vah), col('profVah'), 1.1);
    steps(va => y(va.val) + rh, col('profVal'), 1.1);
  }
  if (o.profDevPoc) steps(va => mid(va.poc), col('profPoc'), 1.6);
}

/* The POC is solid across its own bar and thinner where it is carried on. */
function levelLine({ g, ax, way, x0, tip, col }, { key, y, width, dash, stop }) {
  const c = col(key),
    left = way > 0 ? ax : Math.min(x0, tip);
  if (key !== 'profPoc') return level(g, c, left, stop, y, width, dash);
  const thin = Math.max(1, width * 0.6),
    own = [
      [ax, y],
      [tip, y],
    ];
  seg(g, c, own, width);
  if (way < 0 && left < tip) level(g, c, left, tip, y, thin, dash);
  const start = way > 0 ? tip : ax;
  if (stop > start) level(g, c, start, stop, y, thin, dash);
}

function levelName({ g, o, col }, { key, name, price, y, stop }) {
  if (o.profTag) nameAt(g, `${name} ${shownAs(price)}`, stop, y, col(key), true);
  if (o.profAxis) putTag({ y, text: shownAs(price), bg: col(key), name });
}

/* ---- numbers ---- */
function numbers({ g, o, rh, list, real, total, mid, ax, way, bars, beside }) {
  font(g, Math.min(12, rh - 2));
  const words = (kind, r) => {
      const v = kind === 'delta' ? r[1] : VALUE[kind](r);
      if (o.profNumOf !== 'share') return kind === 'delta' ? signed(Math.round(v)) : short(Math.round(v));
      const of = kind === 'delta' ? total.volume : total[kind],
        sign = kind === 'delta' ? (v < 0 ? '−' : '+') : '';
      return sign + ((Math.abs(v) / (of || 1)) * 100).toFixed(1) + '%';
    },
    put = (s, dir, y) => text(g, s, ax + dir * 4, y, palette.text, dir > 0 ? 'left' : 'right');
  for (const [q] of list) {
    const r = real.get(q),
      y = mid(q) + 0.5;
    if (!r) continue;
    put(words(bars ? o.profMain : 'delta', r), way, y);
    if (beside) put(words(o.profOther, r), -way, y);
  }
}

function summary({ g, ax, way, total, net, bottom, side }) {
  font(g, 11.5, 600);
  const parts = [
      [`Volume ${short(Math.round(total.volume))}`, palette.text],
      ...(total.trades ? [[`Trades ${short(total.trades)}`, palette.text]] : []),
      [`Delta ${signed(Math.round(net))}`, side(net)],
    ],
    widths = parts.map(([s]) => g.measureText(s).width + 10),
    all = widths.reduce((a, b) => a + b, 4);
  let x = way > 0 ? ax : ax - all;
  rect(g, palette.bg, 0.8, x, bottom + 5, all, 17);
  parts.forEach(([s, color], i) => {
    text(g, s, x + 5, bottom + 14, color);
    x += widths[i];
  });
}

/* ---- the outline to click on: down along the main side, back up along the other one ---- */
function shapeOf({ o, list, ax, way, y, rh, top, beside, max, vol, del }) {
  const shape = [[ax, top]],
    far = r => (VALUE[o.profMain](r) / max[o.profMain]) * vol,
    back = r => (beside ? Math.max(4, (VALUE[o.profOther](r) / max[o.profOther]) * del) : 0);
  let was = null;
  for (const [q, r] of list) {
    const x = ax + way * Math.max(4, far(r));
    if (was !== null && was - q > 1) shape.push([ax, y(was) + rh], [ax, y(q)]);
    shape.push([x, y(q)], [x, y(q) + rh]);
    was = q;
  }
  for (const [q, r] of list.toReversed()) shape.push([ax - way * back(r), y(q) + rh], [ax - way * back(r), y(q)]);
  return shape;
}
