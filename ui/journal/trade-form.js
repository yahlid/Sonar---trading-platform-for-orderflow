/* One trade of the journal opened up: change it, write a note, go back to its moment, remove it. */

import { goTo } from './go-to.js';
import { at, bookSend, inTicks, setBookPick, ticksOf, travel } from './trades.js';
import { button, make } from '../common/dom.js';
import { lasted } from '../market/order-events.js';

export function tradeForm(t) {
  const save = more => bookSend({ put: { ...t, ...more } }),
    ticks = price => Math.round(price / t.tick);
  const contracts = numberField('Contracts', t.n, 1, v => save({ n: Math.max(1, Math.round(v)) }));
  const priceIn = numberField('In at', at(t, t.p1), t.tick, v => {
    const p1 = ticks(v);
    save({ p1, ...(t.t2 ? travel({ ...t, p1 }, t.t2, t.p2) : {}) });
  });
  const priceOut = () =>
    numberField('Out at', at(t, t.p2), t.tick, v => {
      const p2 = ticks(v);
      save({ p2, ...travel(t, t.t2, p2) });
    });
  const note = make('textarea', {
    value: t.note,
    placeholder: 'Why did you take it? What did you see?',
    ariaLabel: 'Note',
    onchange: () => save({ note: note.value }),
  });
  return make(
    'div',
    { className: 'trade' },
    ...(t.t2 ? [make('p', { textContent: story(t) })] : []),
    make('div', { className: 'nums' }, contracts, priceIn, ...(t.t2 ? [priceOut()] : [])),
    note,
    make(
      'div',
      { className: 'group' },
      button('Go to this moment', () => goTo(t)),
      removeButton(t),
    ),
  );
}

function numberField(label, value, step, set) {
  const box = make('input', {
    type: 'number',
    step,
    value,
    onchange() {
      box.blur(); // the list may be made anew now
      if (box.value !== '' && Number.isFinite(+box.value)) set(+box.value);
    },
  });
  return make('label', {}, label, box);
}

function story(t) {
  const best = `It went ${t.best} tick${t.best === 1 ? '' : 's'} for you and ${t.worst} against you.`;
  return [`${inTicks(ticksOf(t))} after ${lasted(t.t2 - t.t1)}.`, t.best !== null && best, t.sim && 'Simulated prices.']
    .filter(Boolean)
    .join(' ');
}

/* The first press only asks. */
function removeButton(t) {
  let sure = false;
  const b = button('Remove', () => {
    if (!sure) {
      sure = true;
      b.textContent = 'Really remove?';
      return;
    }
    setBookPick(null);
    bookSend({ remove: t.id });
  });
  return b;
}
