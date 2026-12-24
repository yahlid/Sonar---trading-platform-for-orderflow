/* Moving and zooming charts. */

import { WIDTHS } from './frame.js';
import { activate } from './layout.js';
import { resetView } from './toolbar.js';
import { AXIS } from '../chart/scale.js';
import { clamp } from '../common/math.js';
import { openPop, popAt, setPopAt } from '../common/popup.js';
import { mouse, pickDrawing, setTool } from '../drawings/hand.js';
import { clearMeasure, drawingClick, drawingDown, drawingMove, drawingTwice, drawingUp } from '../drawings/mouse.js';
import { drawingMenu } from '../drawings/settings.js';
import { touch } from '../drawings/touch.js';
import { playback } from '../replay/replay.js';
import { chartMenu } from '../settings/chart-menu.js';
import { active, chart, charts, options, redraw, settings, use } from '../state.js';
import { TIME, nowMs } from '../time/zones.js';

export const setEnd = e => {
  const now = nowMs();
  if (e >= now) {
    chart.end = null;
    chart.ahead = Math.min(e - now, ((chart.edge * 0.8) / chart.z.flow.w) * 1000);
  } else {
    chart.end = e;
    chart.ahead = 0;
  }
};

function zoomTime(k, at = null) {
  const v = options.view,
    z = chart.z[v],
    w0 = z.w,
    pw = chart.pw;
  if (!pw) return;
  const w = (z.w = clamp(w0 * k, ...WIDTHS[v]));
  if (v === 'bars') {
    const was = chart.off;
    chart.off += (pw - (at ?? pw)) * (1 / w - 1 / w0);
    if (at === null && was > 0) chart.off = Math.min(was, Math.max(pw * 0.22, was * w0) / w);
  } // empty space at the right never takes over the picture
  else if (v === 'flow') {
    if (chart.end !== null || at !== null) {
      const x = (at ?? pw) - chart.edge,
        end = chart.end ?? nowMs() + chart.ahead;
      setEnd(end + x * 1000 * (1 / w0 - 1 / w));
    } else chart.ahead = Math.min(chart.ahead, (Math.max(chart.edge * 0.2, (chart.ahead / 1000) * w0) / w) * 1000);
    if (chart.auto) chart.fitPrice = true;
  } else if (at !== null) chart.tx = at - pw + 34 - ((at - pw + 34 - chart.tx) * w) / w0;
  else if (chart.tx > 0) chart.tx *= w / w0;
  chart.dirty = true;
}

function moveTime(px) {
  const z = chart.z[options.view];
  if (options.view === 'flow') {
    if (chart.edge) setEnd((chart.end ?? nowMs() + chart.ahead) - (px / z.w) * 1000);
  } else if (options.view === 'tpo') chart.tx = Math.max(chart.tx + px, -chart.pw * 0.8);
  else chart.off -= px / z.w;
  chart.dirty = true;
}

function zoomPrice(k) {
  const z = chart.z[options.view];
  if (chart.mid === null) return;
  z.h = clamp(z.h * k, 0.002, 60);
  chart.auto = false;
  chart.dirty = true;
}

/* Which part of the canvas is under the pointer: the chart, the prices, or the times. */
function partAt(x, y) {
  const v = chart.geo,
    W = chart.cv.clientWidth,
    H = chart.cv.clientHeight,
    ax = v?.ax ?? W - AXIS;
  return y > (options.view === 'tpo' ? (v?.ph ?? H) : H - TIME) ? 'time' : x >= ax && x < ax + AXIS ? 'price' : 'chart';
}

export function pointers(c, cv) {
  let drag = null;
  const s = c.s,
    inside = e => {
      activate(c);
      return [e.offsetX, e.offsetY];
    },
    cursor = k => {
      if (cv.dataset.at !== k) cv.dataset.at = k;
    };
  cv.onpointerdown = e => {
    if (e.button) return;
    const [x, y] = inside(e),
      had = mouse.measured,
      part = partAt(x, y);
    clearMeasure();
    cv.setPointerCapture(e.pointerId);
    if (had && !mouse.tool && !e.shiftKey) return;
    if (part === 'chart' && drawingDown(c, x, y, e)) return;
    drag = {
      part,
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      h: chart.z[options.view].h,
      from: x,
      y0: y,
      free: !chart.auto,
      moved: false,
    };
  };
  cv.onpointerup = cv.onpointercancel = e => {
    const was = drag;
    drag = null;
    cursor(partAt(e.offsetX, e.offsetY));
    if (!was) drawingUp(e.offsetX, e.offsetY);
    else if (!was.moved && was.part === 'chart') drawingClick(c, e.offsetX, e.offsetY);
  };
  cv.onpointermove = e => {
    s.mouse = { x: e.offsetX, y: e.offsetY };
    s.dirty = true;
    s.moved = performance.now();
    const v = s.geo;
    if (v && settings.sync && charts.length > 1) {
      use(c);
      mouse.hover =
        e.offsetX < v.pw && e.offsetY < v.ph
          ? { s, p: Math.round(v.P(e.offsetY)), t: v.T ? v.T(e.offsetX) : null }
          : null;
      use(active);
      for (const q of charts) q.s.dirty = true;
    }
    if (!drag) {
      use(c);
      const part = partAt(e.offsetX, e.offsetY);
      cursor(part);
      use(active);
      if (active === c) drawingMove(e.offsetX, e.offsetY, e);
      return;
    }
    const dx = e.clientX - drag.lx,
      dy = e.clientY - drag.ly,
      far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (!drag.moved && far <= 3) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.lx = drag.x;
      drag.ly = drag.y;
      return cv.onpointermove(e);
    }
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    if (chart.mid === null) return;
    if (drag.part === 'price') {
      const H = chart.geo.ph,
        at = y => H - y + H * 0.2,
        k = at(Math.min(H, drag.y0 + e.clientY - drag.y)) / at(drag.y0);
      chart.z[options.view].h = clamp(drag.h * k, 0.002, 60);
      chart.auto = false;
    } else if (drag.part === 'time') {
      const pw = chart.pw,
        left = x => clamp(pw - x, 8, pw * 3);
      zoomTime(left(e.offsetX) / left(e.offsetX - dx));
    } else {
      cursor('hand');
      moveTime(dx);
      if (drag.free) chart.mid += dy / chart.z[options.view].h;
      else if (Math.abs(e.clientY - drag.y) > 10) {
        drag.free = true;
        chart.auto = false;
        chart.mid += (e.clientY - drag.y) / chart.z[options.view].h;
      }
    }
  };
  cv.onpointerleave = () => {
    s.mouse = null;
    mouse.hover = null;
    redraw();
  };
  cv.ondblclick = e => {
    const [x, y] = inside(e),
      part = partAt(x, y);
    if (part === 'price' && !(chart.geo && y > chart.geo.ph)) {
      chart.auto = chart.dirty = true;
      chart.fitPrice = options.view === 'flow';
    } else if (!drawingTwice(c, x, y)) resetView();
  };
  cv.oncontextmenu = e => {
    e.preventDefault();
    const [x, y] = inside(e);
    if (mouse.tool || mouse.draft) {
      setTool(null);
      return;
    }
    const h = chart.geo && x < chart.geo.pw && y < chart.geo.ph && touch(x, y);
    if (h && h.part !== 'inside') {
      pickDrawing(h.d, c);
      return openPop({ x: e.clientX, y: e.clientY }, drawingMenu(h.d), 'menu keys');
    }
    setPopAt({ x: e.clientX, y: e.clientY });
    openPop(popAt, chartMenu(c, { x, y }), 'menu keys');
  };
  cv.onkeydown = e => {
    if (playback.now || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key],
      k = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[e.key];
    if (step) moveTime(step * Math.max(24, chart.z[options.view].w));
    else if (k) zoomTime(k);
    else if (e.key === 'Home') resetView();
    else return;
    e.preventDefault();
  };
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      activate(c);
      if (chart.mid === null) return;
      chart.moved = performance.now();
      const line = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1,
        dx = e.deltaX * line,
        dy = e.deltaY * line,
        f = Math.exp(-clamp(dy, -240, 240) * 0.0014);
      if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) return moveTime(-(dx || dy));
      if (partAt(e.offsetX, e.offsetY) === 'price') return zoomPrice(f);
      zoomTime(f, e.ctrlKey ? clamp(e.offsetX, 0, chart.pw) : null);
    },
    { passive: false },
  );
}
