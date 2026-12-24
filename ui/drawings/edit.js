/* Adding, removing and copying drawings. */

import { toast } from '../common/toasts.js';
import { $, button } from '../common/dom.js';
import { cleanStyle } from './fields.js';
import { mouse, pickDrawing } from './hand.js';
import { changed } from './history.js';
import { cleanDrawing, drawingList } from './saved.js';
import { market } from '../market/data.js';
import { card, closeCard } from '../settings/card.js';
import { active, chart, redraw, settings } from '../state.js';

export function removeDrawing(d) {
  if (card?.of === d) closeCard();
  const l = drawingList(),
    i = l.indexOf(d);
  if (i >= 0) l.splice(i, 1);
  if (mouse.picked === d) pickDrawing(null);
  if (mouse.over === d) mouse.over = null;
  changed();
}

/* Takes every drawing off this market. The message has a button that puts them back. */
export function dropDrawings() {
  const root = market.root,
    was = JSON.stringify(drawingList()),
    n = drawingList().length;
  if (!n) return;
  if (card && typeof card.of !== 'string' && card.of.type) closeCard();
  settings.drawings[root] = [];
  pickDrawing(null);
  mouse.over = null;
  changed();
  const back = button('Put them back', () => {
    if (market.root !== root) return toast(false, `Those drawings are on ${root}`, 'Open that market first.');
    settings.drawings[root] = [...JSON.parse(was).map(cleanDrawing).filter(Boolean), ...drawingList()];
    changed();
    back.closest('.toast').remove();
  });
  toast(true, `${n} ${n === 1 ? 'drawing' : 'drawings'} removed`);
  $('toasts').firstChild.append(back);
  back.className = 'back';
}

export function addDrawing(type, pts, more) {
  const d = { type, pts, ...cleanStyle(type, settings.tools.look[type]), ...more };
  if ('text' in d && !more?.text && type !== 'table') d.text = '';
  drawingList().push(d);
  changed();
  return d;
}

export function twin(d) {
  const q = JSON.parse(JSON.stringify(d)),
    v = chart.geo;
  q.pts = q.pts.map(p => ({
    t: v?.X ? v.T(v.X(p.t) + Math.max(24, v.w || 0)) : p.t,
    p: Math.round(p.p - 18 / (v?.h || 1)),
  }));
  delete q.locked;
  drawingList().push(q);
  changed();
  pickDrawing(q, active);
}

export function pasteDrawing() {
  const d = cleanDrawing(JSON.parse(mouse.copied));
  if (d) {
    const l = mouse.picked;
    twin(d);
    if (l) redraw();
  }
}
