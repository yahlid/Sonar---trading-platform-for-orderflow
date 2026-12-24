/* The top of every panel: its name to drag it by, and buttons to move and close it. */

import { $, button, make } from '../common/dom.js';
import { MODULES, closeModule } from '../tiles/modules.js';
import { dragModule, stepModule } from '../tiles/move.js';

export function setUpPanels() {
  for (const [k, { name }] of Object.entries(MODULES)) {
    const head = make(
      'div',
      { className: 'head', title: 'Drag to move' },
      make('span', { textContent: name }),
      button('‹', () => stepModule(k, -1), {
        ariaLabel: `Move ${name} back`,
        title: 'Change places with the one before',
      }),
      button('›', () => stepModule(k, 1), { ariaLabel: `Move ${name} on`, title: 'Change places with the next one' }),
      button('×', () => closeModule(k), { ariaLabel: `Close ${name}`, title: 'Close' }),
    );
    $(k).prepend(head);
    dragModule(head, () => k);
  }
}
