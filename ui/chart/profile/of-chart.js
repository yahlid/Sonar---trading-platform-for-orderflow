/* The volume profile that belongs to the chart itself. */

import { drawProfile } from './draw.js';
import { inParts } from '../status-line.js';
import { spot } from '../../common/canvas.js';
import { inside } from '../../drawings/touch.js';
import { backAfter } from '../../market/bars.js';
import { chart, options } from '../../state.js';
import { dayStart } from '../../time/session.js';
import { weekOf } from '../../time/zones.js';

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
