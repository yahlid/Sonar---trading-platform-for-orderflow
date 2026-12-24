/* Says something when a price or a large order asks for it. */

import { beep } from './sound.js';
import { toast } from '../common/toasts.js';
import { persist } from '../app/saved.js';
import { tell } from '../chart/order-events.js';
import { font, rect, seg, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { DESK, askProgram } from '../common/files.js';
import { fmt } from '../common/format.js';
import { median, seek } from '../common/math.js';
import { absorbed } from '../market/absorption.js';
import { market } from '../market/data.js';
import { keyLevels } from '../market/levels.js';
import { sizeOf } from '../market/order-events.js';
import { playback } from '../replay/replay.js';
import { active, chart, charts, options, redraw, settings, use } from '../state.js';
import { palette } from '../theme/palettes.js';
import { nowMs } from '../time/zones.js';

/* ---- alerts ---- */
export const ALERTS = {
  price: 'Price reaches a level I set',
  level: 'Price reaches a key level',
  ice: 'Possible iceberg',
  pull: 'Large order pulled',
  fill: 'Large order filled',
  add: 'Large order placed',
  abs: 'Absorption',
  big: 'Big trade',
  lost: 'Data stops or is old',
};

const ALERT_START = {
  price: true,
  level: true,
  ice: true,
  pull: true,
  fill: false,
  add: false,
  abs: false,
  big: false,
  lost: true,
  size: 0,
  near: 20,
  wait: 30,
  sound: 'price',
  volume: 0.5,
  desktop: false,
  mute: false,
  show: true,
};

export const cleanAlerts = a =>
  Object.fromEntries(
    Object.entries(ALERT_START).map(([k, v]) => [
      k,
      typeof a?.[k] === typeof v &&
      (typeof v !== 'number' || (Number.isFinite(a[k]) && a[k] >= 0)) &&
      (k !== 'sound' || ['none', 'price', 'all'].includes(a[k]))
        ? a[k]
        : v,
    ]),
  );

export const cleanPrices = a =>
  Object.fromEntries(
    Object.entries(a || {})
      .filter(([, l]) => Array.isArray(l))
      .map(([k, l]) => [
        k,
        l
          .filter(q => Number.isInteger(q?.p))
          .slice(0, 50)
          .map(q => ({ p: q.p, from: Math.sign(q.from) || 0 })),
      ]),
  );

export const pricesHere = () => (settings.prices[market.root] ||= []);

export const heard = new Map();
export const recent = [];
/* The same thing at the same price is announced once, then not again for the chosen time. */
export function announce(kind, id, up, head, ...lines) {
  const A = settings.alerts,
    now = performance.now(),
    key = kind + id;
  if (!A[kind] || now - (heard.get(key) ?? -1e9) < A.wait * 1000) return false;
  heard.set(key, now);
  if (heard.size > 500) heard.delete(heard.keys().next().value);
  lines = lines.filter(Boolean);
  if (playback.now) head = 'Replay: ' + head;
  recent.unshift({ t: nowMs(), head, line: lines[0] || '' });
  recent.length = Math.min(recent.length, 15);
  if (A.show || kind === 'lost')
    toast(up, head, ...lines, kind === 'price' || kind === 'level' || kind === 'lost' ? 30000 : 9000);
  if (!A.mute && A.sound !== 'none')
    if (A.sound === 'all' || (A.sound === 'price' && (kind === 'price' || kind === 'level' || kind === 'lost')))
      beep(up);
  if (A.desktop && !playback.now && DESK)
    askProgram('notify', { title: `${market.root}: ${head}`, text: lines.join('\n') || ' ' }).catch(() => {});
  else if (A.desktop && !playback.now && window.Notification?.permission === 'granted')
    new Notification(`${market.root}: ${head}`, { body: lines.join('\n'), tag: key });
  return true;
}

const loudEnough = e =>
  (settings.alerts.size ? sizeOf(e) >= settings.alerts.size : e.loud) &&
  (e.k !== 'pull' || !settings.alerts.near || e.b <= settings.alerts.near);

/* A key level is announced when price reaches it from a distance, then not again until price has been well away from it:
   twice the usual range of a minute. Otherwise a price hovering around VWAP would ring all day. */
export const levelSeen = new Map();

let levelAway = { at: 0, n: 8 };
function levelAlerts(trades) {
  const c = charts.find(q => q.o.view === 'flow' && q.o.flowLevels) || charts.find(q => q.o.levels) || active;
  use(c);
  const now = trades[trades.length - 1][0],
    list = keyLevels(true);
  if (now - levelAway.at > 6e4 || now < levelAway.at) {
    const by = new Map();
    for (let k = seek(market.trades, now - 36e5); k < market.trades.length; k++) {
      const [t, p] = market.trades[k],
        m = Math.floor(t / 6e4),
        r = by.get(m);
      if (!r) by.set(m, [p, p]);
      else {
        if (p < r[0]) r[0] = p;
        if (p > r[1]) r[1] = p;
      }
    }
    levelAway = { at: now, n: Math.max(8, 2 * median([...by.values()].map(r => r[1] - r[0]))) };
  }
  for (const [group, name, p, done] of list) {
    if (!done) {
      levelSeen.delete(name);
      continue;
    }
    let s = levelSeen.get(name);
    if (!s || (group !== 'lvVwap' && s.p !== p)) levelSeen.set(name, (s = { side: 0 }));
    s.p = p;
    for (const [, q] of trades) {
      if (s.side && (q - p) * s.side <= 0) {
        const below = s.side < 0;
        s.side = 0;
        announce(
          'level',
          name,
          below,
          `Price reached ${name === 'VWAP' ? name : name[0].toLowerCase() + name.slice(1)}`,
          `${fmt(Math.round(p))}, coming from ${below ? 'below' : 'above'}`,
        );
      } else if (!s.side && Math.abs(q - p) >= levelAway.n) s.side = Math.sign(q - p);
    }
  }
}

let counted = {};
function newOnes(name, list) {
  const c = counted[name];
  if (c?.of !== list) {
    counted[name] = { of: list, n: list.length };
    return [];
  }
  const out = list.slice(c.n);
  c.n = list.length;
  return out;
}

/* Called with everything that just arrived, never with history. */
export function checkAlerts(trades, events) {
  for (const e of events)
    if (e && settings.alerts[e.k] && loudEnough(e)) announce(e.k, `${e.p}/${e.d}/${e.c || ''}`, e.d < 0, ...tell(e));
  if (!trades.length) return;
  if (!playback.now)
    for (const a of [...pricesHere()])
      for (const [, p] of trades) {
        const from = Math.sign(p - a.p);
        if (from && !a.from) {
          a.from = from;
          persist();
        }
        if (!a.from || from === a.from) continue;
        pricesHere().splice(pricesHere().indexOf(a), 1);
        persist();
        redraw();
        heard.delete('price' + a.p);
        announce(
          'price',
          a.p,
          a.from < 0,
          `Price reached ${fmt(a.p)}`,
          a.from < 0 ? 'coming from below' : 'coming from above',
        );
        break;
      }
  if (settings.alerts.level) levelAlerts(trades);
  const c = charts.find(q => q.o.absorb) || active;
  use(c);
  if (settings.alerts.abs)
    for (const e of newOnes('abs', absorbed()))
      announce(
        'abs',
        `${e.p}/${e.side}`,
        e.side > 0,
        `Possible absorption by ${e.side > 0 ? 'buyers' : 'sellers'}`,
        `${e.n} ${e.side > 0 ? 'sold into' : 'bought at'} ${fmt(e.p)}`,
        e.held ? 'the price held' : '',
      );
  use(active);
  if (settings.alerts.big)
    for (const b of newOnes('big', chart.bigs))
      announce(
        'big',
        `${b.p}/${b.side}`,
        b.side > 0,
        `Big trade, ${b.side > 0 ? 'bought' : b.side < 0 ? 'sold' : 'side unknown'}`,
        `${b.size} at ${fmt(b.p)}`,
      );
}

export function addPrice(p) {
  if (!pricesHere().some(a => a.p === p)) pricesHere().push({ p, from: chart.last ? Math.sign(chart.last[1] - p) : 0 });
  settings.alerts.price = true;
  persist();
  redraw();
}

export function drawPrices(g) {
  const v = chart.geo;
  if (playback.now || !options.alertLines) return;
  font(g, 11, 600);
  for (const { p } of pricesHere()) {
    const y = Y0(v.Y(p)),
      s = `Alert ${fmt(p)}`,
      w = g.measureText(s).width + 12;
    if (y < 0 || y > v.ph) continue;
    seg(
      g,
      palette.alert,
      [
        [0, y],
        [v.pw, y],
      ],
      1.2,
      [2, 4],
    );
    rect(g, palette.alert, 1, v.pw - w, y - 8, w, 16);
    text(g, s, v.pw - w + 6, y + 0.5, ink(palette.alert));
  }
}

const Y0 = y => Math.round(y) + 0.5;

export function setCounted(value) {
  return (counted = value);
}
