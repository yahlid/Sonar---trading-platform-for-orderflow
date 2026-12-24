/* The journal panel. */

import { TICK_VALUE } from '../market/markets.js';
import { journalFile } from './file.js';
import { renderLimits } from './limits.js';
import { tradeForm } from './trade-form.js';
import {
  at,
  bookPick,
  bookSay,
  bookSend,
  dollars,
  gain,
  gotIn,
  gotOut,
  groupOf,
  inTicks,
  money,
  openTrade,
  setBookPick,
  trades,
} from './trades.js';
import { persist } from '../app/saved.js';
import { numberBox } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { chart, redraw, settings } from '../state.js';
import { clock, dateText } from '../time/zones.js';

const MOST = 300; // trades in the list
const NONE = {
  live: 'No live trades yet.',
  practice: 'No practice trades yet. Replay a recorded day and write down what you would do.',
  sim: 'No trades on simulated prices yet.',
};

let shownOpen = ''; // the id of the open trade the panel shows

export function renderJournal() {
  if (!$('journalList')) return;
  const list = trades.filter(t => groupOf(t) === settings.book.kind);
  renderLimits();
  renderNow();
  $('journalSum').replaceChildren(...summary(list.filter(t => t.t2)));
  if (!isTyping()) $('journalList').replaceChildren(...rows(list));
  $('journalKind').value = settings.book.kind;
  tickJournal();
}

/* While you write in the list it is not made anew. */
const isTyping = () =>
  $('journalList').contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);

/* ---- the trade of this moment ---- */
function renderNow() {
  const t = openTrade(),
    hint = t
      ? 'Or right-click the chart where you got out.'
      : 'Only a note to yourself. No order is sent. Or right-click the chart where you got in.';
  shownOpen = t?.id || '';
  $('journalNow').replaceChildren(
    ...(t ? openNow() : noneNow()),
    make('small', { textContent: bookSay || hint, className: bookSay ? 'warn' : '' }),
  );
}

const openNow = () => [make('p', { id: 'journalOpen' }), button('I closed it', () => gotOut(), { className: 'wide' })];

function noneNow() {
  const book = settings.book,
    set = v => {
      book.n = v;
      persist();
    },
    title = 'Writes it down at the last price';
  return [
    numberBox(() => book.n, set, { min: 1, max: 9999, whole: true, ariaLabel: 'Contracts', title: 'Contracts' }),
    button('I bought', () => gotIn(1), { title }),
    button('I sold', () => gotIn(-1), { title }),
  ];
}

/* What the open trade makes, with every new price. */
export function tickJournal() {
  const t = openTrade(),
    e = $('journalOpen');
  if ((t?.id || '') !== shownOpen) return renderJournal();
  if (!t || !e || !chart.last) return;
  const n = (chart.last[1] - t.p1) * t.side,
    m = n * (TICK_VALUE[t.root] || 0) * t.n;
  e.replaceChildren(
    make('b', { textContent: `${t.side > 0 ? 'Long' : 'Short'} ${t.n} at ${at(t, t.p1)}` }),
    `, now ${inTicks(n)}, ${gain(m)}`,
  );
}

/* ---- all closed trades together ---- */
function summary(done) {
  if (!done.length) return [];
  const results = done.map(money),
    won = results.filter(m => m > 0),
    lost = results.filter(m => m < 0),
    total = list => list.reduce((a, b) => a + b, 0),
    average = list => total(list) / list.length,
    sum = total(results),
    share = Math.round((won.length / done.length) * 100);
  return [
    make('b', { textContent: gain(sum), className: sum < 0 ? 'down' : 'up' }),
    ` in ${done.length} trade${done.length === 1 ? '' : 's'}, ${share}% won. `,
    won.length && lost.length ? `Average win ${dollars(average(won))}, loss ${dollars(-average(lost))}.` : '',
    settings.limits.fees ? '' : ' Before fees.',
  ];
}

/* ---- the list, newest first, with a heading for every day ---- */
function rows(list) {
  const out = [];
  let day = '';
  for (const t of list.toReversed().slice(0, MOST)) {
    const d = dateText(t.t1, { weekday: 'long', day: 'numeric', month: 'short' });
    if (d !== day) out.push(make('li', { className: 'day', textContent: (day = d) }));
    out.push(tradeRow(t));
  }
  return out.length ? out : [make('li', { className: 'day', textContent: NONE[settings.book.kind] })];
}

function tradeRow(t) {
  const open = bookPick === t.id,
    m = money(t),
    toggle = () => {
      setBookPick(open ? null : t.id);
      renderJournal();
    },
    head = button('', toggle, { ariaExpanded: open, className: 'line' });
  head.append(
    make('time', { textContent: clock(t.t1) }),
    make('b', { textContent: `${t.side > 0 ? 'Long' : 'Short'} ${t.n} ${t.root}` }),
    make('data', {
      textContent: t.t2 ? gain(m) : 'open',
      className: !t.t2 || !m ? '' : m < 0 ? 'down' : 'up',
    }),
    make('span', { textContent: t.t2 ? `${at(t, t.p1)} to ${at(t, t.p2)}` : `at ${at(t, t.p1)}` }),
    t.note && !open ? make('small', { textContent: t.note.split('\n')[0] }) : '',
  );
  return make('li', { className: t.side > 0 ? 'long' : 'short' }, head, ...(open ? [tradeForm(t)] : []));
}

export function setUpPanel() {
  $('journalKind').onchange = e => {
    settings.book.kind = e.target.value;
    setBookPick(null);
    persist();
    renderJournal();
  };
  $('journalShow').checked = settings.book.show;
  $('journalShow').onchange = e => {
    settings.book.show = e.target.checked;
    persist();
    redraw();
  };
  $('journalSave').onclick = journalFile;
  addEventListener('focus', () => bookSend());
}
