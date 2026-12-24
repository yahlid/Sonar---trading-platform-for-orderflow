/* Placing, moving and changing drawings with the mouse. */

import { toast } from '../common/toasts.js';
import { WIDTHS } from '../app/frame.js';
import { setEnd } from '../app/move-chart.js';
import { spotAt } from '../common/canvas.js';
import { clamp } from '../common/math.js';
import { removeDrawing } from './edit.js';
import { cleanStyle } from './fields.js';
import { mouse, pickDrawing, setTool } from './hand.js';
import { changed } from './history.js';
import { drawingList } from './saved.js';
import { openDrawing } from './settings/card.js';
import { askText } from './settings/mini.js';
import { TOOL } from './tools.js';
import { touch } from './touch.js';
import { barAt, momentAt } from '../market/bars.js';
import { openTool } from '../settings/card.js';
import { active, chart, options, redraw, settings, use } from '../state.js';
import { nowMs } from '../time/zones.js';

/* A point on the chart. On bars it sits in the middle of a bar, and with the magnet on it catches the high, low, open or close nearby. */
export function pointAt(x, y, e, free) {
  const v = chart.geo;
  let t = v.T ? v.T(x) : nowMs(),
    p = Math.round(v.P(y));
  if (options.view !== 'bars' || free) return { t, p };
  const i = Math.floor(barAt(t)),
    b = chart.bars[i];
  t = momentAt(i + 0.5);
  if (settings.tools.magnet !== !!e?.ctrlKey && b) {
    let best = 26;
    for (const q of [b.h, b.l, b.o, b.c]) {
      const d = Math.abs(v.Y(q) - y);
      if (d < best) {
        best = d;
        p = q;
      }
    }
  }
  return { t, p };
}

/* With Shift a line stays level, upright or at 45 degrees. */
function straighten(a, x, y) {
  const [ax, ay] = [chart.geo.X(a.t), chart.geo.Y(a.p)],
    dx = x - ax,
    dy = y - ay;
  if (Math.abs(dy) < Math.abs(dx) * 0.4) return [x, ay];
  if (Math.abs(dx) < Math.abs(dy) * 0.4) return [ax, y];
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  return [ax + Math.sign(dx) * n, ay + Math.sign(dy) * n];
}

/* ---- the pointer. Each returns true when it belongs to a drawing rather than to moving the chart ---- */
export function drawingDown(c, x, y, e) {
  const v = chart.geo;
  if (!v || x > v.pw || y > v.ph) return false;
  if (!mouse.tool && e?.shiftKey && v.X && !touch(x, y)) setTool('ruler');
  if (mouse.tool === 'zoom') {
    mouse.draft = {
      c,
      zoom: [
        [x, y],
        [x, y],
      ],
    };
    return true;
  }
  if (mouse.tool === 'eraser') {
    const h = touch(x, y);
    if (h) removeDrawing(h.d);
    return !!h;
  }
  if (mouse.tool) {
    const t = TOOL[mouse.tool];
    if (!v.X && !t.only) {
      toast(false, 'Not on the TPO chart', 'Only horizontal lines fit there.');
      setTool(null);
      return false;
    }
    if (mouse.draft && mouse.draft.c !== c) mouse.draft = null;
    const a = pointAt(x, y, e, t.n < 0);
    if (e?.shiftKey && mouse.draft?.d.pts.length > 1 && t.n !== 1)
      Object.assign(
        a,
        pointAt(...straighten(mouse.draft.d.pts[mouse.draft.d.pts.length - 2], x, y), {
          ctrlKey: settings.tools.magnet,
        }),
      );
    if (!mouse.draft) {
      const d = { type: mouse.tool, pts: [a], ...cleanStyle(mouse.tool, settings.tools.look[mouse.tool]) };
      if (mouse.tool === 'sign') d.text = mouse.sign;
      else if ('text' in d && mouse.tool !== 'table') d.text = '';
      mouse.draft = { c, d, at: [x, y], placed: 1 };
      if (t.n === 1) finishDraft();
      else if (t.n >= 0) d.pts.push({ ...a });
    } else {
      const p = mouse.draft.d.pts,
        last = p[p.length - 2];
      if (t.n === 0 && last && Math.hypot(v.X(last.t) - x, v.Y(last.p) - y) < 6) {
        p.pop();
        finishDraft();
        return true;
      }
      p[p.length - 1] = a;
      mouse.draft.placed++;
      mouse.draft.at = [x, y];
      if (t.n > 0 && mouse.draft.placed >= t.n) finishDraft();
      else p.push({ ...a });
    }
    redraw();
    return true;
  }
  const h = touch(x, y),
    d = h?.d;
  if (!h || (h.part === 'inside' && d !== mouse.picked)) {
    if (mouse.picked) pickDrawing(null);
    return false;
  }
  if (d !== mouse.picked) pickDrawing(d, c);
  if (d.locked || settings.tools.lock) return false;
  if (e?.ctrlKey && h.part !== 'point') {
    const twin = JSON.parse(JSON.stringify(d));
    drawingList().splice(drawingList().indexOf(d), 0, twin);
  }
  mouse.moving = {
    d,
    i: h.part === 'point' ? h.i : -1,
    x,
    y,
    pts: d.pts.map(p => ({ ...p })),
    at: d.pts.map(p => [v.X ? v.X(p.t) : 0, v.Y(p.p)]),
    moved: false,
  };
  return true;
}

export function drawingMove(x, y, e) {
  if (mouse.draft) {
    if (mouse.draft.zoom) mouse.draft.zoom[1] = [x, y];
    else {
      const p = mouse.draft.d.pts,
        t = TOOL[mouse.draft.d.type];
      if (t.n < 0) {
        const l = p[p.length - 1];
        if (p.length < 600 && Math.hypot(chart.geo.X(l.t) - x, chart.geo.Y(l.p) - y) > 3)
          p.push({ t: chart.geo.T(x), p: chart.geo.P(y) });
      } else {
        if (e?.shiftKey && p.length > 1) [x, y] = straighten(p[p.length - 2], x, y);
        p[p.length - 1] = pointAt(x, y, e);
      }
    }
    chart.dirty = true;
    return true;
  }
  if (!mouse.moving) {
    const v = chart.geo,
      h = v && !mouse.tool && x < v.pw && y < v.ph ? touch(x, y) : null,
      d = h && (h.part !== 'inside' || h.d === mouse.picked) ? h.d : null;
    if (d !== mouse.over) {
      mouse.over = d;
      redraw();
    }
    if (d && active.s === chart && chart.cv.dataset.at === 'chart') chart.cv.dataset.at = 'pick';
    return false;
  }
  const m = mouse.moving,
    d = m.d,
    dx = x - m.x,
    dy = y - m.y;
  if (!m.moved && Math.hypot(dx, dy) < 3) return true;
  m.moved = true;
  const v = chart.geo;
  if (m.i >= 0) {
    if (e?.shiftKey && m.pts.length === 2 && v.X) [x, y] = straighten(m.pts[1 - m.i], x, y);
    const p = pointAt(x, y, e, TOOL[d.type].n < 0);
    d.pts[m.i] = d.type === 'hline' ? { t: m.pts[0].t, p: p.p } : d.type === 'vline' ? { t: p.t, p: m.pts[0].p } : p;
    if (d.type === 'long' || d.type === 'short') {
      const s = d.type === 'long' ? 1 : -1,
        q = d.pts;
      if (m.i === 0) q[2] = { t: p.t, p: q[2].p };
      if (m.i === 2) q[0] = { t: p.t, p: q[0].p };
      if (m.i === 1) q[1].p = s * Math.max(s * q[1].p, s * q[0].p + 1);
      if (m.i === 2) q[2].p = s * Math.min(s * q[2].p, s * q[0].p - 1);
      if (m.i === 0) q[0].p = s * clamp(s * p.p, s * q[2].p + 1, s * q[1].p - 1);
    }
  } else {
    const dp = Math.round(-dy / v.h),
      snap = options.view === 'bars' && v.w ? Math.round(dx / v.w) * v.w : dx;
    d.pts = m.pts.map((p, i) => ({ t: v.T ? v.T(m.at[i][0] + snap) : p.t, p: p.p + dp }));
  }
  redraw();
  return true;
}

export function drawingUp(x, y) {
  if (mouse.draft?.zoom) {
    const [a, b] = mouse.draft.zoom;
    mouse.draft = null;
    setTool(null);
    if (Math.abs(a[0] - b[0]) > 12) zoomTo(a, b);
    redraw();
    return;
  }
  if (mouse.draft) {
    const t = TOOL[mouse.draft.d.type];
    if (t.n < 0) finishDraft();
    else if (Math.hypot(x - mouse.draft.at[0], y - mouse.draft.at[1]) > 8) {
      const p = mouse.draft.d.pts;
      mouse.draft.placed++;
      mouse.draft.at = [x, y];
      if (t.n > 0 && mouse.draft.placed >= t.n) finishDraft();
      else p.push({ ...p[p.length - 1] });
    }
  }
  if (mouse.moving) {
    const m = mouse.moving;
    mouse.moving = null;
    if (m.moved) changed();
    else chart.dirty = true;
  }
}

/* A click that did not move the chart: chooses a filled drawing you clicked inside. */
export function drawingClick(c, x, y) {
  const h = touch(x, y);
  if (h) pickDrawing(h.d, c);
}

export function drawingTwice(c, x, y) {
  if (mouse.draft) {
    const p = mouse.draft.d?.pts;
    if (p && TOOL[mouse.draft.d.type].n === 0) {
      p.pop();
      finishDraft();
    }
    return true;
  }
  if (mouse.tool) return true;
  const h = chart.geo && x <= chart.geo.pw && y <= chart.geo.ph ? touch(x, y) : null,
    s = spotAt(x, y); // a drawing first, but a small mark inside a large drawing wins
  if (h && (h.part !== 'inside' || !s || s.rank > 1)) {
    pickDrawing(h.d, c);
    openDrawing(h.d);
    return true;
  }
  if (!s) return false;
  if (mouse.picked) pickDrawing(null);
  openTool(s.id);
  return true;
}

export function finishDraft() {
  const { c, d } = mouse.draft,
    t = TOOL[d.type];
  mouse.draft = null;
  if (t.n === 0) d.pts = d.pts.filter((p, i) => !i || p.t !== d.pts[i - 1].t || p.p !== d.pts[i - 1].p);
  if (t.n < 0) d.pts = d.pts.map(p => ({ t: Math.round(p.t), p: +p.p.toFixed(2) }));
  const same = t.n !== 1 && (d.pts.length < 2 || d.pts.every(p => p.t === d.pts[0].t && p.p === d.pts[0].p));
  if (same) {
    if (!settings.tools.keep) setTool(null);
    redraw();
    return;
  }
  if (d.type === 'ruler') {
    setTool(null);
    mouse.measured = { c, d };
    redraw();
    return;
  } // stays until the next click
  use(c);
  t.make?.(d);
  if (d.type === 'barspattern' && !d.data) {
    setTool(null);
    return;
  }
  if (!settings.tools.keep) setTool(null);
  drawingList().push(d);
  changed();
  pickDrawing(d, c);
  if (t.ask) askText(c);
}

export function clearMeasure() {
  if (!mouse.measured) return;
  mouse.measured = null;
  redraw();
}
/* Zoom to a box drawn on the chart. */
function zoomTo(a, b) {
  const v = chart.geo,
    z = chart.z[options.view],
    x0 = Math.min(a[0], b[0]),
    x1 = Math.max(a[0], b[0]),
    y0 = Math.min(a[1], b[1]),
    y1 = Math.max(a[1], b[1]),
    k = v.pw / (x1 - x0),
    w0 = z.w;
  if (!v.X) return;
  z.w = clamp(w0 * k, ...WIDTHS[options.view]);
  if (options.view === 'bars') chart.off += ((v.pw - x1) / w0) * -1;
  else setEnd(v.T(x1) - ((v.pw - chart.edge) / z.w) * 1000);
  if (y1 - y0 > 24) {
    chart.mid = v.P((y0 + y1) / 2);
    z.h = clamp((v.h * v.ph) / (y1 - y0), 0.002, 60);
    chart.auto = false;
  }
  chart.dirty = true;
}
