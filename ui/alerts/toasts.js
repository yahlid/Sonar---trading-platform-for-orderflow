/* Short messages in the corner. */

import { $, button, make } from '../common/dom.js';

/* The last one is how long it stays, in milliseconds. */
export function toast(up, head, ...lines) {
  const stay = typeof lines[lines.length - 1] === 'number' ? lines.pop() : 9000,
    box = $('toasts'),
    close = () => {
      clearTimeout(timer);
      t.remove();
    },
    t = make(
      'div',
      { className: 'toast ' + (up ? 'up' : 'down') },
      make('b', { textContent: head }),
      ...lines.map(l => make('span', { textContent: l })),
      button('Close', () => close()),
    ),
    timer = setTimeout(close, stay);
  box.prepend(t);
  while (box.children.length > 4) box.lastChild.remove();
}
