/* Undo and redo. */

import { persist } from '../app/saved.js';
import { pickDrawing } from './hand.js';
import { drawingList } from './saved.js';
import { syncTools } from './toolbar.js';
import { market } from '../market/data.js';
import { syncCard } from '../settings/card.js';
import { redraw, settings } from '../state.js';

/* ---- changes, undo and redo ---- */
let before = {};
export let undone = [];
export let doneList = [];
export const keepNow = () => {
  before[market.root] = JSON.stringify(drawingList());
};

export function changed() {
  const now = JSON.stringify(drawingList());
  if (now !== before[market.root]) {
    doneList.push([market.root, before[market.root] || '[]']);
    if (doneList.length > 60) doneList.shift();
    undone = [];
    before[market.root] = now;
  }
  persist();
  redraw();
  syncTools();
}

function rewind(from, to) {
  const s = from.pop();
  if (!s) return;
  to.push([s[0], JSON.stringify(settings.drawings[s[0]] || [])]);
  settings.drawings[s[0]] = JSON.parse(s[1]);
  before[s[0]] = s[1];
  pickDrawing(null);
  persist();
  redraw();
  syncTools();
  syncCard();
}

export const undo = () => rewind(doneList, undone);

export const redo = () => rewind(undone, doneList);
