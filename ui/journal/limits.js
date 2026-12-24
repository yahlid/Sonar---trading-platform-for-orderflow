/* The limits of your account, typed in by hand. */

import { MICRO, TICK_VALUE } from '../market/markets.js';
import { persist } from '../app/saved.js';
import { $, make } from '../common/dom.js';
import { dollars, money, trades } from './trades.js';
import { market } from '../market/data.js';
import { settings } from '../state.js';
import { fullDay } from '../time/session.js';
import { dateText } from '../time/zones.js';

/* ---- limits ---- */
/* How many contracts fit a stop. Losses written down since then are taken off; wins never add room. */
const lost = f =>
  Math.min(
    0,
    trades.filter(t => t.kind === 'live' && t.t2 && f(t)).reduce((a, t) => a + money(t), 0),
  );

const lostToday = () => {
  const d = fullDay(Date.now());
  return lost(t => fullDay(t.t2) === d);
};

export function fits(root, stop) {
  const L = settings.limits,
    tick = TICK_VALUE[root];
  if (!tick || !stop || !(L.dayLoss || L.room || L.per)) return null;
  const each = stop * tick + L.fees;
  const left = [
    L.per && ['your risk per trade', L.per],
    L.dayLoss && ['what is left of your daily loss limit', Math.max(0, L.dayLoss + lostToday())],
    L.room && ['the room to your max loss', Math.max(0, L.room + lost(t => t.t2 > L.roomAt))],
  ]
    .filter(Boolean)
    .sort((a, b) => a[1] - b[1]);
  const [why, room] = left[0],
    raw = Math.floor(room / each + 1e-9),
    n = L.most ? Math.min(raw, L.most) : raw;
  return {
    n,
    each,
    room,
    why: n < raw ? 'the most contracts you may hold' : why,
    left,
    micro: MICRO[root] ? Math.floor(room / ((stop * tick) / 10 + L.fees) + 1e-9) : 0,
  };
}

function limitWords() {
  const L = settings.limits,
    f = fits(market.root, L.stop);
  if (!TICK_VALUE[market.root]) return ['', 'The value of a tick in this market is not known here.'];
  if (!f)
    return [
      'Your limits',
      'Type the numbers from your Lucid dashboard and see how many contracts fit your stop. Tidemark cannot see your account.',
    ];
  return [
    f.n
      ? `${f.n} ${market.root} fit${f.n === 1 ? 's' : ''} a ${L.stop} tick stop`
      : `No ${market.root} fits a ${L.stop} tick stop`,
    f.n
      ? `Loses ${dollars(f.each * f.n)} if it is hit, ${dollars(f.each)} each. Set by ${f.why}.`
      : `One loses ${dollars(f.each)}, and ${f.why} is ${dollars(f.room)}.${f.micro ? ` ${f.micro} ${MICRO[market.root]} would fit.` : ''}`,
  ];
}

export function renderLimits() {
  const L = settings.limits,
    [head, more] = limitWords(),
    old = L.at && fullDay(L.at) !== fullDay(Date.now()),
    field = (label, k, hint, whole) => {
      const b = make('input', {
        type: 'number',
        min: 0,
        step: whole ? 1 : 'any',
        value: L[k] || '',
        placeholder: '–',
        onchange() {
          const v = +b.value;
          if (v >= 0 && v < 1e9) {
            L[k] = whole ? Math.round(v) : v;
            if (k !== 'stop') L.at = Date.now();
            if (k === 'room') L.roomAt = Date.now();
            persist();
          }
          renderLimits();
        },
      });
      return make('label', { className: 'row field', title: hint }, label, b);
    };
  const d = make('details', { open: settings.book.open }, make('summary', {}, make('b', { textContent: head })));
  d.ontoggle = () => {
    if (settings.book.open !== d.open) {
      settings.book.open = d.open;
      persist();
    }
  };
  d.append(
    make('p', { textContent: more }),
    field(
      `Stop, ticks (${dollars(TICK_VALUE[market.root] || 0)} each)`,
      'stop',
      'Also used for trades you write down',
      true,
    ),
    field(
      'Daily loss limit, $',
      'dayLoss',
      'What you may lose in one day. Only losses you write down here as live trades are taken off.',
    ),
    field(
      'Room to max loss now, $',
      'room',
      'Your balance minus the balance at which the account is closed. It can move, so type it again each day.',
    ),
    field('Risk per trade, $', 'per', 'What you want to lose at most on one trade'),
    field('Most contracts allowed', 'most', 'What your account may hold in this market', true),
    field('Fees per contract, $', 'fees', 'For buying and selling together'),
    ...(old
      ? [
          make('p', {
            className: 'warn',
            textContent: `Typed in on ${dateText(L.at, { weekday: 'long', day: 'numeric', month: 'short' })}. Check them, above all the room to max loss.`,
          }),
        ]
      : []),
  );
  const off = lostToday();
  if (L.dayLoss && off < 0)
    d.append(
      make('p', {
        textContent: `${dollars(-off)} lost in live trades written down today is taken off the daily limit.`,
      }),
    );
  const focus =
    document.activeElement?.closest?.('#limits') &&
    [...$('limits').querySelectorAll('input')].indexOf(document.activeElement);
  $('limits').replaceChildren(d);
  if (focus >= 0 && focus !== false) $('limits').querySelectorAll('input')[focus]?.focus();
}
