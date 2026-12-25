/* Draws what changed, on every picture of the screen. */

import { syncButtons } from './chart-buttons.js';
import { drawView } from '../chart/view.js';
import { $ } from '../common/dom.js';
import { fmt } from '../common/format.js';
import { tickJournal } from '../journal/panel.js';
import { tickDesk } from '../trading/panel.js';
import { market } from '../market/data.js';
import { eventsDue } from '../market/order-events.js';
import { drawLadder } from '../panels/dom.js';
import { renderEvents } from '../panels/events.js';
import { drawIndicatorList } from '../panels/indicators.js';
import { drawTape } from '../panels/tape.js';
import { chart, each, options } from '../state.js';

let eventsAt = 0;
let acted = 0;
export function frame() {
  requestAnimationFrame(frame); // first, so one failed drawing cannot freeze the app
  each(c => {
    const here =
        chart.geo && chart.last
          ? Math.abs(chart.last[1] - chart.mid) * chart.z[options.view].h < chart.geo.ph / 2
          : true,
      live =
        here &&
        (options.view === 'bars' ? chart.off > -1 : options.view === 'flow' ? chart.end === null : chart.tx < 60);
    if (c.el.latest.hidden !== live) c.el.latest.hidden = live;
    // a picture that is slow to draw (many hours on screen) is drawn less often, but quickly while you move it
    const t0 = performance.now(),
      busy = t0 - Math.max(chart.moved || 0, acted) < 600;
    if (
      !chart.dirty ||
      c.el.cell.hidden ||
      (chart.cost > 12 && !chart.resized && t0 - chart.drawn < Math.min(1000, chart.cost * (busy ? 0.5 : 6)))
    )
      return;
    chart.dirty = false;
    if (chart.tpo && chart.cv.clientWidth > 160 && chart.cv.clientHeight > 90) {
      drawView();
      syncButtons(c);
    }
    chart.drawn = performance.now();
    const took = chart.drawn - t0;
    chart.cost = Math.min(took, chart.took ?? took);
    chart.took = took;
    chart.resized = false; // one slow drawing alone does not count
  });
  if (market.dirty) {
    market.dirty = false;
    drawLadder();
    drawTape();
    drawIndicatorList();
    tickJournal();
    tickDesk();
    if (eventsDue && performance.now() - eventsAt > 400) {
      eventsAt = performance.now();
      renderEvents();
    }
    if (chart.last) $('last').textContent = fmt(chart.last[1]);
  }
}

/* ---- moving a chart ----
   Wheel: stretch time, the right edge stays. With Ctrl: around the pointer. With Shift, or sideways: scroll through time.
   Drag the chart: move it any way. Drag or wheel on the prices: stretch prices around the middle. Drag or wheel on the times: stretch time.
   Double-click the prices: fit them again. Double-click a tool, a drawing or a chart below: its settings. Double-click an empty place: back to the start view. */
export const WIDTHS = { bars: [1.2, 420], flow: [0.03, 80], tpo: [1, 40] };

export function setUpFrame() {
  for (const k of ['pointerdown', 'pointerup', 'keydown', 'input', 'change', 'click'])
    addEventListener(
      k,
      () => {
        acted = performance.now();
      },
      true,
    ); // what you do yourself shows at once
}
