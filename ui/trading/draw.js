/* Your practice position and orders on the charts: a tag with small buttons, and a line to the price scale. */

import { account, desk, kindWords, openMoney } from './account.js';
import { attached, average, evenPrice, held, sideOf, sizeOf } from './fills.js';
import { hand } from './hand.js';
import { worth } from './setup.js';
import { putTag } from '../chart/scale.js';
import { shownAs } from '../chart/status-line.js';
import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { clamp } from '../common/math.js';
import { drawEntry } from '../journal/draw.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

const HIGH = 20,
  GAP = 4;

export const cash = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)} $`;
const signedSize = (side, n) => `${side > 0 ? '+' : '−'}${n}`;

export function drawDesk(g) {
  chart.desk = [];
  const s = account(),
    v = chart.geo,
    taken = [];
  if (s.lots.length && chart.last) {
    if (options.exMarks && v.X) for (const l of s.lots) drawEntry(g, v.X(l.t), v.Y(l.p), l.side);
    drawTag(g, taken, positionTag(s));
  }
  for (const o of s.orders) drawTag(g, taken, orderTag(s, o));
  const m = chart.mouse;
  if (desk.arm && m && m.x < v.pw && m.y < v.ph) {
    const { side, kind } = desk.arm;
    drawTag(g, taken, {
      p: Math.round(v.P(m.y)),
      color: palette.orderWait,
      words: `${side > 0 ? 'Buy' : 'Sell'} ${kindWords({ kind })}, click to place`,
      buttons: [],
      soft: true,
    });
  }
}

function positionTag(s) {
  const buttons = [
    !attached(s, 'sl') && ['SL', 'sl'],
    !attached(s, 'tp') && ['TP', 'tp'],
    attached(s, 'sl')?.p !== evenPrice(s) && ['BE', 'be'],
    ['X', 'flat'],
  ];
  return {
    p: average(s),
    color: palette.orderPos,
    words: `${signedSize(sideOf(s), held(s))} QTY | ${cash(openMoney(s))}`,
    buttons: buttons.filter(Boolean),
  };
}

const NAMES = { sl: 'SL', tp: 'TP' };

function orderTag(s, o) {
  const p = hand.order === o ? hand.p : o.p,
    n = sizeOf(s, o),
    even = o.role === 'sl' && o.p === evenPrice(s),
    result = (p - average(s)) * sideOf(s) * n * worth(),
    words = o.role
      ? `${even ? 'BE' : NAMES[o.role]} | ${signedSize(o.side, n)} ${kindWords(o)} | ${cash(result)}`
      : `${o.side > 0 ? 'Buy' : 'Sell'} ${n} ${kindWords(o)}`;
  return {
    ...{ p, words, order: o },
    color: { sl: palette.orderSl, tp: palette.orderTp }[o.role] || palette.orderWait,
    buttons: [...(o.role === 'sl' ? [['TS', 'trail', !!s.plan.trail]] : []), ['X', 'cancel']],
  };
}

/* One tag. When it would lie on another one it stands further to the left. */
function drawTag(g, taken, { p, color, words, buttons, order, soft }) {
  const v = chart.geo,
    y = Math.round(v.Y(p));
  if (y < 0 || y > v.ph) return;
  putTag({ y, text: shownAs(Math.round(p)), bg: color });
  font(g, 12, 600);
  const parts = [[words], ...buttons].map(([s, act, on]) => ({
      s,
      act,
      on,
      w: Math.round(g.measureText(s).width) + 14,
    })),
    all = parts.reduce((a, q) => a + q.w + GAP, -GAP),
    top = clamp(y - HIGH / 2, 0, v.ph - HIGH);
  let x = options.exSide === 'left' ? 8 : Math.max(8, Math.min(v.pw * 0.68, v.pw - all - 34));
  const near = q => Math.abs(q.top - top) < HIGH + 1 && x < q.x + q.all + GAP * 2 && x + all + GAP * 2 > q.x;
  for (let hit; (hit = taken.find(near));) {
    const left = hit.x - all - GAP * 2;
    if (left < 4) break;
    x = left;
  }
  taken.push({ top, x, all });
  seg(
    g,
    color,
    [
      [options.exWide ? 0 : x, y + 0.5],
      [v.pw, y + 0.5],
    ],
    soft ? 1 : 1.6,
    soft ? [4, 4] : [],
  );
  if (order) chart.desk.push({ x, y: y - 5, w: v.pw - x, h: 10, order, cursor: 'price' });
  for (const q of parts) {
    const lit = q.on ? palette.text : color;
    rect(g, palette.bg, 1, x - 1, top - 1, q.w + 2, HIGH + 2); // so that nothing behind it shows between the parts
    rect(g, lit, 1, x, top, q.w, HIGH);
    text(g, q.s, x + q.w / 2, top + HIGH / 2 + 0.5, ink(lit), 'center');
    if (!soft)
      chart.desk.push({
        x,
        y: top,
        w: q.w,
        h: HIGH,
        order,
        act: q.act,
        cursor: q.act ? 'pick' : order ? 'price' : 'chart',
      });
    x += q.w + GAP;
  }
}
