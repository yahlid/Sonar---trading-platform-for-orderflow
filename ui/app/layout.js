/* One or more charts next to each other. */

import { pointers } from './mouse.js';
import { flush, persist } from './saved.js';
import { resetView, syncBar } from './toolbar.js';
import { LAYOUTS, cleanTab, openTab, tab } from './workspaces.js';
import { $, button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { clamp } from '../common/math.js';
import { item, openPop, rule, title } from '../common/popup.js';
import { makeFilter } from '../heatmap/size-filter.js';
import { market } from '../market/data.js';
import { active, chart, charts, options, redraw, setActive, setCharts, settings, use } from '../state.js';

function setLayout(k) {
  flush();
  const t = tab();
  t.layout = k;
  Object.assign(t, cleanTab(t));
  setCharts([]);
  openTab(settings.tab);
}

const toggle = (label, get, set) => {
  const b = make('input', {
    type: 'checkbox',
    checked: get(),
    onchange() {
      set(b.checked);
      persist();
      redraw();
    },
  });
  return make('label', { className: 'row' }, b, label);
};

/* ---- one chart cell ---- */
export function makeCell(c) {
  const el = (c.el = {}),
    act = f => e => {
      activate(c);
      f(e);
    };
  el.big = button(
    '',
    act(() => enlarge(c)),
    { className: 'corner', title: 'Enlarge' },
  );
  el.big.append(icon('enlarge'));
  el.latest = button('', act(resetView), { className: 'latest', hidden: true, title: 'Back to the latest price' });
  el.latest.append(icon('latest'));
  el.auto = button(
    'Auto',
    act(() => {
      chart.auto = chart.dirty = true;
      chart.fitPrice = options.view === 'flow';
    }),
    { className: 'auto', hidden: true, title: 'Fit the price scale to the chart again' },
  );
  el.mini = make('div', { className: 'mini' });
  const cv = (c.s.cv = make('canvas', { tabIndex: 0, ariaLabel: 'Price chart' }));
  el.cell = make(
    'div',
    { className: 'cell' },
    (el.filter = makeFilter(c)),
    make('div', { className: 'plot' }, cv, el.mini, el.big, el.latest, el.auto),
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

/* ---- arranging charts and side panels ---- */
let asked = ''; // the panel opened last: it gets its place first when the window is too narrow for all of them

export function arrange() {
  const t = tab(),
    L = LAYOUTS[t.layout],
    box = $('charts'),
    one = t.max !== null && charts[t.max];
  box.style.gridTemplateColumns = one ? 'minmax(0,1fr)' : t.cols.map(f => `minmax(0,${f}fr)`).join(' ');
  box.style.gridTemplateRows = one ? 'minmax(0,1fr)' : t.rows.map(f => `minmax(0,${f}fr)`).join(' ');
  charts.forEach((c, i) => {
    c.el.cell.hidden = !!one && one !== c;
    c.el.cell.style.gridArea = one ? '1/1/2/2' : L.cells[i];
    c.el.cell.classList.toggle('active', c === active && charts.length > 1 && !one);
    c.el.big.title = one ? 'Show all charts' : 'Enlarge';
    c.el.big.ariaPressed = !!one;
    c.el.big.hidden = charts.length < 2;
    c.s.dirty = true;
  });
  let room = $('charts').parentElement.clientWidth - 90 - 340 * (one ? 1 : L.cols);
  const spare = room + 44 + 190 * (one ? 1 : L.cols),
    at = t.row.indexOf('charts');
  $('charts').style.order = at; // spare: when the charts make themselves small for a panel you just opened
  for (const k of [...t.row].sort((a, b) => (b === asked) - (a === asked)))
    if (k !== 'charts') {
      const p = t.panels[k],
        e = $(k),
        i = t.row.indexOf(k),
        must = p.on && k === asked && spare >= 200,
        on = must || (p.on && room >= p.w),
        wide = must ? Math.min(p.w, spare) : p.w;
      if (on) room -= wide;
      e.hidden = !on;
      e.style.order = i;
      e.style.width = wide + 'px';
      e.classList.toggle('leftSide', i < at);
      $(k + 'Button').setAttribute('aria-pressed', on);
    }
  market.dirty = true;
  requestAnimationFrame(gutters);
}

function gutters() {
  $('charts')
    .querySelectorAll('.gutter')
    .forEach(g => g.remove());
  const t = tab(),
    L = LAYOUTS[t.layout];
  if (t.max !== null || charts.length < 2) return;
  const box = $('charts').getBoundingClientRect(),
    add = (list, k, across) => {
      const total = list.reduce((a, b) => a + b),
        span = across ? box.width : box.height,
        pos = (list.slice(0, k).reduce((a, b) => a + b) / total) * span,
        g = make('div', { className: 'gutter ' + (across ? 'v' : 'h') });
      g.style[across ? 'left' : 'top'] = pos - 4 + 'px';
      if (!across && t.layout === 'left') g.style.left = (t.cols[0] / (t.cols[0] + t.cols[1])) * box.width + 'px';
      g.onpointerdown = e => {
        g.setPointerCapture(e.pointerId);
        const from = across ? e.clientX : e.clientY,
          a = list[k - 1],
          b = list[k];
        g.onpointermove = m => {
          const d = (((across ? m.clientX : m.clientY) - from) / span) * total,
            v = clamp(a + d, (a + b) * 0.15, (a + b) * 0.85);
          list[k - 1] = v;
          list[k] = a + b - v;
          const f = list.map(q => `minmax(0,${q}fr)`).join(' ');
          $('charts').style[across ? 'gridTemplateColumns' : 'gridTemplateRows'] = f;
          g.style[across ? 'left' : 'top'] = pos - 4 + ((v - a) / total) * span + 'px';
        };
        g.onpointerup = g.onpointercancel = () => {
          g.onpointermove = null;
          persist();
          arrange();
        };
      };
      $('charts').append(g);
    };
  for (let k = 1; k < L.cols; k++) add(t.cols, k, true);
  for (let k = 1; k < L.rows; k++) add(t.rows, k, false);
}

export function setAsked(value) {
  return (asked = value);
}

export function setUpLayout() {
  $('layoutButton').onclick = e =>
    openPop(e.currentTarget, [
      title('Charts on screen'),
      ...Object.entries(LAYOUTS).map(([k, l]) => {
        const pic = make(
          'span',
          { className: 'pic' },
          ...l.cells.map(c => {
            const i = make('i');
            i.style.gridArea = c;
            return i;
          }),
        );
        const b = item('', () => setLayout(k), { ariaPressed: tab().layout === k });
        b.append(pic, l.name);
        return b;
      }),
      rule(),
      toggle(
        'Show my pointer on every chart',
        () => settings.sync,
        v => (settings.sync = v),
      ),
      item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () =>
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
      ),
    ]);
  addEventListener('resize', arrange);
}
