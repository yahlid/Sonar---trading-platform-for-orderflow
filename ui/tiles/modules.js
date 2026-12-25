/* The parts of the screen that can be added, moved, resized and closed, each on its own. Charts are added here too. */

import { VIEWS } from '../options.js';
import { toast } from '../common/toasts.js';
import { flush, persist } from '../app/saved.js';
import { NEXT, resetView, syncBar } from '../app/toolbar.js';
import { tab } from '../app/workspaces.js';
import { $ } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { item, openPop, title } from '../common/popup.js';
import { mouse } from '../drawings/hand.js';
import { rebuild } from '../market/bars.js';
import { closeCard } from '../settings/card.js';
import { active, charts, newChart, settings, use } from '../state.js';
import { areas, arrange, isShown, keepSizes, lookAt } from './arrange.js';
import { activate, makeCell } from './cell.js';
import { insert, leaves, neighbour, rename, without } from './tree.js';

/* w and h: how large one is when it opens at a side, or above or below something */
export const MODULES = {
  desk: { name: 'Practice trading', w: 190, h: 640 },
  dom: { name: 'DOM', w: 270, h: 320 },
  tape: { name: 'Tape', w: 168, h: 260 },
  events: { name: 'Events', w: 250, h: 240 },
  news: { name: 'News', w: 280, h: 260 },
  orders: { name: 'Notes and limits', w: 260, h: 260 },
  journal: { name: 'Journal', w: 300, h: 280 },
  list: { name: 'Indicators', w: 230, h: 300 },
};
const SIGNS = { list: 'indicators', desk: 'trade' }; // the others have the icon of their own name
const MANY = 6; // charts in one workspace
const VIEW_ICONS = { bars: 'chart', flow: 'heat', tpo: 'tpo' };

/* The size a panel opens with. */
export const sizeOf = (k, dir) => MODULES[k][dir === 'row' ? 'w' : 'h'];

export const isOpen = k => leaves(tab().tree).includes(k);

/* ---- panels ---- */
export function closeModule(k) {
  const t = tab();
  (t.was ||= {})[k] = neighbour(t.tree, k);
  t.tree = without(t.tree, k);
  arrange();
  persist();
}

function openModule(k) {
  const t = tab(),
    was = t.was?.[k];
  keepSizes();
  t.tree = put(k, was && leaves(t.tree).includes(was.target) ? was : placeFor(k));
  t.max = null;
}

/* At the right of everything; or below a tall panel when the charts would get too narrow. */
function placeFor(k) {
  const width =
      Math.max(...charts.map(c => c.el.cell.offsetLeft + c.el.cell.offsetWidth)) -
      Math.min(...charts.map(c => c.el.cell.offsetLeft)),
    panels = [...areas()]
      .filter(([id, b]) => id in MODULES && b.h >= 500)
      .sort((a, b) => b[1].h - a[1].h || a[1].x - b[1].x);
  return width - MODULES[k].w < 760 && panels.length
    ? { target: panels[0][0], side: 'bottom' }
    : { target: null, side: 'right' };
}

/* Puts a module at its place with the size that suits it. */
export function put(k, to, tree = tab().tree) {
  const flat = to.side === 'left' || to.side === 'right',
    box = $(to.target)?.getBoundingClientRect() || boxOf(to.target),
    span = flat ? box.width : box.height,
    own = MODULES[k] && !(to.target in MODULES);
  return insert(tree, k, to, own ? Math.min(sizeOf(k, flat ? 'row' : 'col'), span * 0.6) : span / 2, span);
}
const boxOf = id => (id ? charts[+id.slice(1)].el.cell : $('tiles')).getBoundingClientRect();

function toggleModule(k) {
  if (isShown(k)) return closeModule(k);
  if (!isOpen(k)) openModule(k);
  lookAt(k);
  arrange();
  if (!isShown(k)) {
    closeModule(k);
    toast(false, `No room for ${MODULES[k].name}`, 'Make the window wider, or close something else.');
  }
  persist();
}

/* ---- charts ---- */
function addChart(view) {
  const t = tab(),
    usual = settings.templates[settings.usual],
    base = usual?.o || NEXT[0],
    c = newChart({ ...base, view, frame: active.o.frame }, usual?.inds || []),
    by = 'c' + charts.indexOf(active),
    { width, height } = boxOf(by);
  flush();
  keepSizes();
  charts.push(c);
  t.charts.push({ o: c.o, inds: [] });
  t.max = null;
  $('tiles').append(makeCell(c));
  t.tree = put('c' + (charts.length - 1), { target: by, side: width > height * 1.2 ? 'right' : 'bottom' });
  use(c);
  rebuild();
  resetView();
  use(active);
  arrange();
  activate(c);
  syncBar(c);
  persist();
}

export function closeChart(c) {
  if (charts.length < 2) return;
  const t = tab(),
    i = charts.indexOf(c);
  flush();
  keepSizes();
  closeCard();
  mouse.picked = mouse.draft = mouse.measured = mouse.hover = mouse.over = mouse.moving = null;
  t.tree = rename(without(t.tree, 'c' + i), k => (/^c\d+$/.test(k) && +k.slice(1) > i ? 'c' + (+k.slice(1) - 1) : k));
  t.max = null;
  t.charts.splice(i, 1);
  charts.splice(i, 1);
  c.el.cell.remove();
  if (c === active) activate(charts[Math.max(0, i - 1)]);
  arrange();
  persist();
}

/* ---- the menu that adds one ---- */
const entry = (name, sign, act, more) => {
  const b = item('', act, more);
  b.append(icon(sign), name);
  return b;
};

export const addMenu = () => [
  title('Add'),
  ...Object.entries(VIEWS).map(([v, name]) =>
    entry(name, VIEW_ICONS[v], () => addChart(v), {
      disabled: charts.length >= MANY,
      title: charts.length >= MANY ? `At most ${MANY} charts in one workspace` : '',
    }),
  ),
  ...Object.entries(MODULES).map(([k, m]) =>
    entry(m.name, SIGNS[k] || k, () => toggleModule(k), {
      disabled: isShown(k),
      title: isShown(k) ? 'It is already open' : '',
    }),
  ),
];

export function setUpModules() {
  $('addButton').onclick = e => openPop(e.currentTarget, addMenu());
  for (const k in MODULES) {
    const b = $(k + 'Button');
    if (b) b.onclick = () => toggleModule(k);
  }
}
