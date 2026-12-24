/* The buttons on top of a chart: moving and zooming at the bottom, the parts below the chart, and Auto on the price scale. */

import { fitAgain } from './mouse.js';
import { moveTime, zoomTime } from './move-chart.js';
import { persist } from './saved.js';
import { resetView, syncBar } from './toolbar.js';
import { button, make } from '../common/dom.js';
import { small } from '../common/controls.js';
import { openTool } from '../settings/card.js';
import { active, chart, options, redraw } from '../state.js';
import { TIME } from '../time/zones.js';

const NAMES = { volume: 'Volume', delta: 'Delta', cvd: 'CVD', stats: 'Bar statistics', best: 'Volume' };

/* act(f): does f after making this chart the active one. */
export function makeButtons(c, act) {
  const { el } = c,
    step = () => chart.pw * 0.25;
  el.nav = make(
    'div',
    { className: 'steer', role: 'group', ariaLabel: 'Move this chart' },
    small(
      'minus',
      'Zoom out',
      act(() => zoomTime(1 / 1.35)),
    ),
    small(
      'plus',
      'Zoom in',
      act(() => zoomTime(1.35)),
    ),
    small(
      'left',
      'Back in time',
      act(() => moveTime(step())),
    ),
    small(
      'next',
      'Forward in time',
      act(() => moveTime(-step())),
    ),
    small('reset', 'Reset chart view (Alt+R)', act(resetView)),
  );
  el.panes = make('div', { className: 'panes' });
  el.auto = button('Auto', act(fitAgain), { className: 'auto', title: 'Fit the price scale to the chart' });
  return [el.nav, el.panes, el.auto];
}

/* ---- the parts below the chart ---- */
const movable = () => options.view === 'bars' && options.paneOrder.split(',');

function movePane(id, step) {
  const shown = movable().filter(k => options[k]),
    order = movable(),
    other = shown[shown.indexOf(id) + step],
    a = order.indexOf(id),
    b = order.indexOf(other);
  [order[a], order[b]] = [order[b], order[a]];
  options.paneOrder = order.join();
  changed();
}

function closePane(id) {
  if (typeof id !== 'string') id.on = false;
  else if (id === 'best') options.pane = 'none';
  else options[id] = false;
  changed();
}

function changed() {
  persist();
  redraw();
  syncBar(active);
}

function paneButtons({ id, y, h }, act) {
  const shown = movable() ? movable().filter(k => options[k]) : [],
    at = shown.indexOf(id),
    name = NAMES[id] || id.name;
  return make(
    'div',
    { className: 'pane', style: `top:${y}px;height:${h}px` },
    make(
      'div',
      { className: 'tools' },
      ...(at > 0
        ? [
            small(
              'up',
              `Move ${name} up`,
              act(() => movePane(id, -1)),
            ),
          ]
        : []),
      ...(at >= 0 && at < shown.length - 1
        ? [
            small(
              'more',
              `Move ${name} down`,
              act(() => movePane(id, 1)),
            ),
          ]
        : []),
      small(
        'settings',
        `${name} settings`,
        act(() => openTool(id)),
      ),
      small(
        'close',
        `Close ${name}`,
        act(() => closePane(id)),
      ),
    ),
  );
}

/* After every drawing: the buttons follow what is on the chart now. */
export function syncButtons(c) {
  const { el, s } = c;
  if (!s.geo) return;
  const show = `${options.navBtn} ${options.paneBtn} ${options.autoBtn} ${s.auto}`,
    list = s.panes.filter(p => p.h > 24),
    now = `${show} ${s.geo.ph | 0} ${options.paneOrder} ${list.map(p => `${p.id.id || p.id}:${p.y | 0}:${p.h | 0}`)}`;
  if (el.shown === now) return;
  el.shown = now;
  el.nav.dataset.show = options.navBtn;
  el.nav.style.bottom = `${s.cv.clientHeight - s.geo.ph + 12}px`;
  el.panes.dataset.show = options.paneBtn;
  el.panes.replaceChildren(...list.map(p => paneButtons(p, el.act)));
  el.auto.dataset.show = options.autoBtn === 'moved' ? (s.auto ? 'never' : 'always') : options.autoBtn;
  el.auto.ariaPressed = s.auto;
}

/* Buttons that show when the mouse comes near them. */
export function nearButtons(c, y) {
  const { el, s } = c,
    ph = s.geo?.ph ?? 0;
  el.nav.classList.toggle('near', y !== null && y > ph - 110 && y < ph);
  s.panes.forEach((p, i) => el.panes.children[i]?.classList.toggle('near', y !== null && y >= p.y && y < p.y + p.h));
  el.auto.classList.toggle('near', y !== null && y > s.cv.clientHeight - TIME - 60);
}
