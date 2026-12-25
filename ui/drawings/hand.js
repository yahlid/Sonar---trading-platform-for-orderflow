/* What the mouse is doing: the tool in it, and the drawing under it. */

import { placeMini, showMini } from './settings/mini.js';
import { syncTools } from './toolbar.js';
import { active, charts, redraw } from '../state.js';

export const mouse = {
  tool: null,
  sign: '👍',
  draft: null,
  picked: null,
  moving: null,
  hover: null,
  over: null,
  measured: null,
  copied: null,
};

export function setTool(t) {
  if (mouse.draft) mouse.draft = null;
  mouse.tool = t;
  for (const c of charts)
    (c.s.cv.classList.toggle('drawing', !!t && t !== 'eraser'), c.s.cv.classList.toggle('erasing', t === 'eraser'));
  if (t && mouse.picked) pickDrawing(null);
  syncTools();
  redraw();
}

export function pickDrawing(d, c = active) {
  mouse.picked = d;
  showMini(d ? c : null);
  if (d) placeMini(c);
  redraw();
}
