/* Windows that float on the chart and can be dragged. */

import { persist } from '../app/saved.js';
import { $ } from './dom.js';
import { clamp } from './math.js';
import { active, settings } from '../state.js';

/* ---- windows that float on the chart: drag them by the top, they stay inside and remember their place ---- */
export function moveTo(el, x, y) {
  el.style.left = clamp(x, 6, Math.max(6, innerWidth - el.offsetWidth - 6)) + 'px';
  el.style.top = clamp(y, 6, Math.max(6, innerHeight - el.offsetHeight - 6)) + 'px';
}

export const keepIn = el => {
  if (!el.hidden) moveTo(el, parseFloat(el.style.left) || 0, parseFloat(el.style.top) || 0);
};

export function floatIn(el, key) {
  const at = settings.places?.[key],
    b = (active?.el.cell.offsetWidth > 560 ? active.el.cell : $('tiles')).getBoundingClientRect();
  Array.isArray(at) && at.every(Number.isFinite)
    ? moveTo(el, ...at)
    : moveTo(el, b.left + (b.width - el.offsetWidth) / 2, b.top + 40);
}

export function dragBy(handle, el, key) {
  handle.onpointerdown = e => {
    if (e.button || e.target.closest('button,input,select')) return;
    handle.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect(),
      dx = e.clientX - r.left,
      dy = e.clientY - r.top;
    handle.onpointermove = m => moveTo(el, m.clientX - dx, m.clientY - dy);
    handle.onpointerup = handle.onpointercancel = () => {
      handle.onpointermove = null;
      if (key) {
        (settings.places ||= {})[key] = [parseFloat(el.style.left), parseFloat(el.style.top)];
        persist();
      }
    };
  };
}

export function setUpFloating() {
  addEventListener('resize', () => {
    for (const k of ['card', 'sets']) keepIn($(k));
  });
}
