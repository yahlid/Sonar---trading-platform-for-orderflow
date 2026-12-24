/* Keys that work everywhere. */

import { $ } from '../common/dom.js';
import { closePop } from '../common/popup.js';
import { mouse, pickDrawing, setTool } from '../drawings/hand.js';
import { clearMeasure, finishDraft } from '../drawings/mouse.js';
import { TOOL } from '../drawings/tools.js';
import { card, closeCard } from '../settings/card.js';

export function setUpAppKeys() {
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (card && $('pop').hidden && !mouse.tool && !mouse.draft) return closeCard();
    closePop(true);
    if (mouse.draft?.d && TOOL[mouse.draft.d.type].n === 0 && mouse.draft.d.pts.length > 2) {
      mouse.draft.d.pts.pop();
      finishDraft();
    } else if (mouse.tool) setTool(null);
    clearMeasure();
    if (mouse.picked) pickDrawing(null);
  });
}
