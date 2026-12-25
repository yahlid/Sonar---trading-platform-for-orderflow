/* The small bar above the chart for the drawing you chose. */

import { openDrawing } from './card.js';
import { drawingHue, fieldOf, setField } from './change.js';
import { drawingMenu } from './menu.js';
import { templateRows } from './templates.js';
import { listBox, numberBox, small } from '../../common/controls.js';
import { make } from '../../common/dom.js';
import { closePop, openPop, title } from '../../common/popup.js';
import { removeDrawing } from '../edit.js';
import { FIELD } from '../fields.js';
import { mouse, pickDrawing } from '../hand.js';
import { changed } from '../history.js';
import { TOOL } from '../tools.js';
import { hueButton } from '../../settings/hue.js';
import { charts } from '../../state.js';

export function showMini(c) {
  for (const q of charts) q.el.mini.replaceChildren();
  if (mouse.picked && c) c.el.mini.replaceChildren(...looks(mouse.picked), ...actions(mouse.picked, c));
}

/* Usually at the top. Below the mouse when it would lie under it, or it would catch the second click of a double-click. */
export function placeMini(c) {
  const { mini } = c.el,
    at = c.s.mouse,
    near = 6;
  mini.style.top = '';
  if (!at || !mini.childElementCount) return;
  const bar = mini.getBoundingClientRect(),
    chart = c.s.cv.getBoundingClientRect(),
    x = chart.left + at.x,
    y = chart.top + at.y,
    under = x > bar.left - near && x < bar.right + near && y > bar.top - near && y < bar.bottom + near;
  if (under) mini.style.top = mini.offsetTop + y - bar.top + 24 + 'px';
}

/* A new text is written in the bar right away. */
export const askText = c =>
  setTimeout(() => (c.el.mini.querySelector('.say') || c.el.mini.querySelector('[title=Settings]'))?.focus());

const templates = d => e => openPop(e.currentTarget, [title('Templates'), ...templateRows(d, closePop)]);

/* What this tool has of colors, lines, contracts and words. */
function looks(d) {
  const t = TOOL[d.type],
    has = k => t.set.includes(k),
    color = (k, label) => hueButton(drawingHue(d, k, label, k === 'color')),
    box = [small('bookmark', 'Templates', templates(d))];
  if (!t.plain) box.push(color('color', 'Color'));
  if (has('fill')) box.push(color('fill', 'Fill color'));
  if (has('ink')) box.push(color('ink', 'Text color'));
  if (has('width') && d.type !== 'marker') box.push(thickness(d));
  if (has('dash')) box.push(list(d, 'dash', 'Line', FIELD.dash[2]));
  if (has('lots')) box.push(contracts(d));
  if (has('text') && t.ask) box.push(words(d));
  return box;
}

function list(d, k, label, choices) {
  const { get, set } = fieldOf(d, k);
  return listBox(get, set, choices, { title: label, ariaLabel: label });
}

function thickness(d) {
  const all = [1, 2, 3, 4, 6, 8];
  if (!all.includes(d.width)) all.push(d.width);
  return list(
    d,
    'width',
    'Thickness',
    all.map(n => [n, n + ' px']),
  );
}

function contracts(d) {
  const { get, set } = fieldOf(d, 'lots');
  return numberBox(get, set, { min: 1, max: 1000, whole: true, title: 'Contracts', ariaLabel: 'Contracts' });
}

const words = d =>
  make('input', {
    className: 'say',
    value: d.text.replace(/\n/g, ' '),
    placeholder: 'Write here',
    ariaLabel: 'Text',
    maxLength: 300,
    oninput: e => setField(d, 'text', e.target.value),
    onkeydown(e) {
      if (e.key === 'Enter') pickDrawing(null);
    },
  });

function actions(d, c) {
  const lock = () => {
    d.locked = !d.locked;
    changed();
    showMini(c);
  };
  return [
    small('gear', 'Settings', () => openDrawing(d)),
    small(d.locked ? 'lock' : 'unlock', d.locked ? 'Unlock' : 'Lock', lock, { ariaPressed: !!d.locked }),
    small('trash', 'Remove (Delete)', () => removeDrawing(d)),
    small('dots', 'More', e => openPop(e.currentTarget, drawingMenu(d))),
  ];
}
