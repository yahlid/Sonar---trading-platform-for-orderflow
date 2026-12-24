/* Small menus that open next to a button or the mouse. */

import { $, button, make } from './dom.js';
import { dragBy } from './floating.js';
import { clamp } from './math.js';

/* ---- pop-up menus ---- */
export let popFrom = null;
export function closePop(refocus) {
  if ($('pop').hidden) return;
  $('pop').hidden = true;
  $('pop').replaceChildren();
  popFrom?.setAttribute?.('aria-expanded', false);
  if (refocus) popFrom?.focus?.();
  popFrom = null;
}

/* The top of a menu, to drag it out of the way. */
function holdOf(p) {
  const hold = make('div', { className: 'hold', title: 'Drag to move' });
  dragBy(hold, p);
  return hold;
}

export function openPop(from, content, cls = 'menu') {
  if (popFrom === from && from.nodeType) return closePop();
  closePop();
  popFrom = from;
  const p = $('pop');
  p.className = cls;
  p.replaceChildren(...content);
  if (/\bkeys\b/.test(cls)) p.prepend(holdOf(p));
  p.hidden = false;
  const r = from.nodeType ? from.getBoundingClientRect() : { left: from.x, bottom: from.y - 4 },
    w = p.offsetWidth,
    h = p.offsetHeight,
    beside = from.closest?.('.rail');
  if (beside) {
    const b = beside.getBoundingClientRect(),
      right = b.left > innerWidth / 2;
    p.style.left = clamp(right ? b.left - w - 6 : b.right + 4, 8, Math.max(8, innerWidth - w - 8)) + 'px';
    p.style.top = clamp(r.top - 4, 8, Math.max(8, innerHeight - h - 8)) + 'px';
  } else p.style.left = clamp(r.left, 8, Math.max(8, innerWidth - w - 8)) + 'px';
  if (!beside) p.style.top = clamp(r.bottom + 4, 8, Math.max(8, innerHeight - h - 8)) + 'px';
  from.setAttribute?.('aria-expanded', true);
  p.querySelector('button,input,select')?.focus({ preventScroll: true });
}

export const item = (label, f, props) =>
  button(
    label,
    () => {
      closePop();
      f();
    },
    props,
  );

export const rule = () => make('hr');

export const title = s => make('strong', { textContent: s });

export function nameForm(label, value, done) {
  const box = make('input', { value, maxLength: 30, required: true, ariaLabel: label, placeholder: label });
  return make(
    'form',
    {
      className: 'name',
      onsubmit(e) {
        e.preventDefault();
        const v = box.value.trim();
        if (v) {
          closePop();
          done(v);
        }
      },
    },
    box,
    make('button', { textContent: 'Save' }),
  );
}

export let popAt = { x: 0, y: 0 };
export function setPopAt(value) {
  return (popAt = value);
}

export function setUpPopup() {
  addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest('#pop') && !popFrom?.contains?.(e.target)) closePop();
    },
    true,
  );
}
