/* Marks for what happened to large orders. */

import { font, seg, text } from '../common/canvas.js';
import { fmt, short } from '../common/format.js';
import { covers } from '../market/cvd.js';
import { market } from '../market/data.js';
import { SURE, lasted, sizeOf } from '../market/order-events.js';
import { leastOf } from '../options.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';

/* One event in words: [what, how much and where, the details]. */
export function tell(e) {
  const who = e.d < 0 ? 'bid' : 'ask',
    at = fmt(e.p),
    time = (e.e || e.s) - e.t;
  if (e.k === 'add') return [`Large ${who} placed`, `${e.n} at ${at}`, e.x ? `${e.x} times the orders around it` : ''];
  if (e.k === 'stay')
    return [`Large ${who} still there`, `${e.n} at ${at}`, `for 5 minutes${e.f ? `, ${e.f} filled so far` : ''}`];
  if (e.k === 'fill')
    return [
      `Large ${who} filled`,
      `${e.f} traded at ${at}`,
      `after ${lasted(time)}, last showed ${e.n}${e.q < 100 ? `, ${100 - e.q}% pulled` : ''}`,
    ];
  if (e.k === 'pull')
    return [
      `Large ${who} pulled${time < 5000 ? ' quickly' : ''}`,
      `${e.n} at ${at}`,
      `after ${lasted(time)}, ${e.b ? `${e.b} tick${e.b === 1 ? '' : 's'} from` : 'right at'} the price${e.q ? `, ${e.q}% filled` : ''}${e.to ? `. Similar size appeared at ${fmt(e.to)}` : ''}`,
    ];
  return [
    `Possible iceberg, ${e.d < 0 ? 'buying' : 'selling'}`,
    `${e.f} traded at ${at}, showing ${e.n}`,
    `refilled ${e.r} times in ${lasted(time)}, ${SURE[e.c]} confidence`,
  ];
}

/* ---- marks on the Heatmap view ---- */
const MARK = {
  add: ['markAdd', 'evAdd'],
  pull: ['markPull', 'evPull'],
  fill: ['markFill', 'evFill'],
  ice: ['markIce', 'evIce'],
};

/* First the places are chosen, then other labels find room around them, then the marks are drawn on top. */
export function placeEvents(g, X, Y, t0, t1, pw, ph, taken) {
  const list = [],
    out = [],
    s = (settings.theme.scale * options.markNum) / 11,
    least = leastOf('orders'); // no mark for an order the filter hides
  for (let k = market.events.length - 1; k >= 0 && market.events[k].s > t0 - 36e5; k--) {
    const e = market.events[k],
      [on, col] = MARK[e.k] || [];
    if (
      !on ||
      !options[on] ||
      (options.markSize ? sizeOf(e) < options.markSize : !e.loud) ||
      Math.max(e.n, sizeOf(e)) < least ||
      (e.k === 'pull' && options.markNear && e.b > options.markNear)
    )
      continue;
    const t = e.k === 'add' ? e.t : e.k === 'ice' ? e.s : e.e,
      x = X(t),
      y = Y(e.p);
    if (t < t0 || t > t1 || x < 6 || x > pw || y < 8 || y > ph - 8) continue;
    list.push({ e, x, y, col: palette[col] });
  }
  list.sort((a, b) => (b.e.k === 'ice') - (a.e.k === 'ice') || sizeOf(b.e) - sizeOf(a.e) || a.e.i - b.e.i);
  font(g, options.markNum, 700);
  for (const m of list) {
    m.w = m.e.k === 'ice' ? 22 * s + g.measureText(short(m.e.f)).width : 16 * s;
    m.h = 16 * s;
    m.l = Math.min(m.x - 8 * s, pw - m.w - 2);
    const b = { x: m.l, y: m.y - m.h / 2, w: m.w, h: m.h };
    if (out.length > pw / 24 || covers(taken, b)) continue;
    taken.push(b);
    out.push(m);
  }
  return out;
}

export function drawEvents(g, out, X) {
  const s = (settings.theme.scale * options.markNum) / 11;
  font(g, options.markNum, 700);
  for (const { e, x, y, l, w, h, col } of out.reverse()) {
    if (e.k === 'ice')
      seg(
        g,
        col,
        [
          [Math.max(0, X(e.t)), y],
          [x, y],
        ],
        2,
      );
    g.fillStyle = palette.bg;
    g.globalAlpha = 0.88;
    g.beginPath();
    g.roundRect(l, y - h / 2, w, h, 3 * s);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = col;
    g.lineWidth = 1.2;
    g.stroke();
    const cx = l + 8 * s,
      a = 3.4 * s;
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    if (e.k === 'pull') {
      g.moveTo(cx - a, y - a);
      g.lineTo(cx + a, y + a);
      g.moveTo(cx + a, y - a);
      g.lineTo(cx - a, y + a);
    } else if (e.k === 'add') {
      g.moveTo(cx - a, y);
      g.lineTo(cx + a, y);
      g.moveTo(cx, y - a);
      g.lineTo(cx, y + a);
    } else if (e.k === 'fill') {
      g.moveTo(cx - a, y);
      g.lineTo(cx - a * 0.2, y + a * 0.85);
      g.lineTo(cx + a * 1.1, y - a * 0.9);
    } else {
      g.moveTo(cx - a, y - a * 0.1);
      g.lineTo(cx, y - a * 1.25);
      g.lineTo(cx + a, y - a * 0.1);
      g.moveTo(cx - a * 1.3, y + a * 0.9);
      g.lineTo(cx + a * 1.3, y + a * 0.9);
    } // a tip above a water line
    g.stroke();
    g.lineCap = 'butt';
    g.lineWidth = 1;
    if (e.k === 'ice') text(g, short(e.f), l + 17 * s, y + 0.5, col);
  }
  const m = chart.mouse,
    on = m && [...out].reverse().find(q => m.x >= q.l - 2 && m.x <= q.l + q.w + 2 && Math.abs(m.y - q.y) < q.h / 2 + 2);
  return on ? tell(on.e) : null;
}
