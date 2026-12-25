/* Keys that work everywhere. */

import { closeHue } from '../settings/hue-window.js';
import { $ } from '../common/dom.js';
import { closePop } from '../common/popup.js';
import { mouse, pickDrawing, setTool } from '../drawings/hand.js';
import { clearMeasure, finishDraft } from '../drawings/mouse.js';
import { TOOL } from '../drawings/tools.js';
import { disarm } from '../trading/account.js';
import { card, closeCard } from '../settings/card.js';
import { closeSettings } from '../settings/window.js';

export function setUpAppKeys() {
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (closeHue() || disarm()) return;
    if ($('pop').hidden && !mouse.tool && !mouse.draft) {
      if (card) return closeCard();
      if (!mouse.picked && !mouse.measured && !$('sets').hidden) return closeSettings();
    }
    closePop(true);
    if (mouse.draft?.d && TOOL[mouse.draft.d.type].n === 0 && mouse.draft.d.pts.length > 2) {
      mouse.draft.d.pts.pop();
      finishDraft();
    } else if (mouse.tool) setTool(null);
    clearMeasure();
    if (mouse.picked) pickDrawing(null);
  });
}
