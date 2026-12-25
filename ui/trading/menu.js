/* Buying and selling from the right-click menu of a chart. For practice, like the trading panel. */

import { account, atMarket, flat, place } from './account.js';
import { tradedRoot } from './setup.js';
import { line, numberBox } from '../common/controls.js';
import { make } from '../common/dom.js';
import { fmt } from '../common/format.js';
import { closePop, item, withMore } from '../common/popup.js';
import { chart, options, settings } from '../state.js';

const SIZES = [1, 2, 5, 10, 15];

/* The usual sizes, the one set in the panel, and a field for any other. */
function sizes() {
  const { by, n } = settings.desk;
  return by === 'lots' && !SIZES.includes(n) ? [...SIZES, n].sort((a, b) => a - b) : SIZES;
}

/* words(n) names what happens, act(n) does it. */
function sized(icon, words, act) {
  const other = () => {
    let n = 1;
    const box = numberBox(
      () => n,
      v => (n = v),
      { min: 1, max: 9999, whole: true, ariaLabel: 'Other amount' },
    );
    return make(
      'form',
      {
        onsubmit(e) {
          e.preventDefault();
          box.onchange({ target: box }); // Enter comes before the change is noticed
          closePop();
          act(n);
        },
      },
      box,
      make('button', { textContent: words('').split(' ')[0] }),
    );
  };
  return withMore(
    line(icon, words(''), () => {}, '›'),
    () => [...sizes().map(n => item(words(n), () => act(n))), other()],
  );
}

const verb = side => (side > 0 ? 'Buy' : 'Sell'),
  what = (side, n) => [verb(side), n, tradedRoot()].filter(Boolean).join(' '),
  sign = side => (side > 0 ? 'up' : 'more');

const now = side =>
  sized(
    sign(side),
    n => `${what(side, n)} at market`,
    n => atMarket(side, n),
  );
const later = (side, kind, p) =>
  sized(
    sign(side),
    n => `${what(side, n)} @ ${fmt(p)} ${kind === 'lmt' ? 'limit' : 'stop'}`,
    n => place(side, kind, p, n),
  );

/* Above the price you can sell with a limit or buy with a stop, below it the other way round. */
export function orderLines(p) {
  const last = chart.last?.[1];
  if (!options.menuOrders || last === undefined) return [];
  const above = p > last ? 1 : -1;
  return [later(-above, 'lmt', p), ...(p === last ? [] : [later(above, 'stp', p)])];
}

export function tradeMenu(p) {
  if (!options.menuOrders || !chart.last) return [];
  const { lots, orders } = account();
  return [
    make('small', { className: 'about', textContent: 'Practice trading, no real orders' }),
    now(1),
    now(-1),
    ...orderLines(p),
    line('close', 'Flatten all', flat, '', { disabled: !lots.length && !orders.length }),
  ];
}
