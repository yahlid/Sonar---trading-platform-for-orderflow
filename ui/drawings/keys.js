/* Keys for drawings. */

import { addPrice } from '../alerts/alerts.js';
import { resetView } from '../app/toolbar.js';
import { pasteDrawing, removeDrawing } from './edit.js';
import { TOOL_GROUPS } from './groups.js';
import { mouse } from './hand.js';
import { redo, undo } from './history.js';
import { finishDraft } from './mouse.js';
import { useTool } from './toolbar.js';
import { TOOL } from './tools.js';
import { playback } from '../replay/replay.js';
import { chart, settings } from '../state.js';

/* ---- keys ---- */
const byKey = Object.fromEntries(
  Object.entries(TOOL)
    .filter(([, t]) => t.key)
    .map(([k, t]) => [t.key.toLowerCase(), k]),
);

export function setUpDrawingsKeys() {
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select,dialog') || !settings) return;
    const k = e.key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey;
    if (e.altKey && !mod) {
      const c = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : k,
        t = byKey[(e.shiftKey ? 'shift ' : '') + c];
      if (t) {
        e.preventDefault();
        useTool(t, TOOL_GROUPS.find(g => g[2].some(r => r[1].includes(t)))[0]);
      } else if (c === 'r' && !e.shiftKey) {
        e.preventDefault();
        resetView();
      } else if (c === 'a' && chart.mouse && chart.geo && !playback.now) {
        e.preventDefault();
        addPrice(Math.round(chart.geo.P(chart.mouse.y)));
      }
      return;
    }
    if (mod && k === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (mod && (k === 'y' || k === 'z')) {
      e.preventDefault();
      redo();
    } else if (mod && k === 'c' && mouse.picked) {
      mouse.copied = JSON.stringify(mouse.picked);
    } else if (mod && k === 'v' && mouse.copied) {
      e.preventDefault();
      pasteDrawing();
    } else if ((k === 'delete' || k === 'backspace') && mouse.picked) {
      e.preventDefault();
      removeDrawing(mouse.picked);
    } else if (k === 'enter' && mouse.draft?.d && TOOL[mouse.draft.d.type].n === 0) {
      mouse.draft.d.pts.pop();
      finishDraft();
    }
  });
}
