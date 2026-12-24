/* The list of what happened to large orders. */

import { tell } from '../chart/order-events.js';
import { $, make } from '../common/dom.js';
import { bare, number, pick } from '../settings/fields.js';
import { fmt, short } from '../common/format.js';
import { market } from '../market/data.js';
import { KINDS, setEventsDue, sizeOf } from '../market/order-events.js';
import { settings } from '../state.js';
import { clock } from '../time/zones.js';

/* ---- the list ---- */
export function renderEvents() {
  setEventsDue(false);
  const box = $('eventsList');
  if (!box.clientHeight) return;
  const { kind, least } = settings.events,
    rows = [];
  for (let k = market.events.length - 1; k >= 0 && rows.length < 200; k--) {
    const e = market.events[k];
    if (
      (kind !== 'all' && kind !== 'main' && e.k !== kind) ||
      (kind === 'main' && !(e.loud && (e.k === 'fill' || e.k === 'ice' || (e.k === 'pull' && e.b <= 20)))) ||
      sizeOf(e) < least
    )
      continue;
    const [what, where, more] = tell(e);
    rows.push(
      make(
        'li',
        { className: e.d < 0 ? 'bid' : 'ask', title: `${what}, ${where}` },
        make('time', { textContent: clock(e.s, true) }),
        make('b', { textContent: what.replace(/^Large (.)/, (_, c) => c.toUpperCase()).replace(/,.*/, '') }),
        make('data', { textContent: short(sizeOf(e)) }),
        make('span', { textContent: fmt(e.p) }),
        make('small', { textContent: more }),
      ),
    );
  }
  if (!rows.length)
    rows.push(
      make('li', {
        className: 'day',
        textContent: market.events.length
          ? 'Nothing of this kind yet. Try All events or a smaller size.'
          : 'Nothing yet. Large orders are listed here when they are pulled, filled or refilled.',
      }),
    );
  const y = box.scrollTop,
    h = box.scrollHeight;
  box.replaceChildren(...rows);
  if (y > 10) box.scrollTop = y + box.scrollHeight - h; // keep reading where you were
}

export function setUpEvents() {
  new ResizeObserver(() => setEventsDue((market.dirty = true))).observe($('eventsList'));
  $('eventsFilter').append(
    bare(
      pick(
        'Show',
        () => settings.events.kind,
        v => {
          settings.events.kind = v;
          renderEvents();
        },
        [['main', 'Most important'], ['all', 'All events'], ...Object.entries(KINDS)],
      ),
    ),
    number(
      'from',
      () => settings.events.least,
      v => {
        settings.events.least = Math.round(v);
        renderEvents();
      },
      0,
    ),
  );
}
