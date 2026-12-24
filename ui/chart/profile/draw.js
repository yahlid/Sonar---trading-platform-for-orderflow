/* Draws one volume profile. */

import { profilePath } from './path.js';
import { evened, putTag, rowSize } from '../scale.js';
import { shownAs } from '../status-line.js';
import { font, rect, seg, styled, text } from '../../common/canvas.js';
import { mix } from '../../common/colors.js';
import { short, signed } from '../../common/format.js';
import { clamp } from '../../common/math.js';
import { largeOnly, profileNodes, profileRows, valueArea } from '../../market/value-area.js';
import { palette } from '../../theme/palettes.js';

/* Volume at each price, and how much more was bought or sold there. Everything starts at one upright line at ax:
   the volume on one side of it, the delta on the other side, or on top of the volume.
   o       the settings: those of the chart or of a drawing
   way     1 when the volume grows to the right, -1 to the left
   vol del the longest bar of each, in pixels
   x0      where lines that are carried start; end(price, which) says where they stop
   at      the middle of bar i on the screen, for the lines that show how it was built
   Returns the outline of what was drawn, so that it can be clicked, and the prices of POC, VAH and VAL. */
export function drawProfile(g, from, to, Y, h, o, where) {
  const sums = addUp(from, to, h, o);
  if (!sums) return null;
  const p = placeRows(g, Y, h, o, sums, where);
  if (o.profBox) fillValueArea(p);
  if (p.bars) for (const row of p.list) volumeRow(p, row);
  if (p.bars && o.profLine) outline(p);
  if (o.profLook === 'delta' || o.profLook === 'both') for (const row of p.list) deltaRow(p, row);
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
  return { shape: shapeOf(p), ...p.prices };
}

/* ---- the numbers ---- */

/* real: what traded in every row, [volume, delta, volume of known side]. smooth: the same after smoothing, as it is drawn. */
function addUp(from, to, h, o) {
  const grp = rowSize(from, to, h, o),
    some = o.profMin > 1 || o.profMax > 0,
    real = some ? largeOnly(from, to, grp, o.profMin, o.profMax) : profileRows(from, to, grp);
  if (!real.size) return null;
  let lo = Infinity,
    hi = -Infinity,
    total = 0,
    net = 0;
  for (const [q, r] of real) {
    lo = Math.min(lo, q);
    hi = Math.max(hi, q);
    total += r[0];
    net += r[1];
  }
  const smooth = o.profSoft >= 1 ? evened(real, lo, hi, Math.round(o.profSoft)) : real;
  let max = 1e-9,
    most = 1e-9;
  for (const r of smooth.values()) {
    max = Math.max(max, r[0]);
    most = Math.max(most, Math.abs(r[1]));
  }
  const va = valueArea(new Map([...real].map(([q, r]) => [q, r[0]])), lo, hi, o.profVa / 100);
  return { grp, some, real, smooth, lo, hi, total, net, max, most, va };
}

/* ---- where everything goes ---- */
function placeRows(g, Y, h, o, sums, { ax, way = 1, vol, del, x0 = ax, end, col = k => palette[k] }) {
  const { grp, lo, hi, va, smooth } = sums,
    rh = h * grp,
    y = q => Y((q + 1) * grp - 0.5),
    mid = q => y(q) + rh / 2,
    bars = o.profLook !== 'delta',
    beside = o.profLook === 'both' && o.profSide !== 'over', // the delta stands on the other side of the line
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

function volumeRow(p, [q, r]) {
  const { o, max, vol, va, col, vh } = p,
    y = p.y(q),
    inside = q >= va.val && q <= va.vah,
    part = r[0] / max,
    w = part * vol;
  if (o.profLook === 'split') {
    const sold = ((r[2] - r[1]) / 2 / max) * vol,
      bought = ((r[2] + r[1]) / 2 / max) * vol,
      rest = w - sold - bought,
      alpha = inside ? 0.75 : 0.36;
    bar(p, col('profSell'), alpha, 0, sold, y, vh);
    bar(p, col('profBuy'), alpha, sold, bought, y, vh);
    if (rest > 0.5) bar(p, palette.dim, 0.4, sold + bought, rest, y, vh);
  } else if (o.profLook === 'side' || o.sideColor) bar(p, p.side(r[1]), inside ? 0.55 : 0.24, 0, w, y, vh);
  else if (!inside) bar(p, col('profOut'), 0.42, 0, w, y, vh);
  else {
    const k = clamp((part - 0.35) * 2.4, 0, 1), // more volume, stronger color
      c = col('profValue');
    bar(p, mix(mix(c, palette.text, 0.35), c, k), 0.5 + 0.32 * k, 0, w, y, vh);
  }
}

function deltaRow(p, [q, r]) {
  const alone = p.o.profLook === 'delta',
    w = (Math.abs(r[1]) / p.most) * (alone ? p.vol : p.del);
  bar(p, p.side(r[1]), alone ? 0.75 : p.beside ? 0.85 : 0.9, p.beside ? -w : 0, w, p.y(q), p.bh);
}

/* A line along the ends of the volume bars. */
function outline({ g, ax, way, max, vol, y, rh, list, top, bottom, o }) {
  g.strokeStyle = mix(palette.bg, palette.text, 0.75);
  g.globalAlpha = 0.7 * o.profAlpha;
  g.beginPath();
  g.moveTo(ax, top);
  let was = null;
  for (const [q, r] of list) {
    const x = ax + way * (r[0] / max) * vol;
    if (was !== null && was - q > 1) {
      g.lineTo(ax, y(was) + rh);
      g.lineTo(ax, y(q));
    }
    g.lineTo(x, y(q));
    g.lineTo(x, y(q) + rh);
    was = q;
  }
  g.lineTo(ax, bottom);
  g.stroke();
  g.globalAlpha = 1;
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
    [high, low] = profileNodes(p.smooth, p.lo, p.hi),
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
  const path = profilePath(from, to, grp, o.profVa / 100),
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
  const share = o.profNumOf === 'share' && (v => ((Math.abs(v) / total) * 100).toFixed(1) + '%'),
    volume = v => (share ? share(v) : short(Math.round(v))),
    delta = d => (share ? (d < 0 ? '−' : '+') + share(d) : signed(Math.round(d))),
    put = (s, dir, y) => text(g, s, ax + dir * 4, y, palette.text, dir > 0 ? 'left' : 'right');
  for (const [q] of list) {
    const r = real.get(q),
      y = mid(q) + 0.5;
    if (!r) continue;
    if (bars) put(volume(r[0]), way, y);
    if (beside) put(delta(r[1]), -way, y);
    else if (!bars) put(delta(r[1]), way, y);
  }
}

function summary({ g, ax, way, total, net, bottom, side }) {
  font(g, 11.5, 600);
  const s = `Volume ${short(Math.round(total))}`,
    d = `Delta ${signed(Math.round(net))}`,
    w = g.measureText(s).width,
    all = w + g.measureText(d).width + 18,
    x = way > 0 ? ax : ax - all;
  rect(g, palette.bg, 0.8, x, bottom + 5, all, 17);
  text(g, s, x + 4, bottom + 14, palette.text);
  text(g, d, x + w + 14, bottom + 14, side(net));
}

/* ---- the outline to click on: down along the volume, back up along the delta ---- */
function shapeOf({ list, ax, way, y, rh, top, bars, beside, max, most, vol, del }) {
  const shape = [[ax, top]],
    far = r => (bars ? r[0] / max : Math.abs(r[1]) / most) * vol,
    back = r => (beside ? Math.max(4, (Math.abs(r[1]) / most) * del) : 0);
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
