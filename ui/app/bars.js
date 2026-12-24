/* Puts the buttons where the chosen layout wants them. */

import { $, make } from '../common/dom.js';
import { icon } from '../common/icons.js';

const BARS = {
  top: ['views', 'acts', '', 'market', 'frames', '', 'info', 'wins'],
  foot: ['tabs', '', 'panels', 'time'],
}; // '' is a gap

export function placeBars() {
  for (const bar of ['top', 'side', 'edge', 'foot']) {
    $(bar).replaceChildren(...(BARS[bar] || []).map(id => (id ? parts[id] : make('span', { className: 'gap' }))));
    $(bar).hidden = !BARS[bar];
  }
}

const parts = Object.fromEntries([...$('parts').children].map(e => [e.id, e]));

export function setUpBars() {
  for (const b of document.querySelectorAll('[data-icon]')) {
    const s = make('span', { textContent: b.textContent });
    if (!b.title) b.title = b.textContent;
    b.ariaLabel = b.textContent;
    b.replaceChildren(icon(b.dataset.icon), s);
  }
}
