/* The right-click menu of a drawing. */

import { openDrawing } from './card.js';
import { showMini } from './mini.js';
import { line } from '../../common/controls.js';
import { rule } from '../../common/popup.js';
import { removeDrawing, twin } from '../edit.js';
import { mouse, pickDrawing } from '../hand.js';
import { changed } from '../history.js';
import { drawingList } from '../saved.js';
import { TOOL } from '../tools.js';
import { active } from '../../state.js';

export function drawingMenu(d) {
  /* In the list the first one is at the back. */
  const moveTo = place => {
    const list = drawingList();
    list.splice(list.indexOf(d), 1);
    if (place === 'front') list.push(d);
    else list.unshift(d);
    changed();
  };
  const copy = () => {
    mouse.copied = JSON.stringify(d);
  };
  const lock = () => {
    d.locked = !d.locked;
    changed();
    showMini(active);
  };
  const hide = () => {
    d.hidden = true;
    pickDrawing(null);
    changed();
  };
  return [
    line('gear', `${TOOL[d.type].name} settings…`, () => openDrawing(d)),
    line('copy', 'Make a copy', () => twin(d), 'Ctrl+drag'),
    line('', 'Copy', copy, 'Ctrl+C'),
    rule(),
    line('front', 'Bring to the front', () => moveTo('front')),
    line('back', 'Send to the back', () => moveTo('back')),
    line(d.locked ? 'unlock' : 'lock', d.locked ? 'Unlock' : 'Lock', lock),
    line('hide', 'Hide', hide),
    rule(),
    line('trash', 'Remove', () => removeDrawing(d), 'Del'),
  ];
}
