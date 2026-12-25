/* The trading panel. For practice only: what you press is filled inside Flowdex. */

import {
  account,
  armOrder,
  atMarket,
  breakeven,
  cancelAll,
  dayMoney,
  desk,
  flat,
  join,
  openMoney,
  setLinked,
} from './account.js';
import { cash } from './draw.js';
import { held, sideOf } from './fills.js';
import { UNITS, partners, tradedRoot } from './setup.js';
import { persist } from '../app/saved.js';
import { listBox, numberBox, switchBox, tickBox } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { market } from '../market/data.js';
import { settings } from '../state.js';

/* Every control knows how to show what is set now. They are made once, so that you can go on typing. */
let syncs = [];
const synced = (e, f) => {
  syncs.push(() => f(e));
  return e;
};

const changed = () => {
  persist();
  sync();
};
const typed = (get, set, props) => {
  const e = numberBox(get, v => (set(v), changed()), { min: 0, max: 1e6, ...props });
  return synced(e, () => document.activeElement !== e && (e.value = get()));
};
const listed = (get, set, choices, props) =>
  synced(
    listBox(get, v => (set(v), changed()), choices, props),
    e => (e.value = get()),
  );

function sync() {
  for (const f of syncs) f();
}

const figure = (id, name) =>
  make('p', { id, className: 'figure' }, make('span', { textContent: name }), make('b', { textContent: '–' }));

const press = (words, f, className = '', title = '') => button(words, f, { className, title });

/* ---- the parts ---- */
function which() {
  const box = make('select', {
    ariaLabel: 'Market to trade',
    title: 'The market you trade. It can be the small contract of the market on the chart.',
    onchange() {
      settings.desk.as[market.root] = box.value;
      changed();
    },
  });
  return synced(box, () => {
    const all = partners(market.root).join();
    if (box.dataset.all !== all) {
      box.dataset.all = all;
      box.replaceChildren(...all.split(',').map(textContent => make('option', { textContent })));
    }
    box.value = tradedRoot();
    box.disabled = account().lots.length + account().orders.length > 0; // what is open belongs to one market
  });
}

const amount = d => [
  listed(
    () => d().by,
    v => (d().by = v),
    [
      ['lots', 'Qty'],
      ['risk', 'Risk $'],
    ],
    { ariaLabel: 'Size by', title: 'A number of contracts, or as many as fit what you want to lose at your SL' },
  ),
  typed(
    () => (d().by === 'risk' ? d().risk : d().n),
    v => (d().by === 'risk' ? (d().risk = v) : (d().n = Math.max(1, Math.round(v)))),
    { ariaLabel: 'Size' },
  ),
];

function sideButtons() {
  const armed = (side, kind, words) =>
    synced(
      press(words, () => armOrder(side, kind), side > 0 ? 'buy' : 'sell', 'Then click the price on the chart'),
      e => (e.ariaPressed = desk.arm?.side === side && desk.arm.kind === kind),
    );
  return [
    make('small', { textContent: 'BUY' }),
    make('small', { textContent: 'SELL' }),
    press('MKT', () => atMarket(1), 'buy', 'Buy now at the best prices offered'),
    press('MKT', () => atMarket(-1), 'sell', 'Sell now at the best prices bid'),
    press('BID', () => join(1), 'buy', 'Buy limit at the best bid'),
    press('ASK', () => join(-1), 'sell', 'Sell limit at the best ask'),
    ...['lmt', 'stp', 'stplmt'].flatMap((k, i) => [1, -1].map(side => armed(side, k, ['LMT', 'STP', 'STP LMT'][i]))),
  ];
}

/* SL, TP, BE and Trail: a tick, what the number is in, and the number. */
function rule(key, name, title, fields) {
  const r = () => settings.desk[key],
    off = e => (e.disabled = !r().on || !settings.desk.oco);
  return make(
    'div',
    { className: 'rule', title },
    make(
      'label',
      {},
      name,
      synced(
        tickBox(r().on, v => {
          r().on = v;
          changed();
        }),
        e => {
          e.checked = r().on;
          e.disabled = !settings.desk.oco;
        },
      ),
    ),
    synced(
      listed(
        () => r().by,
        v => (r().by = v),
        UNITS,
        { ariaLabel: `${name} in` },
      ),
      off,
    ),
    ...fields.map(([k, words]) =>
      synced(
        typed(
          () => r()[k],
          v => (r()[k] = v),
          { ariaLabel: `${name}, ${words}`, title: words, step: 'any' },
        ),
        off,
      ),
    ),
  );
}

export function setUpDesk() {
  const d = () => settings.desk;
  syncs = [];
  $('deskBody').replaceChildren(
    which(),
    figure('deskQty', 'Open Qty'),
    figure('deskOpen', 'Open P/L'),
    figure('deskDay', 'Daily P/L'),
    make('div', { className: 'pairOf' }, ...amount(d)),
    make('p', { className: 'account' }, 'Account', make('b', { textContent: 'Practice' })),
    make(
      'label',
      { className: 'diff', title: 'STP LMT: how far past the stop the limit lies' },
      synced(
        tickBox(d().diffOn, v => {
          d().diffOn = v;
          changed();
        }),
        e => (e.checked = d().diffOn),
      ),
      'Ticks diff.',
      synced(
        typed(
          () => d().diff,
          v => (d().diff = Math.round(v)),
          { max: 1000, ariaLabel: 'Ticks between stop and limit' },
        ),
        e => (e.disabled = !d().diffOn),
      ),
    ),
    make('div', { className: 'sides' }, ...sideButtons()),
    make(
      'div',
      { className: 'pairOf' },
      press('Cancel', cancelAll, 'line', 'Remove the waiting orders. SL and TP stay'),
      press('Breakeven', breakeven, 'line', 'Move the stop to your entry'),
    ),
    press('Cancel and Flat', flat, 'flat', 'Remove all orders and close the position now'),
    make('p', { id: 'deskSay', role: 'status' }),
    make(
      'label',
      { className: 'oco', title: 'Every new position gets these. When SL or TP is filled the other one goes away' },
      'OCO Strategy',
      synced(
        switchBox(d().oco, v => {
          d().oco = v;
          changed();
        }),
        e => (e.checked = d().oco),
      ),
    ),
    make(
      'div',
      { className: 'pairOf' },
      rule('sl', 'SL', 'Stop loss', [['v', 'distance from your entry']]),
      rule('tp', 'TP', 'Take profit', [['v', 'distance from your entry']]),
      rule('be', 'BE', 'Moves the stop to your entry by itself', [
        ['v', 'after this much profit'],
        ['w', 'and so much past your entry'],
      ]),
      rule('trail', 'Trail', 'The stop follows the price', [
        ['v', 'starts after this much profit'],
        ['w', 'stays this far behind'],
      ]),
    ),
    synced(
      press(
        'Link pending orders',
        () => {
          setLinked(!d().linked);
          changed();
        },
        'link',
        'When one waiting order is filled, the others go away',
      ),
      e => (e.ariaPressed = d().linked),
    ),
  );
  tickDesk();
}

/* With every new price. */
export function tickDesk() {
  if (!$('deskSay') || $('desk').hidden) return;
  const s = account(),
    n = held(s),
    side = sideOf(s),
    show = (id, words, sign) => {
      const e = $(id);
      e.dataset.sign = sign > 0 ? 'up' : sign < 0 ? 'down' : '';
      if (e.lastChild.textContent !== words) e.lastChild.textContent = words;
    },
    open = n ? openMoney(s) : 0,
    day = dayMoney(s) + open;
  show('deskQty', n ? `${side > 0 ? '+' : '−'}${n}` : '0', side);
  show('deskOpen', cash(open), open);
  show('deskDay', cash(day), day);
  $('deskSay').textContent = desk.say || 'Practice only. No real order is ever sent.';
  sync();
}
