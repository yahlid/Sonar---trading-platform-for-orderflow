/* The volume profile. */

import { font, rect, seg, spot, text } from '../common/canvas.js';
import { mix } from '../common/colors.js';
import { fmt, short, signed } from '../common/format.js';
import { clamp, nice } from '../common/math.js';
import { DASH } from '../drawings/fields.js';
import { inside } from '../drawings/touch.js';
import { largeOnly, profileNodes, profileRows, valueArea } from '../market/value-area.js';
import { options } from '../state.js';
import { palette } from '../theme/palettes.js';
import { dayStart } from '../time/session.js';

/* Volume at each price, and how much more was bought or sold there. Everything starts at one upright line at ax:
   the volume on one side of it, the delta on the other side, or on top of the volume.
   way     1 when the volume grows to the right, -1 to the left
   vol del the longest bar of each, in pixels
   x0 x1   how far the lines at the busiest price and the value area are carried; pocEnd(price) can stop the first one sooner
   Returns the outline of what was drawn, so that it can be clicked. */
export function drawProfile(
  g,
  from,
  to,
  Y,
  h,
  o,
  { ax, way = 1, vol, del, x0 = ax, x1, pocEnd, col = k => palette[k] },
) {
  const grp = o.profRow || Math.max(1, nice(3 / h)),
    prof = o.profMin > 1 ? largeOnly(from, to, grp, o.profMin) : profileRows(from, to, grp);
  if (!prof.size) return null;
  let lo = Infinity,
    hi = -Infinity,
    max = 1,
    most = 1,
    total = 0,
    net = 0;
  for (const [q, r] of prof) {
    lo = Math.min(lo, q);
    hi = Math.max(hi, q);
    max = Math.max(max, r[0]);
    most = Math.max(most, Math.abs(r[1]));
    total += r[0];
    net += r[1];
  }
  const va = valueArea(new Map([...prof].map(([q, r]) => [q, r[0]])), lo, hi, o.profVa / 100),
    rh = h * grp,
    bh = Math.max(1, rh - (rh > 4 ? 1 : 0)),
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
    list = [...prof].filter(([q]) => y(q) < 1e4 && y(q) > -200).sort((a, b) => b[0] - a[0]);
  const bar = (c, a, from, w, y, h) => rect(g, c, a * soft, way > 0 ? ax + from : ax - from - w, y, w, h),
    edge = r => (bars ? (r[0] / max) * vol : (Math.abs(r[1]) / most) * vol);
  if (o.profBox) rect(g, col('profValue'), 0.08, x0, y(va.vah), x1 - x0, (va.vah - va.val + 1) * rh);
  if (bars)
    for (const [q, r] of list) {
      const part = r[0] / max,
        inside = q >= va.val && q <= va.vah,
        w = part * vol;
      if (look === 'split') {
        const s = ((r[2] - r[1]) / 2 / max) * vol,
          b = ((r[2] + r[1]) / 2 / max) * vol,
          a = inside ? 0.75 : 0.36;
        bar(col('profSell'), a, 0, s, y(q), rh + 0.3);
        bar(col('profBuy'), a, s, b, y(q), rh + 0.3);
        if (w - s - b > 0.5) bar(palette.dim, 0.4, s + b, w - s - b, y(q), rh + 0.3);
      } else if (look === 'side' || o.sideColor) bar(side(r[1]), inside ? 0.55 : 0.24, 0, w, y(q), rh + 0.3);
      else {
        const k = clamp((part - 0.35) * 2.4, 0, 1),
          c = col('profValue');
        bar(
          inside ? mix(mix(c, palette.text, 0.35), c, k) : col('profOut'),
          inside ? 0.5 + 0.32 * k : 0.42,
          0,
          w,
          y(q),
          rh + 0.3,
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
    tip = ax + way * vol,
    a = way > 0 ? ax : Math.min(x0, tip),
    z = way > 0 ? Math.max(x1, tip) : Math.max(x1, ax),
    dash = DASH[o.profDash],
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
  const poc = (va.poc + 0.5) * grp - 0.5,
    stop = pocEnd ? pocEnd(poc) : z;
  if (o.profPoc && bars) {
    const c = col('profPoc');
    seg(
      g,
      c,
      [
        [ax, mid(va.poc)],
        [tip, mid(va.poc)],
      ],
      o.profPocW,
    );
    if (way > 0 && stop > tip)
      seg(
        g,
        c,
        [
          [tip, mid(va.poc)],
          [stop, mid(va.poc)],
        ],
        Math.max(1, o.profPocW * 0.6),
        dash,
      );
    if (way < 0) {
      if (a < tip)
        seg(
          g,
          c,
          [
            [a, mid(va.poc)],
            [tip, mid(va.poc)],
          ],
          Math.max(1, o.profPocW * 0.6),
          dash,
        );
      if (stop > ax)
        seg(
          g,
          c,
          [
            [ax, mid(va.poc)],
            [stop, mid(va.poc)],
          ],
          Math.max(1, o.profPocW * 0.6),
          dash,
        );
    }
  }
  if (o.profArea && bars)
    for (const yy of [y(va.vah), y(va.val) + rh]) {
      g.globalAlpha = 0.8;
      seg(
        g,
        col('profValue'),
        [
          [a, yy],
          [z, yy],
        ],
        1,
        dash,
      );
      g.globalAlpha = 1;
    }
  if (o.profNums && rh >= 11) {
    font(g, Math.min(12, rh - 2));
    for (const [q, r] of list) {
      const at = mid(q) + 0.5;
      if (bars) text(g, short(Math.round(r[0])), ax + way * 4, at, palette.text, way > 0 ? 'left' : 'right');
      if (back) text(g, signed(Math.round(r[1])), ax - way * 4, at, palette.text, way > 0 ? 'right' : 'left');
      else if (!bars) text(g, signed(Math.round(r[1])), ax + way * 4, at, palette.text, way > 0 ? 'left' : 'right');
    }
  }
  if (o.profTag && bars)
    for (const [s, yy, c, p] of [
      ['POC', mid(va.poc), col('profPoc'), poc],
      ['VAH', y(va.vah), col('profValue'), (va.vah + 1) * grp - 1],
      ['VAL', y(va.val) + rh, col('profValue'), va.val * grp],
    ])
      name(`${s} ${fmt(Math.round(p))}`, s === 'POC' ? Math.max(stop, tip) : z, yy, c, true);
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
  return shape;
}

/* The profile that belongs to the chart itself. */
export function chartProfile(g, from, to, X, Y, h, pw) {
  let a = from,
    b = to;
  if (options.profFrom !== 'screen') {
    a = dayStart(to);
    if (options.profFrom === 'prior') {
      if (!a) return;
      b = a - 1;
      a = dayStart(b);
    }
  }
  const wide = (pw * options.profWidth) / 100,
    share =
      options.profLook === 'both' && options.profSide === 'left' ? options.profDelta / (100 + options.profDelta) : 0,
    del = options.profLook === 'both' ? (share ? wide * share : (wide * options.profDelta) / 100) : 0,
    vol = share ? wide - del : wide,
    room = share ? del : 0,
    way = options.profPlace === 'right' ? -1 : 1;
  const ax =
      way < 0
        ? pw - room - 1
        : options.profPlace === 'start' && options.profFrom !== 'screen'
          ? Math.max(X(a), room)
          : room,
    shape = drawProfile(g, a, b, Y, h, options, {
      ax,
      way,
      vol,
      del,
      x0: way < 0 ? (options.profExtend ? 0 : ax - vol) : ax,
      x1: way < 0 ? pw : options.profExtend ? pw : ax + vol,
    });
  if (shape) spot('profile', 2, (x, y) => inside(shape, x, y));
}
