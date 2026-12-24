/* One chart on the page: its picture, the buttons on it, and the size filter above it. */

import { makeButtons } from '../app/chart-buttons.js';
import { pointers } from '../app/mouse.js';
import { resetView, syncBar } from '../app/toolbar.js';
import { tab } from '../app/workspaces.js';
import { button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { makeFilter } from '../heatmap/size-filter.js';
import { active, charts, setActive, use } from '../state.js';
import { arrange } from './arrange.js';
import { closeChart } from './modules.js';
import { dragModule } from './move.js';

export function makeCell(c) {
  const act = f => e => {
      activate(c);
      f(e);
    },
    el = (c.el = { act }),
    small = (sign, name, f) => {
      const b = button('', act(f), { title: name, ariaLabel: name });
      b.append(icon(sign));
      return b;
    };
  el.grab = small('grip', 'Drag to move this chart', () => {});
  el.grab.className = 'grab';
  dragModule(el.grab, () => 'c' + charts.indexOf(c));
  el.big = small('enlarge', 'Enlarge', () => enlarge(c));
  el.shut = small('close', 'Close this chart', () => closeChart(c));
  el.latest = small('latest', 'Back to the latest price', resetView);
  el.latest.className = 'latest';
  el.latest.hidden = true;
  el.mini = make('div', { className: 'mini' });
  const cv = (c.s.cv = make('canvas', { tabIndex: 0, ariaLabel: 'Price chart' }));
  el.cell = make(
    'div',
    { className: 'cell' },
    (el.filter = makeFilter(c)),
    (el.plot = make(
      'div',
      { className: 'plot' },
      cv,
      el.mini,
      make('div', { className: 'corner' }, el.grab, el.big, el.shut),
      el.latest,
      ...makeButtons(c, act),
    )),
  );
  el.cell.addEventListener('pointerdown', () => activate(c), true);
  new ResizeObserver(() => {
    c.s.dirty = c.s.resized = true;
  }).observe(cv);
  pointers(c, cv);
  syncBar(c);
  return el.cell;
}

export function activate(c) {
  if (active === c) return;
  setActive(c);
  use(c);
  arrange();
  syncBar(c);
}

function enlarge(c) {
  const t = tab(),
    i = charts.indexOf(c);
  t.max = t.max === i ? null : i;
  arrange();
}
