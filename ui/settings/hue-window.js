/* The window that picks a color: ready-made ones, your own, how see-through it is, and the look of a line. */

import { mixer } from './hue-mixer.js';
import { persist } from '../app/saved.js';
import { clearness, plain, toHsv, withClear } from '../common/colors.js';
import { numberBox, small } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { keepIn, moveTo } from '../common/floating.js';
import { settings } from '../state.js';
import { PALETTE } from '../theme/palettes.js';

const GAP = 6; // between the square and the window
const WIDTHS = [1, 2, 3, 4].map(n => [n, `${n} px`, `${n}px solid`]);
const DASHES = ['Solid', 'Dashed', 'Dotted'].map((name, i) => [i, name, `2px ${name.toLowerCase()}`]);

let from = null; // the square it was opened from
let model = null; // and what that square knows
let mixing = null; // the color being mixed, while its own page is open: {hsv, was}

export function closeHue() {
  if ($('hue').hidden) return false;
  $('hue').hidden = true;
  $('hue').replaceChildren();
  from?.setAttribute('aria-expanded', false);
  from = model = mixing = null;
  return true;
}

export function openHue(square, m) {
  if (from === square) return closeHue();
  closeHue();
  from = square;
  model = m;
  from.setAttribute('aria-expanded', true);
  const el = $('hue');
  el.hidden = false;
  fill();
  const r = from.getBoundingClientRect(),
    under = r.bottom + GAP,
    above = r.top - GAP - el.offsetHeight;
  moveTo(el, r.left, under + el.offsetHeight < innerHeight || above < GAP ? under : above);
  el.querySelector('[aria-pressed=true],button')?.focus({ preventScroll: true });
}

function fill() {
  const { clear, width, dash, undo, own } = model;
  $('hue').replaceChildren(
    ...(mixing
      ? mixer(mixing, { put, cancel, keep })
      : [
          ...swatches(),
          ...(clear ? opacity() : []),
          ...(width ? kinds('Thickness', WIDTHS, width) : []),
          ...(dash ? kinds('Line style', DASHES, dash) : []),
          ...(undo && own() ? [button('Back to the color of the theme', andShow(undo), { className: 'wide' })] : []),
        ]),
  );
  keepIn($('hue'));
}

/* Does something, then shows how it is now. */
const andShow = f => () => {
  f();
  from?.paint?.();
  fill();
};

/* A new color stays as see-through as the one before. */
function put(c) {
  model.set(model.clear ? withClear(c, clearness(model.get())) : plain(c));
  from?.paint?.();
}

/* ---- the ready-made colors, and your own below them ---- */
function swatches() {
  const now = plain(model.get()),
    mix = andShow(() => {
      mixing = { hsv: toHsv(now), was: model.get() };
    });
  const cell = (c, more) => {
    const b = button(
      '',
      andShow(() => put(c)),
      { className: 'cell', title: c, ariaLabel: `Color ${c}`, ariaPressed: c === now, ...more },
    );
    b.style.background = c;
    return b;
  };
  const ownCell = c =>
    cell(c, {
      title: `${c}. Right-click removes it from here`,
      oncontextmenu(e) {
        e.preventDefault();
        settings.swatches = settings.swatches.filter(q => q !== c);
        persist();
        fill();
      },
    });
  return [
    make('div', { className: 'grid10' }, ...PALETTE.flat().map(c => cell(c))),
    make('hr'),
    make(
      'div',
      { className: 'grid10' },
      ...settings.swatches.map(ownCell),
      small('plus', 'Your own color', mix, { className: 'cell add' }),
    ),
  ];
}

/* ---- how see-through ---- */
function opacity() {
  const get = () => Math.round(clearness(model.get()) * 100);
  const set = v => {
    model.set(withClear(model.get(), v / 100));
    slide.value = box.value = v;
    from?.paint?.();
  };
  const slide = make('input', {
      type: 'range',
      min: 0,
      max: 100,
      value: get(),
      ariaLabel: 'Opacity',
      oninput: () => set(+slide.value),
    }),
    box = numberBox(get, set, { min: 0, max: 100, whole: true, ariaLabel: 'Opacity in percent' });
  slide.style.setProperty('--hue', plain(model.get()));
  return [
    make('small', { textContent: 'Opacity' }),
    make('div', { className: 'clear' }, slide, make('label', {}, box, '%')),
  ];
}

/* ---- the line: every choice shows what it looks like ---- */
function kinds(name, list, { get, set }) {
  const one = ([value, label, look]) => {
    const line = make('i'),
      b = button(
        '',
        andShow(() => set(value)),
        { title: label, ariaLabel: label, ariaPressed: Math.round(get()) === value },
      );
    line.style.borderTop = look;
    b.append(line);
    return b;
  };
  return [
    make('small', { textContent: name }),
    make('div', { className: 'kinds', role: 'group', ariaLabel: name }, ...list.map(one)),
  ];
}

/* ---- the end of mixing ---- */
const cancel = andShow(() => {
  model.set(mixing.was);
  mixing = null;
});

const keep = andShow(() => {
  const c = plain(model.get());
  settings.swatches = [...settings.swatches.filter(q => q !== c), c].slice(-19); // two rows, with the plus
  persist();
  mixing = null;
});

export function setUpHue() {
  const elsewhere = e => {
    if (!e.target.closest('#hue') && !from?.contains(e.target)) closeHue();
  };
  addEventListener('pointerdown', elsewhere, true);
}
