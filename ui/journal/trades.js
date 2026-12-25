/* The trades you write down, and what they made. */

import { TICK_VALUE } from '../market/markets.js';
import { persist } from '../app/saved.js';
import { seek } from '../common/math.js';
import { fits } from './limits.js';
import { renderJournal } from './panel.js';
import { market } from '../market/data.js';
import { playback } from '../replay/replay.js';
import { chart, redraw, settings } from '../state.js';
import { nowMs } from '../time/zones.js';

const LIMIT_START = { dayLoss: 0, room: 0, per: 0, most: 0, fees: 0, stop: 40, at: 0, roomAt: 0 };
export const cleanLimits = r =>
  Object.fromEntries(
    Object.entries(LIMIT_START).map(([k, v]) => [k, Number.isFinite(r?.[k]) && r[k] >= 0 && r[k] < 1e14 ? r[k] : v]),
  );

export const cleanBook = b => ({
  show: b?.show !== false,
  kind: ['practice', 'sim'].includes(b?.kind) ? b.kind : 'live',
  n: Number.isInteger(b?.n) && b.n > 0 && b.n < 1e4 ? b.n : 1,
  open: b?.open !== false,
});

export let trades = []; // bookOpen: the open trade the panel shows
export let bookSay = '';
export let bookPick = null;
export const groupOf = t => (t.kind === 'live' ? 'live' : t.sim ? 'sim' : 'practice'); // each has its own list and total

/* Was it on these prices? Invented prices are different every time, so a trade on them only fits the market it was made in. */
export const onThese = t =>
  t.contract === market.contract &&
  t.sim === isSim() &&
  (!t.sim || ((playback.now?.of || '') === t.of && (!!t.of || t.run === market.run)));

/* Are the prices of this moment invented? */
export const isSim = () => (playback.now ? !!playback.now.src.simulated : !!market.run);

const practising = () => !!playback.now || market.status === 'demo';

export const kindNow = () => (practising() ? 'practice' : 'live');

export const inTicks = n => `${n > 0 ? '+' : ''}${n} tick${Math.abs(n) === 1 ? '' : 's'}`;

export const dollars = v =>
  `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 1000 && v % 1 ? 2 : 0 })}`;

export const gain = v => (v > 0 ? '+' : '') + dollars(v);

export const at = (t, p) => (p * t.tick).toFixed(t.tick === 0.1 ? 1 : 2);

export const ticksOf = t => (t.t2 ? (t.p2 - t.p1) * t.side : null);

export const money = t => (t.t2 ? ticksOf(t) * (TICK_VALUE[t.root] || 0) * t.n - settings.limits.fees * t.n : 0);

export const openTrade = () =>
  trades.find(
    t => !t.t2 && t.t1 <= nowMs() + 1 && onThese(t) && t.kind === kindNow() && t.of === (playback.now?.of || ''),
  );

function goodTrade(t) {
  const num = (v, d = null) => (Number.isFinite(v) ? v : d);
  if (typeof t?.id !== 'string' || !Number.isFinite(t.t1) || !Number.isFinite(t.p1)) return null;
  return {
    id: t.id,
    root: String(t.root || ''),
    contract: String(t.contract || ''),
    tick: num(t.tick, 0.25),
    kind: t.kind === 'live' ? 'live' : 'practice',
    sim: !!t.sim,
    paper: !!t.paper, // filled in the trading panel, not written down
    of: String(t.of || ''),
    run: String(t.run || ''),
    side: t.side < 0 ? -1 : 1,
    n: Math.max(1, Math.round(num(t.n, 1))),
    stop: num(t.stop, 0),
    t1: t.t1,
    p1: Math.round(t.p1),
    t2: num(t.t2, 0),
    p2: Math.round(num(t.p2, 0)),
    best: num(t.best),
    worst: num(t.worst),
    note: String(t.note || '').slice(0, 4000),
  };
}

export async function bookSend(change) {
  try {
    const r = await fetch(
        '/journal',
        change ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) } : {},
      ),
      a = await r.json();
    if (!r.ok) throw Error(a.error);
    trades = a
      .map(goodTrade)
      .filter(Boolean)
      .sort((x, y) => x.t1 - y.t1);
    if (change) bookSay = '';
  } catch (e) {
    bookSay = e.message?.startsWith('Failed') || !e.message ? 'Not saved: the app is not running.' : e.message;
  }
  redraw();
  renderJournal();
}

/* Finished practice trades, written one after the other. */
let writing = Promise.resolve();
export function noteTrades(list) {
  trades = [...trades, ...list];
  for (const put of list) writing = writing.then(() => bookSend({ put }));
  renderJournal();
}

/* side: 1 bought, -1 sold. Without a moment and price it is now, at the last price. */
export function gotIn(side, when = nowMs(), p = chart.last?.[1]) {
  if (p === undefined || !settings) return;
  if (!playback.now && !['live', 'demo'].includes(market.status) && arguments.length < 2) {
    bookSay = 'There is no current price now. Right-click the chart where you got in.';
    return renderJournal();
  }
  when = Math.min(when, nowMs());
  const L = settings.limits,
    t = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      root: market.root,
      contract: market.contract,
      tick: market.tick,
      kind: kindNow(),
      sim: isSim(),
      run: market.run,
      of: playback.now?.of || '',
      side,
      n: settings.book.n,
      stop: L.stop,
      t1: Math.round(when),
      p1: p,
      t2: 0,
      p2: 0,
      best: null,
      worst: null,
      note: '',
    };
  const fit = t.kind === 'live' && fits(t.root, t.stop);
  settings.book.kind = groupOf(t);
  bookPick = t.id;
  persist();
  bookSend({ put: t }).then(() => {
    if (fit && fit.n < t.n && !bookSay) {
      bookSay = `That is more than your limits fit: ${fit.n} ${t.root} with this stop.`;
      renderJournal();
    }
  });
}

export function gotOut(when = nowMs(), p = chart.last?.[1]) {
  const t = openTrade();
  if (!t || p === undefined) return;
  when = Math.min(Math.round(when), nowMs());
  if (when < t.t1) {
    bookSay = 'The exit has to be after the entry.';
    return renderJournal();
  }
  bookSend({ put: { ...t, t2: when, p2: p, ...travel(t, when, p) } });
}

/* How far price went for you and against you while the trade was open, in ticks. */
export function travel(t, t2, p2) {
  const d = market.trades;
  if (!d.length || d[0][0] > t.t1 || t.contract !== market.contract) return { best: null, worst: null };
  let best = Math.max(0, (p2 - t.p1) * t.side),
    worst = Math.min(0, (p2 - t.p1) * t.side);
  for (let k = seek(d, t.t1); k < d.length && d[k][0] <= t2; k++) {
    const m = (d[k][1] - t.p1) * t.side;
    if (m > best) best = m;
    if (m < worst) worst = m;
  }
  return { best, worst: -worst };
}

/* ---- on the charts ---- */
/* What a trade made: in ticks, points or money. Fees are only taken off once a trade is closed. */
export const result = (t, n, as, closed) =>
  as === 'none'
    ? ''
    : as === 'ticks'
      ? inTicks(n)
      : as === 'points'
        ? `${n > 0 ? '+' : ''}${(n * t.tick).toFixed(2)} points`
        : gain(closed ? money(t) : n * (TICK_VALUE[t.root] || 0) * t.n);

export function setBookPick(value) {
  return (bookPick = value);
}

export function setBookSay(value) {
  return (bookSay = value);
}
