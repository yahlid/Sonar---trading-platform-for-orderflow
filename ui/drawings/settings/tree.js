/* Everything on the chart in one list: drawings and your own indicators. */

import { small } from '../../common/controls.js';
import { button, make } from '../../common/dom.js';
import { icon } from '../../common/icons.js';
import { closePop, openPop, rule, title } from '../../common/popup.js';
import { removeDrawing } from '../edit.js';
import { mouse, pickDrawing } from '../hand.js';
import { changed } from '../history.js';
import { drawingList } from '../saved.js';
import { TOOL } from '../tools.js';
import { removeIndicator, turnIndicator } from '../../indicators/engine.js';
import { showIndicator } from '../../indicators/window.js';
import { chart } from '../../state.js';

export function openTree(at) {
  const then = f => () => {
      f();
      openTree(at);
    },
    drawings = drawingList().toReversed(); // the front one first
  closePop();
  openPop(
    at,
    [
      title('Drawings'),
      list(
        drawings.map(d => drawingRow(d, then)),
        'No drawings on this market yet.',
      ),
      rule(),
      title('Indicators'),
      list(
        chart.inds.map(x => indicatorRow(x, then)),
        'No added indicators.',
      ),
    ],
    'sheet tool',
  );
}

const list = (rows, none) =>
  rows.length ? make('ul', { className: 'tree' }, ...rows) : make('small', { textContent: none });

const eye = (shown, f) => small(shown ? 'eye' : 'hide', shown ? 'Hide' : 'Show', f);

function drawingRow(d, then) {
  const name = TOOL[d.type].name + (d.text && d.type !== 'table' ? `: ${d.text.slice(0, 24)}` : ''),
    flip = k =>
      then(() => {
        d[k] = !d[k];
        changed();
      });
  return make(
    'li',
    {},
    icon('i', { i: TOOL[d.type].ic }),
    button(name, () => pickDrawing(d), { ariaPressed: d === mouse.picked }),
    eye(!d.hidden, flip('hidden')),
    small(d.locked ? 'lock' : 'unlock', d.locked ? 'Unlock' : 'Lock', flip('locked')),
    small(
      'trash',
      'Remove',
      then(() => removeDrawing(d)),
    ),
  );
}

function indicatorRow(x, then) {
  const open = () => {
    closePop();
    showIndicator(x);
  };
  return make(
    'li',
    {},
    icon('indicators'),
    button(x.name, open),
    eye(
      x.on,
      then(() => turnIndicator(x, !x.on)),
    ),
    small(
      'trash',
      'Remove',
      then(() => removeIndicator(x)),
    ),
  );
}
