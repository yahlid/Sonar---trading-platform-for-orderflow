/* The volume profile. */

import { styled } from './candles.js';
import { backAfter } from './panes.js';
import { evened, growing, putTag, rowSize } from './scale.js';
import { inParts, shownAs } from './status-line.js';
import { font, rect, seg, spot, text } from '../common/canvas.js';
import { mix } from '../common/colors.js';
import { short, signed } from '../common/format.js';
import { clamp } from '../common/math.js';
import { inside } from '../drawings/touch.js';
import { barInto } from '../market/bars.js';
import { market } from '../market/data.js';
import { largeOnly, profileNodes, profileRows, valueArea } from '../market/value-area.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { dayStart } from '../time/session.js';
import { weekOf } from '../time/zones.js';

function profilePath(from, to, grp, share) {
  const last = chart.bars.length - 1,
    key = [chart.gen, options.frame, options.hours, market.contract, chart.bars[from].t, grp, share].join(),
    step = Math.max(1, Math.ceil((to - from) / 300));
  let r = growing.get(key);
  if (!r || r.step < step) {
    if (growing.size > 40) growing.clear();
    growing.set(key, (r = { at: from, step, rows: new Map(), list: [] }));
  }
  const now = rows => {
    let lo = Infinity,
      hi = -Infinity;
    const n = new Map();
    for (const [q, v] of rows) {
      n.set(q, v[0]);
      if (q < lo) lo = q;
      if (q > hi) hi = q;
    }
    return valueArea(n, lo, hi, share);
  };
  for (; r.at <= to && r.at < last; r.at++) {
    barInto(r.rows, chart.bars[r.at], grp);
    if ((r.at - from) % r.step === 0 && r.rows.size) r.list.push([r.at, now(r.rows)]);
  }
  const out = r.list.filter(p => p[0] <= to);
  if (to === last && r.at === last) {
    const rows = new Map([...r.rows].map(([q, v]) => [q, [...v]]));
    barInto(rows, chart.bars[last], grp);
    if (rows.size) out.push([last, now(rows)]);
  }
  return out;
}

/* Volume at each price, and how much more was bought or sold there. Everything starts at one upright line at ax:
   the volume on one side of it, the delta on the other side, or on top of the volume.
   way     1 when the volume grows to the right, -1 to the left
   vol del the longest bar of each, in pixels
   x0      where lines that are carried start; end(price, which) says where they stop
   at      the middle of bar i on the screen, for the lines that show how it was built
   Returns the outline of what was drawn, so that it can be clicked, and the prices of POC, VAH and VAL. */
export function drawProfile(g, from, to, Y, h, o, { ax, way = 1, vol, del, x0 = ax, end, at, col = k => palette[k] }) {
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
  const prof = o.profSoft >= 1 ? evened(real, lo, hi, Math.round(o.profSoft)) : real;
  let max = 1e-9,
    most = 1e-9;
  for (const r of prof.values()) {
    max = Math.max(max, r[0]);
    most = Math.max(most, Math.abs(r[1]));
  }
  const va = valueArea(new Map([...real].map(([q, r]) => [q, r[0]])), lo, hi, o.profVa / 100),
    rh = h * grp,
    apart = o.profGap && rh > 2.5 ? 1 : 0,
    bh = Math.max(1, rh - (rh > 4 ? 1 : 0)),
    vh = apart ? rh - 1 : rh + 0.3,
    y = q => Y((q + 1) * grp - 0.5),
    mid = q => y(q) + rh / 2,
    y0 = y(hi),
    y1 = y(lo) + rh,
    soft = o.profAlpha;
  const look = o.profLook,
    bars = look !== 'delta',
    over = look === 'delta' || o.profSide === 'over',
    back = look === 'both' && !over ? del : 0,
    side = d => col(d >= 0 ? 'profBuy' : 'profSell'),
    list = [...prof].filter(([q]) => y(q) < 1e4 && y(q) > -200).sort((a, b) => b[0] - a[0]),
    tip = ax + way * vol;
  const bar = (c, a, from, w, y, h) => rect(g, c, a * soft, way > 0 ? ax + from : ax - from - w, y, w, h),
    edge = r => (bars ? (r[0] / max) * vol : (Math.abs(r[1]) / most) * vol);
  const poc = (va.poc + 0.5) * grp - 0.5,
    prices = { poc: Math.round(poc), vah: (va.vah + 1) * grp - 1, val: va.val * grp },
    lines = [
      ['profPoc', 'POC', poc, mid(va.poc), o.profPocW, o.profDash, prices.poc],
      ['profVah', 'VAH', prices.vah, y(va.vah), o.profVahW, o.profVahD, prices.vah],
      ['profVal', 'VAL', prices.val, y(va.val) + rh, o.profValW, o.profValD, prices.val],
    ].map(l => [...l, Math.max(end(l[2], l[0]), ax, tip)]);
  if (o.profBox)
    rect(g, col('profValue'), 0.08, x0, y(va.vah), Math.max(lines[1][7], lines[2][7]) - x0, (va.vah - va.val + 1) * rh);
  if (bars)
    for (const [q, r] of list) {
      const part = r[0] / max,
        inside = q >= va.val && q <= va.vah,
        w = part * vol;
      if (look === 'split') {
        const s = ((r[2] - r[1]) / 2 / max) * vol,
          b = ((r[2] + r[1]) / 2 / max) * vol,
          a = inside ? 0.75 : 0.36;
        bar(col('profSell'), a, 0, s, y(q), vh);
        bar(col('profBuy'), a, s, b, y(q), vh);
        if (w - s - b > 0.5) bar(palette.dim, 0.4, s + b, w - s - b, y(q), vh);
      } else if (look === 'side' || o.sideColor) bar(side(r[1]), inside ? 0.55 : 0.24, 0, w, y(q), vh);
      else {
        const k = clamp((part - 0.35) * 2.4, 0, 1),
          c = col('profValue');
        bar(
          inside ? mix(mix(c, palette.text, 0.35), c, k) : col('profOut'),
          inside ? 0.5 + 0.32 * k : 0.42,
          0,
          w,
          y(q),
          vh,
        );
      }
    }
  if (bars && o.profLine) {
    const at = w => ax + way * w;
    g.strokeStyle = mix(palette.bg, palette.text, 0.75);
    g.globalAlpha = 0.7 * soft;
    g.beginPath();
    g.moveTo(ax, y0);
    let was = null;
    for (const [q, r] of list) {
      const x = at((r[0] / max) * vol);
      if (was !== null && was - q > 1) {
        g.lineTo(ax, y(was) + rh);
        g.lineTo(ax, y(q));
      }
      g.lineTo(x, y(q));
      g.lineTo(x, y(q) + rh);
      was = q;
    }
    g.lineTo(ax, y1);
    g.stroke();
    g.globalAlpha = 1;
  }
  if (look === 'delta') for (const [q, r] of list) bar(side(r[1]), 0.75, 0, (Math.abs(r[1]) / most) * vol, y(q), bh);
  if (look === 'both')
    for (const [q, r] of list) {
      const w = (Math.abs(r[1]) / most) * del;
      if (over) bar(side(r[1]), 0.9, 0, w, y(q), bh);
      else bar(side(r[1]), 0.85, -w, w, y(q), bh);
    }
  if (list.length)
    seg(g, palette.dim, [
      [Math.round(ax) + 0.5, y0],
      [Math.round(ax) + 0.5, y1],
    ]);
  const [high, low] = o.profNodes && bars ? profileNodes(prof, lo, hi) : [[], []],
    name = (s, x, y, c, right) => {
      font(g, 11, 600);
      const w = g.measureText(s).width + 6;
      rect(g, palette.bg, 0.8, right ? x - w : x, y - 7, w, 14);
      text(g, s, (right ? x - w : x) + 3, y + 0.5, c);
    };
  for (const [nodes, s, c] of [
    [high, 'HVN', col('profValue')],
    [low, 'LVN', palette.dim],
  ])
    for (const q of nodes) {
      if (Math.abs(q - va.poc) < 2 && s === 'HVN') continue;
      seg(
        g,
        c,
        [
          [ax, mid(q)],
          [tip, mid(q)],
        ],
        1.2,
        s === 'LVN' ? [2, 3] : [],
      );
      name(s, tip, mid(q), c, way > 0);
    }
  // how it was built: only when every trade counts, otherwise it would show something else than the bars
  if (at && !some && bars && (o.profDevPoc || o.profDevVa)) {
    const path = profilePath(from, to, grp, o.profVa / 100),
      step = (f, c, w) => {
        const pts = [];
        path.forEach(([i, v], n) => {
          const x = at(i),
            yy = f(v);
          if (n) pts.push([x, pts[pts.length - 1][1]]);
          pts.push([x, yy]);
        });
        if (pts.length > 1) seg(g, c, pts, w);
      };
    if (o.profDevVa) {
      step(v => y(v.vah), col('profVah'), 1.1);
      step(v => y(v.val) + rh, col('profVal'), 1.1);
    }
    if (o.profDevPoc) step(v => mid(v.poc), col('profPoc'), 1.6);
  }
  const drawn = bars ? lines.filter(l => o[l[0]]) : [];
  for (const [k, , , yy, w, d, , stop] of drawn) {
    const c = col(k),
      a = way > 0 ? ax : Math.min(x0, tip);
    if (k === 'profPoc') {
      seg(
        g,
        c,
        [
          [ax, yy],
          [tip, yy],
        ],
        w,
      );
      const thin = Math.max(1, w * 0.6);
      if (way > 0) {
        if (stop > tip)
          styled(
            g,
            c,
            [
              [tip, yy],
              [stop, yy],
            ],
            thin,
            d,
          );
      } else {
        if (a < tip)
          styled(
            g,
            c,
            [
              [a, yy],
              [tip, yy],
            ],
            thin,
            d,
          );
        if (stop > ax)
          styled(
            g,
            c,
            [
              [ax, yy],
              [stop, yy],
            ],
            thin,
            d,
          );
      }
    } else
      styled(
        g,
        c,
        [
          [a, yy],
          [stop, yy],
        ],
        w,
        d,
      );
  }
  if (o.profNums && rh >= 11) {
    font(g, Math.min(12, rh - 2));
    const as = o.profNumOf === 'share' ? v => ((Math.abs(v) / total) * 100).toFixed(1) + '%' : null;
    for (const [q] of list) {
      const r = real.get(q),
        at = mid(q) + 0.5,
        n = d => (as ? (d < 0 ? '−' : '+') + as(d) : signed(Math.round(d)));
      if (!r) continue;
      if (bars)
        text(g, as ? as(r[0]) : short(Math.round(r[0])), ax + way * 4, at, palette.text, way > 0 ? 'left' : 'right');
      if (back) text(g, n(r[1]), ax - way * 4, at, palette.text, way > 0 ? 'right' : 'left');
      else if (!bars) text(g, n(r[1]), ax + way * 4, at, palette.text, way > 0 ? 'left' : 'right');
    }
  }
  if (bars)
    for (const [k, s, , yy, , , p, stop] of lines) {
      if (o.profTag) name(`${s} ${shownAs(p)}`, stop, yy, col(k), true);
      if (o.profAxis) putTag({ y: yy, text: shownAs(p), bg: col(k), name: s });
    }
  if (o.profSum) {
    font(g, 11.5, 600);
    const s = `Volume ${short(Math.round(total))}`,
      d = `Delta ${signed(Math.round(net))}`,
      w = g.measureText(s).width,
      wd = g.measureText(d).width,
      x = way > 0 ? ax : ax - w - wd - 18;
    rect(g, palette.bg, 0.8, x, y1 + 5, w + wd + 18, 17);
    text(g, s, x + 4, y1 + 14, palette.text);
    text(g, d, x + w + 14, y1 + 14, side(net));
  }
  const shape = [[ax, y0]];
  let was = null;
  for (const [q, r] of list) {
    const x = ax + way * Math.max(4, edge(r));
    if (was !== null && was - q > 1) shape.push([ax, y(was) + rh], [ax, y(q)]);
    shape.push([x, y(q)], [x, y(q) + rh]);
    was = q;
  }
  for (const [q, r] of list.reverse()) {
    const x = ax - way * (back ? Math.max(4, (Math.abs(r[1]) / most) * del) : 0);
    shape.push([x, y(q) + rh], [x, y(q)]);
  }
  return { shape, ...prices };
}

/* The stretches of bars that get a profile of their own: one, or every day, week or group of bars that is on screen. */
function profileSpans(from, to) {
  const b = chart.bars,
    last = b.length - 1,
    kind = options.profFrom,
    day = i => [dayStart(i), i];
  if (kind === 'screen') return [[from, to]];
  if (kind === 'day') return [day(to)];
  if (kind === 'prior') {
    const a = dayStart(to);
    return a ? [day(a - 1)] : [];
  }
  if (kind === 'last') {
    let a = dayStart(to);
    for (let n = 1; n < options.profDays && a; n++) a = dayStart(a - 1);
    return [[a, to]];
  }
  const n = Math.max(2, Math.round(options.profEvery)),
    same =
      kind === 'bars'
        ? (i, j) => Math.floor(i / n) === Math.floor(j / n)
        : kind === 'weeks'
          ? (i, j) => weekOf(b[i]) === weekOf(b[j])
          : (i, j) => b[i].day === b[j].day,
    out = [];
  for (let e = to; e >= from && out.length < 80;) {
    let a = e,
      z = e;
    while (a && same(a - 1, e)) a--;
    while (z < last && same(z + 1, e)) z++;
    out.push([a, z]);
    e = a - 1;
  }
  return out.reverse();
}

/* The profile that belongs to the chart itself. */
export function chartProfile(g, from, to, X, Y, h, pw) {
  const w = chart.z.bars.w,
    both = options.profLook === 'both',
    parts = inParts(),
    way = options.profPlace === 'right' ? -1 : 1;
  chart.profNow = null;
  for (const [a, b] of profileSpans(from, to)) {
    const x1 = X(a),
      x2 = X(b) + w,
      wide = Math.min((pw * options.profWidth) / 100, parts ? (x2 - x1) * 0.94 : Infinity),
      share = both && options.profSide === 'left' ? options.profDelta / (100 + options.profDelta) : 0,
      del = both ? (share ? wide * share : (wide * options.profDelta) / 100) : 0,
      vol = share ? wide - del : wide,
      room = share ? del : 0;
    const ax = parts
        ? way < 0
          ? Math.min(x2, pw) - room - 1
          : Math.max(x1, 0) + room
        : way < 0
          ? pw - room - 1
          : options.profPlace === 'start' && options.profFrom !== 'screen'
            ? Math.max(x1, room)
            : room,
      own = parts ? x2 : way < 0 ? pw : ax + vol;
    const end = p => {
      if (options.profCarry === 'own') return own;
      if (options.profCarry === 'all') return pw;
      const m = backAfter(b, p);
      return m === null ? pw : Math.max(own, X(m) + w / 2);
    };
    const r = drawProfile(g, a, b, Y, h, options, {
      ax,
      way,
      vol,
      del,
      x0: way < 0 ? (parts ? Math.max(0, x1) : options.profCarry === 'own' ? ax - vol : 0) : ax,
      end,
      at: i => X(i) + w / 2,
    });
    if (!r) continue;
    chart.profNow = r;
    spot('profile', 2, (x, y) => inside(r.shape, x, y));
  }
}
