/* Puts every module at its place, and the lines between them that change their sizes. */

import { persist } from '../app/saved.js';
import { tab } from '../app/workspaces.js';
import { $, make } from '../common/dom.js';
import { clamp } from '../common/math.js';
import { market } from '../market/data.js';
import { active, charts } from '../state.js';
import { MODULES } from './modules.js';
import { isChart, leaves, measure, settle, without } from './tree.js';

let asked = ''; // the panel opened last keeps its place when the window is too narrow for all of them
let plan = { boxes: new Map(), lines: [] };

export const lookAt = k => (asked = k);
export const isShown = k => plan.boxes.has(k);
export const areas = () => plan.boxes;
const elementOf = id => (isChart(id) ? charts[+id.slice(1)].el.cell : $(id));

/* Where everything would stand with this tree. */
export function planOf(tree) {
  const box = $('tiles'),
    gap = parseFloat(getComputedStyle(box).columnGap) || 0;
  return measure(tree, { w: box.clientWidth, h: box.clientHeight }, gap, asked);
}

/* An enlarged chart takes the room of the other charts; the panels stay. */
function treeNow() {
  const { tree, max } = tab();
  if (max === null || !charts[max]) return tree;
  return leaves(tree)
    .filter(id => isChart(id) && id !== 'c' + max)
    .reduce(without, tree);
}

export function setPlace(e, b) {
  e.style.left = b.x + 'px';
  e.style.top = b.y + 'px';
  e.style.width = b.w + 'px';
  e.style.height = b.h + 'px';
}

/* The sizes on screen become the saved ones. Before every change made by hand, but not when only the window gets smaller. */
export function keepSizes() {
  if (tab().max === null) settle(plan.lines);
}

function place() {
  plan = planOf(treeNow());
  for (const id of [...charts.map((_, i) => 'c' + i), ...Object.keys(MODULES)]) {
    const e = elementOf(id),
      b = plan.boxes.get(id);
    e.hidden = !b;
    if (b) setPlace(e, b);
  }
  market.dirty = true;
}

export function arrange() {
  place();
  const many = plan.boxes.size > 1,
    max = tab().max;
  charts.forEach((c, i) => {
    const { cell, big, grab, shut } = c.el;
    cell.classList.toggle('active', c === active && charts.length > 1 && max === null);
    big.title = big.ariaLabel = max === i ? 'Show all charts' : 'Enlarge';
    big.ariaPressed = max === i;
    big.hidden = shut.hidden = charts.length < 2;
    grab.hidden = !many;
    c.s.dirty = true;
  });
  for (const k in MODULES) $(k + 'Button')?.setAttribute('aria-pressed', isShown(k));
  drawLines();
  $('favs').place?.();
}

/* ---- the lines between modules ---- */
function drawLines() {
  $('tiles')
    .querySelectorAll('.gutter')
    .forEach(g => g.remove());
  if (tab().max === null) $('tiles').append(...plan.lines.map(lineBetween));
}

function lineBetween(l) {
  const { n, list, k, row } = l,
    g = make('div', {
      className: 'gutter ' + (row ? 'v' : 'h'),
      title: 'Drag to resize, double-click for equal sizes',
    }),
    at = v => (g.style[row ? 'left' : 'top'] = v - 4 + 'px'),
    [a, b] = [list[k - 1], list[k]];
  at(l.at);
  g.style[row ? 'top' : 'left'] = (row ? l.y : l.x) + 'px';
  g.style[row ? 'height' : 'width'] = (row ? l.h : l.w) + 'px';
  g.onpointerdown = e => {
    if (e.button) return;
    g.setPointerCapture(e.pointerId);
    keepSizes();
    const from = row ? e.clientX : e.clientY,
      least = Math.min(row ? 130 : 90, a.px, b.px);
    g.onpointermove = m => {
      const d = clamp((row ? m.clientX : m.clientY) - from, least - a.px, b.px - least);
      n.px[a.i] = a.px + d;
      n.px[b.i] = b.px - d;
      place();
      at(plan.lines.find(q => q.n === n && q.k === k)?.at ?? l.at);
    };
    g.onpointerup = g.onpointercancel = () => {
      g.onpointermove = null;
      arrange();
      persist();
    };
  };
  g.ondblclick = () => {
    keepSizes();
    n.px[a.i] = n.px[b.i] = (a.px + b.px) / 2;
    arrange();
    persist();
  };
  return g;
}

export function setUpArrange() {
  addEventListener('resize', arrange);
  // also when a bar beside the modules appears or changes its size
  let size = '';
  new ResizeObserver(([e]) => {
    const now = `${Math.round(e.contentRect.width)} ${Math.round(e.contentRect.height)}`;
    if (now !== size && size) requestAnimationFrame(arrange);
    size = now;
  }).observe($('tiles'));
}
