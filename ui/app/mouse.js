/* What the mouse does on a chart: dragging, the wheel, clicks and keys. */

import { activate } from '../tiles/cell.js';
import { nearButtons } from './chart-buttons.js';
import { moveTime, setPriceHeight, zoomPrice, zoomTime } from './move-chart.js';
import { resetView } from './toolbar.js';
import { AXIS, plusX, seat } from '../chart/scale.js';
import { clamp } from '../common/math.js';
import { openPop, popAt, setPopAt } from '../common/popup.js';
import { mouse, pickDrawing, setTool } from '../drawings/hand.js';
import { clearMeasure, drawingClick, drawingDown, drawingMove, drawingTwice, drawingUp } from '../drawings/mouse.js';
import { drawingMenu } from '../drawings/settings/menu.js';
import { touch } from '../drawings/touch.js';
import { deskAt, deskDown, deskMove, deskUp } from '../trading/hand.js';
import { playback } from '../replay/replay.js';
import { chartMenu, plusMenu } from '../settings/chart-menu.js';
import { active, chart, charts, options, redraw, settings, use } from '../state.js';
import { TIME } from '../time/zones.js';

/* Does something with a chart that need not be the active one. */
function on(c, f) {
  use(c);
  const r = f();
  use(active);
  return r;
}

const placeOf = e => [seat(e.offsetX), e.offsetY];

const onPlus = (x, y) => {
  const v = chart.geo;
  if (!options.plus || !v || y >= v.ph || mouse.tool) return false;
  const a = plusX(v.ax ?? v.pw);
  return x >= a && x <= a + 18;
};

/* Which part of the canvas is under the pointer: the chart, the prices, the times, or the plus button beside the price. */
function partAt(x, y) {
  const v = chart.geo,
    ax = v?.ax ?? chart.cv.clientWidth - AXIS;
  if (y > (options.view === 'tpo' ? (v?.ph ?? chart.cv.clientHeight) : chart.cv.clientHeight - TIME)) return 'time';
  if (x >= ax && x < ax + AXIS) return 'price';
  return onPlus(x, y) ? 'plus' : 'chart';
}

/* The pointer of one chart is shown on the others at the same price and time. */
function share(s, x, y) {
  const v = s.geo;
  mouse.hover = x < v.pw && y < v.ph ? { s, p: Math.round(v.P(y)), t: v.T ? v.T(x) : null } : null;
  for (const q of charts) q.s.dirty = true;
}

const startDrag = (part, x, y, e) => ({
  part,
  x: e.clientX,
  y: e.clientY,
  lx: e.clientX,
  ly: e.clientY,
  h: chart.z[options.view].h,
  y0: y,
  free: !chart.auto,
  moved: false,
});

const dragPart = {
  price(drag, e) {
    const H = chart.geo.ph,
      at = y => H - y + H * 0.2;
    setPriceHeight((drag.h * at(Math.min(H, drag.y0 + e.clientY - drag.y))) / at(drag.y0));
  },
  time(drag, e, dx) {
    const pw = chart.pw,
      left = x => clamp(pw - x, 8, pw * 3),
      x = placeOf(e)[0];
    zoomTime(left(x) / left(x - dx));
  },
  chart(drag, e, dx, dy) {
    const h = chart.z[options.view].h,
      far = e.clientY - drag.y;
    moveTime(dx);
    if (drag.free) chart.mid += dy / h;
    else if (Math.abs(far) > 10) {
      drag.free = true;
      chart.auto = false;
      chart.mid += far / h;
    }
  },
};
dragPart.plus = dragPart.chart;

/* One step of a drag. Small shakes of the hand are still a click. */
function dragOn(drag, e) {
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 3) return;
    drag.moved = true;
  }
  const dx = e.clientX - drag.lx,
    dy = e.clientY - drag.ly;
  drag.lx = e.clientX;
  drag.ly = e.clientY;
  if (chart.mid !== null) dragPart[drag.part](drag, e, dx, dy);
}

function menuAt(c, e, x, y) {
  const at = { x: e.clientX, y: e.clientY },
    h = chart.geo && x < chart.geo.pw && y < chart.geo.ph && touch(x, y);
  if (h && h.part !== 'inside') {
    pickDrawing(h.d, c);
    return openPop(at, drawingMenu(h.d), 'menu keys');
  }
  setPopAt(at);
  openPop(popAt, chartMenu(c, { x, y }), 'menu keys');
}

function wheel(c, e) {
  e.preventDefault();
  activate(c);
  if (chart.mid === null) return;
  chart.moved = performance.now();
  const line = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1,
    dx = e.deltaX * line,
    dy = e.deltaY * line,
    f = Math.exp(-clamp(dy, -240, 240) * 0.0014),
    [x, y] = placeOf(e);
  if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) return moveTime(-(dx || dy));
  if (partAt(x, y) === 'price') return zoomPrice(f);
  zoomTime(f, e.ctrlKey ? clamp(x, 0, chart.pw) : null);
}

function key(e) {
  if (playback.now || e.altKey || e.ctrlKey || e.metaKey) return;
  const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key],
    k = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[e.key];
  if (step) moveTime(step * Math.max(24, chart.z[options.view].w));
  else if (k) zoomTime(k);
  else if (e.key === 'Home') resetView();
  else return;
  e.preventDefault();
}

export function pointers(c, cv) {
  let drag = null;
  const s = c.s,
    cursor = k => {
      if (cv.dataset.at !== k) cv.dataset.at = k;
    };
  cv.onpointerdown = e => {
    if (e.button) return;
    activate(c);
    const [x, y] = placeOf(e),
      had = mouse.measured,
      part = partAt(x, y);
    clearMeasure();
    cv.setPointerCapture(e.pointerId);
    if (had && !mouse.tool && !e.shiftKey) return;
    if (part === 'chart' && !mouse.tool && deskDown(x, y)) return;
    if (part === 'chart' && drawingDown(c, x, y, e)) return;
    drag = startDrag(part, x, y, e);
  };
  cv.onpointerup = cv.onpointercancel = e => {
    const was = drag,
      [x, y] = on(c, () => placeOf(e));
    drag = null;
    if (deskUp(x, y)) return;
    cursor(on(c, () => partAt(x, y)));
    if (!was) drawingUp(x, y);
    else if (was.moved || e.type === 'pointercancel') return;
    else if (was.part === 'chart') drawingClick(c, x, y);
    else if (was.part === 'plus') openPop({ x: e.clientX, y: e.clientY }, plusMenu({ x, y }), 'menu keys');
  };
  cv.onpointermove = e => {
    const [x, y] = on(c, () => placeOf(e));
    s.mouse = { x, y };
    s.dirty = true;
    s.moved = performance.now();
    nearButtons(c, y);
    if (s.geo && settings.sync && charts.length > 1) share(s, x, y);
    if (deskMove(y)) return cursor('price');
    if (drag) {
      dragOn(drag, e);
      if (drag.moved && drag.part === 'chart') cursor('hand');
      return;
    }
    cursor(on(c, () => (partAt(x, y) === 'chart' && !mouse.tool && deskAt(x, y)?.cursor) || partAt(x, y)));
    if (active === c) drawingMove(x, y, e);
  };
  cv.onpointerleave = () => {
    s.mouse = null;
    mouse.hover = null;
    nearButtons(c, null);
    redraw();
  };
  cv.ondblclick = e => {
    activate(c);
    const [x, y] = placeOf(e),
      part = partAt(x, y);
    if (part === 'plus' || (part === 'chart' && deskAt(x, y))) return;
    if (part === 'price' && !(chart.geo && y > chart.geo.ph)) fitAgain();
    else if (!drawingTwice(c, x, y)) resetView();
  };
  cv.oncontextmenu = e => {
    e.preventDefault();
    activate(c);
    if (mouse.tool || mouse.draft) return setTool(null);
    menuAt(c, e, ...placeOf(e));
  };
  cv.onkeydown = key;
  cv.addEventListener('wheel', e => wheel(c, e), { passive: false });
}

/* The price scale fits the chart by itself again. */
export function fitAgain() {
  chart.auto = chart.dirty = true;
  chart.fitPrice = options.view === 'flow';
}
