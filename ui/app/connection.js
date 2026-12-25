/* Live data from the server. */

import { announce, checkAlerts, heard } from '../alerts/alerts.js';
import { resetView } from './toolbar.js';
import { $, make } from '../common/dom.js';
import { mouse, pickDrawing } from '../drawings/hand.js';
import { keepNow } from '../drawings/history.js';
import { clearMeasure } from '../drawings/mouse.js';
import { syncTools } from '../drawings/toolbar.js';
import { renderJournal } from '../journal/panel.js';
import { add, rebuild } from '../market/bars.js';
import { market } from '../market/data.js';
import { addBook, loadBook } from '../market/order-book.js';
import { loadEvents, putEvent } from '../market/order-events.js';
import { setDomMid } from '../panels/dom.js';
import { mergeNews, setCalendar } from '../panels/news.js';
import { playback } from '../replay/replay.js';
import { followMarket } from '../trading/account.js';
import { closeCard } from '../settings/card.js';
import { chart, each, redraw } from '../state.js';

/* ---- data ---- */
export let ws;
export function setStatus(s, n) {
  const was = market.status;
  market.status = s;
  $('status').dataset.s = s;
  $('status').textContent =
    { live: 'Live', demo: 'Demo', offline: 'Offline', connecting: 'Connecting…', stale: 'Old data', replay: 'Replay' }[
      s
    ] + (n ? ': ' + n.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : '');
  const bad = s === 'stale' || s === 'offline',
    why = n || 'no connection';
  $('flag').hidden = !bad || !market.trades.length;
  $('flag').textContent = `Not live: ${why[0].toLowerCase() + why.slice(1)}`;
  $('last').classList.toggle('old', bad);
  if (bad && was !== s && (was === 'live' || was === 'demo'))
    announce('lost', '', false, s === 'stale' ? 'No new data' : 'Connection lost', why);
}

/* The best orders on each side, read from the book on screen. Used for replay, where nobody sends them. */
function bestOf(side) {
  const out = [];
  for (const [p, s] of market.depth) if (s * side > 0) out.push([p, Math.abs(s)]);
  return out.sort((a, b) => (a[0] - b[0]) * side).slice(0, 60);
}

/* Everything new on screen comes through here, live or replayed. */
export function receive(m) {
  if (m.type === 'init') {
    const same = market.contract === m.contract;
    if (!same) setTimeout(renderJournal);
    if (!playback.now) market.run = m.run || '';
    Object.assign(market, {
      tick: m.tick,
      root: m.root,
      contract: m.contract,
      day: m.day,
      bigDefault: m.big,
      minutes: m.minutes,
      trades: m.trades,
    });
    loadBook(m.book);
    loadEvents(m.events);
    if (m.symbols) $('symbol').replaceChildren(...m.symbols.map(s => make('option', { textContent: s })));
    $('symbol').value = m.root;
    document.title = `${playback.now ? 'Replay ' : ''}${m.contract} Flowdex`;
    if (!same) {
      setDomMid(null);
      mouse.draft = mouse.moving = null;
      clearMeasure();
      pickDrawing(null);
      closeCard();
      keepNow();
      heard.clear();
      syncTools();
    }
    each(() => {
      rebuild();
      if (!same) resetView();
      else if (playback.now) chart.end = null;
    });
  } else {
    for (const t of m.trades) market.trades.push(t);
    if (m.trades.length)
      each(() => {
        for (const t of m.trades) add(t);
        chart.indsDue = true;
      });
    if (market.trades.length > 420000) market.trades.splice(0, 20000);
    for (const r of m.rows || (m.book ? [m.book] : [])) addBook(r);
    for (const e of m.events) market.log.push(e);
  }
  market.ms = m.ms;
  market.at = performance.now();
  const old = m.status === 'stale' || m.status === 'offline';
  if (!playback.now) market.pace = 1;
  market.bids = old ? [] : m.bids || bestOf(-1);
  market.asks = old ? [] : m.asks || bestOf(1);
  setStatus(m.status, m.note);
  followMarket(m);
  if (m.type === 'update') checkAlerts(m.trades, m.events.map(putEvent));
  redraw();
}

export function connect() {
  ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'news') {
      setCalendar(m.events);
      market.newsNote = m.note;
      return mergeNews();
    }
    if (!playback.now) receive(m);
  };
  ws.onclose = () => {
    if (!playback.now) {
      market.bids = [];
      market.asks = [];
      redraw();
      setStatus('offline', 'App stopped, retrying…');
    }
    setTimeout(connect, 2000);
  };
}

export function setUpConnection() {
  $('symbol').onchange = e => {
    setStatus('connecting');
    ws.send(JSON.stringify({ symbol: e.target.value }));
  };
}
