/* Drag a module by its top: the place it would take is marked, let go to put it there. Esc leaves it where it was. */

import { persist } from '../app/saved.js';
import { tab } from '../app/workspaces.js';
import { $ } from '../common/dom.js';
import { clamp } from '../common/math.js';
import { areas, arrange, keepSizes, lookAt, planOf, setPlace } from './arrange.js';
import { put, sizeOf } from './modules.js';
import { swap, without } from './tree.js';

const EDGE = 26; // this close to the edge of the screen: beside everything
const MIDDLE = 0.17; // this close to the middle of a module: change places with it

/* Which side of a box the pointer is nearest to; u and v go from 0 to 1. */
function sideOf(u, v) {
  const d = { left: u, right: 1 - u, top: v, bottom: 1 - v };
  return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
}

function dropAt(clientX, clientY, id) {
  const r = $('tiles').getBoundingClientRect(),
    x = clientX - r.left,
    y = clientY - r.top;
  if (x < -EDGE || y < -EDGE || x > r.width + EDGE || y > r.height + EDGE) return null;
  if (Math.min(x, y, r.width - x, r.height - y) < EDGE)
    return { target: null, side: sideOf(x / r.width, y / r.height) };
  for (const [target, b] of areas()) {
    const u = (x - b.x) / b.w,
      v = (y - b.y) / b.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    if (target === id) return null;
    if (Math.abs(u - 0.5) < MIDDLE && Math.abs(v - 0.5) < MIDDLE) return { target, side: 'swap' };
    return { target, side: sideOf(u, v) };
  }
  return null;
}

const moved = (id, to) => {
  const { tree } = tab();
  return to.side === 'swap' ? swap(tree, id, to.target, sizeOf) : put(id, to, without(tree, id));
};

/* Marks the place the module would take. */
function mark(id, to) {
  const at = to && planOf(moved(id, to)).boxes.get(id);
  $('dropMark').hidden = !at;
  if (at) setPlace($('dropMark'), at);
}

export function dragModule(handle, idOf) {
  handle.addEventListener('pointerdown', d => {
    if (d.button || (d.target.closest('button,select,input') && !handle.matches('button'))) return;
    handle.setPointerCapture(d.pointerId);
    const id = idOf();
    let to = null,
      key = '';
    const move = m => {
      if (!key && Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 8) return;
      if (!key) keepSizes();
      document.body.classList.add('moving');
      to = areas().size > 1 && tab().max === null ? dropAt(m.clientX, m.clientY, id) : null;
      const now = to ? to.side + to.target : '-';
      if (now !== key) mark(id, to);
      key = now;
    };
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      removeEventListener('keydown', escape, true);
      document.body.classList.remove('moving');
      $('dropMark').hidden = true;
    };
    const escape = e => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      to = null;
      stop();
    };
    const end = () => {
      stop();
      if (!to) return;
      lookAt(id);
      tab().tree = moved(id, to);
      to = null;
      arrange();
      persist();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end, { once: true });
    handle.addEventListener('pointercancel', stop, { once: true });
    addEventListener('keydown', escape, true);
  });
}

/* With the keyboard: one step to a side. */
export function stepModule(id, d) {
  const list = [...areas().keys()],
    other = list[clamp(list.indexOf(id) + d, 0, list.length - 1)];
  if (!other || other === id) return;
  keepSizes();
  tab().tree = swap(tab().tree, id, other, sizeOf);
  arrange();
  persist();
}
