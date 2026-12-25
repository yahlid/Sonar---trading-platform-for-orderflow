/* The practice account: takes what you press in the panel and on the chart, and follows the market.
   Orders are filled here, inside Flowdex. No real order is ever sent. */

import {
  addOrder,
  attached,
  average,
  drop,
  evenPrice,
  held,
  newAccount,
  onTrade,
  raiseStop,
  sideOf,
  trade,
  walk,
} from './fills.js';
import { toTicks, tradedRoot, worth } from './setup.js';
import { at, dollars, isSim, money, noteTrades, trades, travel } from '../journal/trades.js';
import { toast } from '../common/toasts.js';
import { isShown } from '../tiles/arrange.js';
import { market } from '../market/data.js';
import { current } from '../market/order-book.js';
import { playback } from '../replay/replay.js';
import { chart, redraw, settings } from '../state.js';
import { fullDay } from '../time/session.js';
import { nowMs } from '../time/zones.js';

/* One account for every market, and one of its own for every replay. */
const accounts = new Map(),
  replays = new WeakMap();

export function account() {
  const [all, key] = playback.now ? [replays, playback.now] : [accounts, market.contract];
  // the same market made up anew has other prices, so nothing of before can stay open in it
  const old = !playback.now && accounts.get(key);
  if (old && old.run !== market.run) {
    if (old.lots.length || old.orders.length)
      desk.say = 'The simulated market started again with other prices, so the open position and orders are gone.';
    all.delete(key);
  }
  if (!all.has(key)) {
    const s = newAccount(piece => finished(s, piece));
    Object.assign(s, { ms: market.ms, done: [], sim: isSim(), run: market.run });
    all.set(key, s);
  }
  return all.get(key);
}

export const desk = {
  say: '', // the line under the buttons
  arm: null, // an order that waits for a price: { side, kind }
};
/* Said in the panel, or in the corner while the panel is not on the screen. */
const tell = words => {
  desk.say = words;
  if (words && !isShown('desk')) toast(true, 'Practice trading', words, 4000);
  redraw();
  return false;
};

const last = () => chart.last?.[1];
const describe = (side, n) => `${side > 0 ? 'Bought' : 'Sold'} ${n} ${tradedRoot()}`;
const priced = p => at(market, p);

/* ---- what it made ---- */
export const openMoney = s => (last() === undefined ? 0 : (last() - average(s)) * sideOf(s) * held(s) * worth());

export function dayMoney(s) {
  const today = fullDay(nowMs()),
    list = playback.now
      ? s.done
      : trades.filter(t => t.paper && t.t2 && !t.of && t.sim === s.sim && t.contract === market.contract);
  return list.filter(t => fullDay(t.t2) === today).reduce((a, t) => a + money(t), 0);
}

/* A finished piece goes into the journal. */
function finished(s, { side, n, p1, t1, p2, t2 }) {
  const t = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    ...{ root: tradedRoot(), contract: market.contract, tick: market.tick },
    ...{ kind: 'practice', paper: true, sim: s.sim, of: playback.now?.of || '', run: s.sim ? market.run : '' },
    ...{ side, n, stop: 0, t1, p1, t2, p2, best: null, worst: null, note: '' },
  };
  Object.assign(t, travel(t, t2, p2));
  s.done.push(t);
  const m = money(t);
  desk.say = `Closed ${n} at ${priced(p2)}: ${m > 0 ? '+' : ''}${dollars(m)}.`;
  noteTrades([t]);
}

/* ---- following the market ---- */

/* m: a message as it came in, live or replayed. */
export function followMarket(m) {
  const s = account(),
    fresh = () => protect(s),
    waiting = p => Math.abs(market.depth.get(p) || 0);
  if (playback.now && m.ms < s.ms) goBack(s, m.ms);
  // after a gap, for example when another market was open, what was missed is gone through as well
  const list =
    m.type === 'init' ? (s.lots.length || s.orders.length ? market.trades.filter(t => t[0] > s.ms) : []) : m.trades;
  s.ms = m.ms;
  if (m.status === 'live' || m.status === 'demo') s.sim = isSim();
  for (const t of list) if (s.lots.length || s.orders.length) onTrade(s, t, fresh, waiting);
}

/* Going back in a replay: what you did later has not happened yet. */
function goBack(s, ms) {
  if (s.lots.length || s.orders.length)
    desk.say = 'You went back in time, so the open position and orders were removed.';
  Object.assign(s, { lots: [], orders: [], plan: {}, best: null, done: s.done.filter(t => t.t2 <= ms) });
}

/* ---- the plan for a new position ---- */
function protect(s) {
  const d = settings.desk,
    n = held(s),
    far = (r, v = r.v) => toTicks(r.by, v, n);
  desk.say = `${describe(sideOf(s), n)} at ${priced(Math.round(average(s)))}.`;
  if (!d.oco) return;
  if (d.sl.on) addExit(s, 'sl', Math.max(1, far(d.sl)));
  if (d.tp.on) addExit(s, 'tp', Math.max(1, far(d.tp)));
  s.plan = {
    be: d.be.on ? { after: far(d.be), plus: far(d.be, d.be.w) } : null,
    trail: d.trail.on ? { after: far(d.trail), by: Math.max(1, far(d.trail, d.trail.w)) } : null,
  };
}

function addExit(s, role, ticks) {
  const side = sideOf(s),
    from = Math.round(average(s)),
    p = from + side * ticks * (role === 'tp' ? 1 : -1);
  return addOrder(s, {
    kind: role === 'tp' ? 'lmt' : 'stp',
    side: -side,
    p,
    role,
    ahead: Math.abs(market.depth.get(p) || 0),
  });
}

/* ---- how many contracts ---- */
function wanted() {
  const d = settings.desk;
  if (d.by === 'lots') return d.n;
  if (!d.oco || !d.sl.on || d.sl.by === 'money')
    return (tell('To size by risk, switch on SL and set it in ticks or points.'), 0);
  const each = Math.max(1, toTicks(d.sl.by, d.sl.v, 1)) * worth() + settings.limits.fees,
    n = Math.floor(d.risk / each + 1e-9);
  if (!n) tell(`One contract already risks ${dollars(each)}.`);
  return n;
}

const ready = () =>
  (current() && last() !== undefined) || tell('There are no current prices, so nothing can be filled.');

/* ---- the buttons ---- */

/* At once, at the best prices that wait on the other side. */
export function atMarket(side, n = wanted()) {
  if (!ready() || !n) return;
  const s = account(),
    list = walk(side > 0 ? market.asks : market.bids, side, n),
    t = Math.round(nowMs());
  let started = false;
  for (const [p, k] of list.length ? list : [[last(), n]]) trade(s, side, k, p, t, () => (started = true));
  if (started) protect(s);
  redraw();
}

/* Joins the best price on your own side. */
export function join(side) {
  const p = (side > 0 ? market.bids : market.asks)[0]?.[0];
  if (p === undefined) return tell('Nothing is waiting there now.');
  place(side, 'lmt', p);
}

const WORDS = { lmt: 'LMT', stp: 'STP', stplmt: 'STP LMT' };
export const kindWords = o => WORDS[o.kind];

/* The next click on a chart gives the price. Pressed again: never mind. */
export function armOrder(side, kind) {
  const same = desk.arm?.side === side && desk.arm.kind === kind;
  desk.arm = same ? null : { side, kind };
  tell(same ? '' : `Click the price on the chart for your ${side > 0 ? 'buy' : 'sell'} ${WORDS[kind]}.`);
}
export function disarm() {
  const was = desk.arm;
  desk.arm = null;
  if (was) tell('');
  return !!was;
}

const stopFits = (side, p) =>
  (p - last()) * side > 0 ||
  tell(`A ${side > 0 ? 'buy' : 'sell'} stop has to be ${side > 0 ? 'above' : 'below'} the price.`);

export function place(side, kind, p, amount = 0) {
  if (!ready()) return;
  if (kind !== 'lmt' && !stopFits(side, p)) return;
  let n = amount || wanted();
  if (!n) return;
  const s = account();
  if (kind === 'lmt') {
    const now = walk(side > 0 ? market.asks : market.bids, side, n, p),
      got = now.reduce((a, [, k]) => a + k, 0);
    if (got) atMarket(side, got); // the price is there already
    n -= got;
    if (!n) return;
  }
  const d = settings.desk;
  s.linked = d.linked;
  addOrder(s, { kind, side, n, p, past: d.diffOn ? d.diff : 0, ahead: Math.abs(market.depth.get(p) || 0) });
  tell(`${side > 0 ? 'Buy' : 'Sell'} ${n} ${WORDS[kind]} waits at ${priced(p)}.`);
}

/* ---- what stands on the chart ---- */
export function moveOrder(o, p) {
  const s = account();
  if (!s.orders.includes(o) || p === o.p) return;
  if (o.kind !== 'lmt' && !stopFits(o.side, p)) return;
  if (o.kind === 'lmt' && (last() - p) * o.side <= 0 && ready()) {
    // moved to where it is filled at once
    drop(s, o);
    return atMarket(o.side, o.role ? held(s) : o.n);
  }
  Object.assign(o, { p, ahead: Math.abs(market.depth.get(p) || 0) });
  tell('');
}

export function cancelOrder(o) {
  const s = account();
  drop(s, o);
  if (o.role === 'sl') s.plan = {}; // otherwise it would come back by itself
  tell('');
}

export function cancelAll() {
  const s = account(),
    n = s.orders.filter(o => !o.role).length;
  s.orders = s.orders.filter(o => o.role);
  desk.arm = null;
  tell(n ? `${n} waiting order${n === 1 ? '' : 's'} removed.` : 'No waiting orders. SL and TP stay with the position.');
}

export function flat() {
  const s = account();
  s.orders = s.orders.filter(o => o.role);
  desk.arm = null;
  if (s.lots.length) atMarket(-sideOf(s), held(s));
  else tell('You are flat.');
}

export function breakeven() {
  const s = account();
  if (!s.lots.length) return tell('No open position.');
  const p = evenPrice(s),
    now = attached(s, 'sl');
  if ((last() - p) * sideOf(s) <= 0) return tell('The price has not passed your entry yet.');
  if (now && now.p === p) return;
  if (now) now.p = p;
  else raiseStop(s, p);
  s.plan.be = null;
  tell(`Your stop is at your entry, ${priced(p)}.`);
}

/* The small buttons beside the position and the stop. */
export function giveExit(role) {
  const s = account(),
    r = settings.desk[role];
  if (!s.lots.length || attached(s, role)) return;
  const o = addExit(s, role, Math.max(1, toTicks(r.by, r.v, held(s)) || 40));
  // never where it would fill at once
  if ((o.p - last()) * sideOf(s) * (role === 'tp' ? 1 : -1) <= 0) o.p = last() + sideOf(s) * (role === 'tp' ? 4 : -4);
  tell('');
}

export function toggleTrail() {
  const s = account(),
    stop = attached(s, 'sl');
  if (!stop) return;
  s.best = last();
  s.plan.trail = s.plan.trail ? null : { after: -Infinity, by: Math.max(1, Math.abs(last() - stop.p)) };
  tell(s.plan.trail ? `The stop follows the price, ${s.plan.trail.by} ticks behind.` : 'The stop stays where it is.');
}

export function setLinked(on) {
  settings.desk.linked = account().linked = on;
}

/* The click that an armed order was waiting for. */
export function armedClick(p) {
  const { side, kind } = desk.arm;
  desk.arm = null;
  place(side, kind, p);
}
