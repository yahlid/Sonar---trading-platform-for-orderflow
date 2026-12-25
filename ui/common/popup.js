/* Small menus that open next to a button or the mouse. */

import { $, button, make } from './dom.js';
import { dragBy } from './floating.js';
import { clamp } from './math.js';

/* ---- pop-up menus ---- */
export let popFrom = null;
export function closePop(refocus) {
  if ($('pop').hidden) return;
  closeFly();
  $('pop').hidden = true;
  $('pop').replaceChildren();
  popFrom?.setAttribute?.('aria-expanded', false);
  if (refocus) popFrom?.focus?.();
  popFrom = null;
}

/* The top of a menu, to drag it out of the way. */
function holdOf(p) {
  const hold = make('div', { className: 'hold', title: 'Drag to move' });
  hold.addEventListener('pointerdown', closeFly);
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

/* ---- a second menu beside a line of the first one ---- */
const more = new WeakMap(); // the lines that have one, and what makes its content
let fly = null, // the open one: { row, box }
  wait = 0;

function closeFly() {
  clearTimeout(wait);
  fly?.row.setAttribute('aria-expanded', false);
  fly?.box.remove();
  fly = null;
}

function openFly(row, focus) {
  if (fly?.row !== row) {
    closeFly();
    const box = make('div', { className: 'fly' }, ...more.get(row)()),
      r = row.getBoundingClientRect();
    $('pop').append(box);
    row.setAttribute('aria-expanded', true);
    fly = { row, box };
    const right = r.right + 6,
      x = right + box.offsetWidth <= innerWidth - 8 ? right : r.left - box.offsetWidth - 6;
    box.style.left = Math.max(8, x) + 'px';
    box.style.top = clamp(r.top - 6, 8, Math.max(8, innerHeight - box.offsetHeight - 8)) + 'px';
  }
  if (focus) fly.box.querySelector('button').focus();
}

/* Gives a menu line its second menu. It opens when the pointer rests on the line, with a click, or with the right arrow key. */
export function withMore(row, items) {
  more.set(row, items);
  row.setAttribute('aria-haspopup', 'menu');
  row.setAttribute('aria-expanded', false);
  row.onclick = e => openFly(row, !e.detail);
  return row;
}

/* On the way to the second menu the pointer may cross other lines, so changes wait a moment. */
function hoverMore(e) {
  if (e.pointerType === 'touch') return;
  clearTimeout(wait);
  const row = e.target.closest('[aria-haspopup=menu]');
  if (fly?.box.contains(e.target) || (row && fly?.row === row)) return;
  if (more.has(row)) wait = setTimeout(() => row.isConnected && openFly(row), fly ? 220 : 80);
  else if (fly) wait = setTimeout(closeFly, 220);
}

function arrowMore(e) {
  if (e.key === 'ArrowRight' && more.has(e.target)) openFly(e.target, true);
  else if (e.key === 'ArrowLeft' && fly?.box.contains(e.target) && !e.target.matches('input')) {
    const { row } = fly;
    closeFly();
    row.focus();
  } else return;
  e.preventDefault();
}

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
  $('pop').addEventListener('pointerover', hoverMore);
  $('pop').addEventListener('keydown', arrowMore);
  $('pop').addEventListener('scroll', closeFly);
  addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest('#pop') && !popFrom?.contains?.(e.target)) closePop();
    },
    true,
  );
}
