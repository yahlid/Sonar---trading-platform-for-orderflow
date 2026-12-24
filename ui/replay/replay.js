/* Plays recorded or loaded data again. */

import { connect, receive, setStatus, ws } from '../app/connection.js';
import { arrange } from '../tiles/arrange.js';
import { $ } from '../common/dom.js';
import { clamp } from '../common/math.js';
import { renderJournal } from '../journal/panel.js';
import { market } from '../market/data.js';
import { FINE, thin } from '../market/order-book.js';
import { settings } from '../state.js';
import { clock, dateText } from '../time/zones.js';

export const playback = {
  now: null,
};

export const SPEEDS = [0.25, 0.5, 1, 2, 5, 10];
const lateBy = (list, ms, at) => {
  let a = 0,
    b = list.length;
  while (a < b) {
    const m = (a + b) >> 1;
    at(list[m]) <= ms ? (a = m + 1) : (b = m);
  }
  return a;
};

export function startReplay(src, name, of = '') {
  src.book = src.book.filter(b => b[2].length);
  const rows = src.book.flatMap(b => b[2]),
    T = src.trades;
  if (!rows.length) return false;
  const from = rows[0][0],
    to = Math.max(rows[rows.length - 1][0], T.length ? T[T.length - 1][0] : 0);
  playback.now = {
    src,
    rows,
    name,
    of,
    from,
    to,
    t: from,
    r: 0,
    k: 0,
    v: 0,
    play: false,
    speed: 1,
    at: 0,
    thin: new Map(),
  };
  market.contract = '';
  document.body.classList.add('replaying');
  $('replayBar').hidden = false;
  $('symbol').disabled = true;
  $('toasts').replaceChildren();
  Object.assign($('replayAt'), { min: from, max: to, step: 100 });
  jump(from + Math.min(3e5, (to - from) / 4));
  arrange();
  return true;
}

export function stopReplay() {
  if (!playback.now) return;
  playback.now = null;
  document.body.classList.remove('replaying');
  $('replayBar').hidden = true;
  $('symbol').disabled = false;
  $('toasts').replaceChildren();
  market.contract = '';
  market.bids = [];
  market.asks = [];
  setStatus('connecting');
  setTimeout(renderJournal);
  ws.onclose = null;
  ws.close();
  connect();
  arrange();
}

export function jump(t) {
  // rebuild everything as it was known at that moment, nothing from later
  $('toasts').replaceChildren();
  const R = playback.now,
    s = R.src;
  R.t = t = clamp(Math.round(t), R.from, R.to);
  R.r = lateBy(R.rows, t, r => r[0]);
  R.k = lateBy(s.trades, t, x => x[0]);
  R.v = lateBy(s.events, t, e => e.s);
  const n = lateBy(s.book, t, b => b[2][0][0]),
    book = s.book.slice(0, n).map((b, i) => {
      if (i === n - 1)
        return [
          b[0],
          b[1],
          b[2].slice(
            0,
            lateBy(b[2], t, r => r[0]),
          ),
        ];
      if (i >= n - FINE) return [b[0], b[1], [...b[2]]];
      if (!R.thin.has(i)) R.thin.set(i, thin(b[2]));
      return [b[0], b[1], R.thin.get(i)];
    });
  receive({
    type: 'init',
    root: s.root,
    contract: s.contract,
    tick: s.tick,
    day: s.day,
    big: s.big,
    minutes: s.minutes.filter(r => r[0] + 6e4 <= t),
    trades: s.trades.slice(0, R.k),
    book,
    events: s.events.slice(0, R.v),
    ...stamp(t),
  });
  syncReplay();
}

const stamp = ms => ({ ms, status: 'replay', note: playback.now.name, bids: null, asks: null });

function advance(t) {
  const R = playback.now,
    s = R.src,
    m = { type: 'update', trades: [], events: [], rows: [] };
  R.t = t = Math.min(t, R.to);
  while (R.r < R.rows.length && R.rows[R.r][0] <= t) m.rows.push(R.rows[R.r++]);
  while (R.k < s.trades.length && s.trades[R.k][0] <= t) m.trades.push(s.trades[R.k++]);
  while (R.v < s.events.length && s.events[R.v].s <= t) m.events.push(s.events[R.v++]);
  receive({ ...m, ...stamp(t) });
  if (t >= R.to) R.play = false;
  syncReplay();
}

const upcoming = () => {
  const R = playback.now;
  return Math.min(R.rows[R.r]?.[0] ?? Infinity, R.src.trades[R.k]?.[0] ?? Infinity, R.src.events[R.v]?.s ?? Infinity);
};

export function stepOn() {
  const t = upcoming();
  playback.now.play = false;
  if (t < Infinity) advance(t);
  else syncReplay();
}

export function stepBack() {
  const R = playback.now,
    last = (list, at) => {
      const k = lateBy(list, R.t - 1, at);
      return k ? at(list[k - 1]) : -Infinity;
    };
  R.play = false;
  const t = Math.max(
    last(R.rows, r => r[0]),
    last(R.src.trades, x => x[0]),
  );
  if (t >= R.from) jump(t);
  else syncReplay();
}

export function play() {
  const R = playback.now;
  if (R.t >= R.to) jump(R.from);
  R.play = !R.play;
  R.at = performance.now();
  syncReplay();
}

export function syncReplay() {
  const R = playback.now;
  $('replayPlay').textContent = R.play ? 'Pause' : 'Play';
  $('replayPlay').setAttribute('aria-pressed', R.play);
  if (document.activeElement !== $('replayAt') || !R.drag) $('replayAt').value = R.t;
  $('replayClock').textContent =
    `${dateText(R.t, { weekday: 'short', day: 'numeric', month: 'short' })} ${clock(R.t, true)}${settings.time.h12 ? '' : '.' + Math.floor((R.t % 1000) / 100)}`;
  market.pace = R.play ? R.speed : 0;
}

export const replayLoaded = () =>
  startReplay(
    {
      root: market.root,
      contract: market.contract,
      tick: market.tick,
      day: market.day,
      big: market.bigDefault,
      simulated: market.status === 'demo',
      minutes: [...market.minutes],
      trades: [...market.trades],
      book: market.book.map(b => [b.t, b.base, [...b.rows]]),
      events: [...market.log],
    },
    `${market.contract}${market.status === 'demo' ? ', simulated' : ''}`,
  );

export function setUpReplay() {
  setInterval(() => {
    const R = playback.now,
      now = performance.now();
    if (!R?.play) return;
    let t = R.t + Math.min(1000, now - R.at) * R.speed;
    R.at = now;
    const next = upcoming();
    if (next < Infinity && next - t > 1e4) t = next - 1000; // nothing was recorded here: skip it
    advance(t);
  }, 100);
}
