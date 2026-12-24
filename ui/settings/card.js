/* The small card next to what you double-clicked. */

import { persist } from '../app/saved.js';
import { $, button, make } from '../common/dom.js';
import { dragBy, keepIn, moveTo } from '../common/floating.js';
import { icon } from '../common/icons.js';
import { closePop } from '../common/popup.js';
import { drawingList } from '../drawings/saved.js';
import { small } from '../drawings/settings.js';
import { runIndicator } from '../indicators/engine.js';
import { inputRows, openIndicators, picked } from '../indicators/window.js';
import { isOn, turn } from './rows.js';
import { topicsHere } from './topics.js';
import { openSettings } from './window.js';
import { active, chart, redraw } from '../state.js';

/* ---- the card: the settings of one tool or drawing, right where you double-clicked it ----
   of     the drawing, the id of a topic, or an indicator you added
   rows   makes everything in it; it is made again when something else changes the same settings
   clear  [left, right] on the chart that the card should not cover, if there is room beside it */
export let card = null;

let pressed = { x: 0, y: 0 };
export function openCard(o) {
  closePop();
  card = { ...o, c: active };
  fillCard();
  const el = $('card');
  el.hidden = false;
  $('cardBody').scrollTop = 0;
  const w = el.offsetWidth,
    x0 = chart.cv.getBoundingClientRect().left,
    wide = o.clear && [x0 + o.clear[0] - 16 - w, x0 + o.clear[1] + 16],
    near = [pressed.x - 30 - w, pressed.x + 30],
    fits = x => x > 6 && x + w < innerWidth - 6;
  moveTo(
    el,
    wide && fits(wide[1])
      ? wide[1]
      : wide && fits(wide[0])
        ? wide[0]
        : fits(near[1]) || !fits(near[0])
          ? near[1]
          : near[0],
    Math.max($('charts').getBoundingClientRect().top + 6, pressed.y - 70),
  );
}

export function closeCard() {
  card = null;
  $('card').hidden = true;
  $('cardBody').replaceChildren();
}

export function fillCard() {
  if (!card) return;
  const { of, icon: pic, name, on, turn: flip, rows, help, drop, more } = card,
    box = $('cardBody'),
    y = box.scrollTop,
    had = document.activeElement?.closest?.('#cardBody') && document.activeElement.ariaLabel;
  $('cardHead').replaceChildren(
    pic.cloneNode(true),
    make('span', { textContent: name }),
    ...(on
      ? [
          make('input', {
            type: 'checkbox',
            className: 'switch',
            checked: on(),
            ariaLabel: name,
            onchange(e) {
              flip(e.target.checked);
            },
          }),
        ]
      : []),
    small('close', 'Close', closeCard),
  );
  box.replaceChildren(make('div', { className: 'inside' }, ...rows(), help ? make('p', { textContent: help }) : ''));
  $('cardFoot').replaceChildren(
    ...(more ? [button(more[0], more[1])] : []),
    ...(drop
      ? [
          button('Remove', () => {
            closeCard();
            drop();
          }),
        ]
      : []),
  );
  box.scrollTop = y;
  if (had) [...box.querySelectorAll('[aria-label]')].find(e => e.ariaLabel === had)?.focus({ preventScroll: true });
  keepIn($('card'));
}

/* Closes the card when what it is about is gone, and brings it up to date otherwise. */
export function syncCard() {
  if (!card) return;
  const { of } = card,
    gone =
      typeof of === 'string'
        ? card.c !== active || !topicsHere().some(t => t.id === of)
        : of.type
          ? !drawingList().includes(of)
          : !chart.inds.includes(of);
  if (gone) return closeCard();
  if (typeof of === 'string') fillCard();
}

/* The settings of whatever was double-clicked: one of the topics, or an indicator you added yourself. */
export function openTool(id) {
  if (typeof id !== 'string')
    return openCard({
      of: id,
      icon: icon('indicators'),
      name: id.name,
      on: () => id.on,
      turn: v => {
        id.on = v;
        persist();
        if (v) runIndicator(id);
        chart.dirty = true;
      },
      rows: () => inputRows(id),
      drop: () => {
        chart.inds = chart.inds.filter(x => x !== id);
        persist();
        redraw();
      },
      more: [
        'Edit the code…',
        () => {
          closeCard();
          picked.id = id;
          openIndicators();
        },
      ],
    });
  const t = topicsHere().find(t => t.id === id);
  if (!t) return;
  const has = isOn(t) !== null;
  openCard({
    of: id,
    icon: icon(t.icon),
    name: t.name,
    on: has && (() => isOn(t)),
    turn: v => turn(t, v),
    rows: t.rows,
    help: t.help,
    more: [
      'All settings',
      () => {
        closeCard();
        openSettings(id);
      },
    ],
  });
}

export function setUpCard() {
  addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest('#pop,#card')) pressed = { x: e.clientX, y: e.clientY };
    },
    true,
  );
  new ResizeObserver(l => l.forEach(e => keepIn(e.target))).observe($('card'));
  dragBy($('cardHead'), $('card'));
  for (const k of ['sets', 'look']) dragBy($(k).firstElementChild, $(k), k);
}
