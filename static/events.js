'use strict';
/* What happened to large waiting orders, and alerts. The events themselves are found by the app (orders.py),
   so every chart, the list and the alerts always agree. Here they are only listed, drawn and announced. */
const KINDS = {add:'Placed', stay:'Still there after 5 min', pull:'Pulled', fill:'Filled', ice:'Possible iceberg'}, SURE = ['', 'low', 'medium', 'high'];
Object.assign(D, {events:[], ices:new Map(), log:[]});   // log: exactly as received, for replay
let ranks = new Map(), eventsDue = true;
/* An event stands out when it is among the 30 largest of its kind in the hour before it. This is decided once, when it
   happens, so a mark never appears or disappears later. Orders pulled far from the price are compared separately. */
function standsOut(e) {
  if (e.k === 'ice') return true; const key = e.k + (e.k === 'pull' && e.b > 20 ? 'far' : ''), n = e.k === 'fill' ? e.f : e.n; let r = ranks.get(key); if (!r) ranks.set(key, r = []);
  let from = 0; while (from < r.length && r[from][0] < e.s - 36e5) from++; if (from) r.splice(0, from);
  let above = 0; for (const [, m] of r) if (m >= n) above++; r.push([e.s, n]); return above < Math.max(6, 30 * Math.min(1, (e.s - r[0][0]) / 36e5));
}
function putEvent(e) {
  if (!KINDS[e.k]) return null; eventsDue = true; e = {...e, loud:standsOut(e)};
  if (e.k === 'ice') { const old = D.ices.get(e.i); if (old) D.events.splice(D.events.lastIndexOf(old), 1); D.ices.set(e.i, e); }   // the same one, now more certain
  D.events.push(e); if (D.events.length > 20000) D.events.splice(0, 2000); return e;
}
function loadEvents(list) { counted = {}; levelSeen.clear(); D.events = []; D.ices = new Map(); ranks = new Map(); eventsDue = true; D.log = [...list]; list.forEach(putEvent); }
const lasted = ms => ms < 9950 ? (ms / 1000).toFixed(1) + ' s' : ms < 6e4 ? Math.round(ms / 1000) + ' s' : `${Math.floor(ms / 6e4)} min ${two(Math.floor(ms / 1000) % 60)} s`;
const sizeOf = e => e.k === 'fill' || e.k === 'ice' ? e.f : e.n;
/* One event in words: [what, how much and where, the details]. */
function tell(e) {
  const who = e.d < 0 ? 'bid' : 'ask', at = fmt(e.p), time = (e.e || e.s) - e.t;
  if (e.k === 'add') return [`Large ${who} placed`, `${e.n} at ${at}`, e.x ? `${e.x} times the orders around it` : ''];
  if (e.k === 'stay') return [`Large ${who} still there`, `${e.n} at ${at}`, `for 5 minutes${e.f ? `, ${e.f} filled so far` : ''}`];
  if (e.k === 'fill') return [`Large ${who} filled`, `${e.f} traded at ${at}`, `after ${lasted(time)}, last showed ${e.n}${e.q < 100 ? `, ${100 - e.q}% pulled` : ''}`];
  if (e.k === 'pull') return [`Large ${who} pulled${time < 5000 ? ' quickly' : ''}`, `${e.n} at ${at}`, `after ${lasted(time)}, ${e.b ? `${e.b} tick${e.b === 1 ? '' : 's'} from` : 'right at'} the price${e.q ? `, ${e.q}% filled` : ''}${e.to ? `. Similar size appeared at ${fmt(e.to)}` : ''}`];
  return [`Possible iceberg, ${e.d < 0 ? 'buying' : 'selling'}`, `${e.f} traded at ${at}, showing ${e.n}`, `refilled ${e.r} times in ${lasted(time)}, ${SURE[e.c]} confidence`];
}

/* ---- marks on the Heatmap view ---- */
const MARK = {add:['markAdd', 'evAdd'], pull:['markPull', 'evPull'], fill:['markFill', 'evFill'], ice:['markIce', 'evIce']};
/* First the places are chosen, then other labels find room around them, then the marks are drawn on top. */
function placeEvents(g, X, Y, t0, t1, pw, ph, taken) {
  const list = [], out = [], s = G.theme.scale * O.markNum / 11, least = leastOf('orders');       // no mark for an order the filter hides
  for (let k = D.events.length - 1; k >= 0 && D.events[k].s > t0 - 36e5; k--) {
    const e = D.events[k], [on, col] = MARK[e.k] || []; if (!on || !O[on] || (O.markSize ? sizeOf(e) < O.markSize : !e.loud) || Math.max(e.n, sizeOf(e)) < least || e.k === 'pull' && O.markNear && e.b > O.markNear) continue;
    const t = e.k === 'add' ? e.t : e.k === 'ice' ? e.s : e.e, x = X(t), y = Y(e.p); if (t < t0 || t > t1 || x < 6 || x > pw || y < 8 || y > ph - 8) continue; list.push({e, x, y, col:C[col]});
  }
  list.sort((a, b) => (b.e.k === 'ice') - (a.e.k === 'ice') || sizeOf(b.e) - sizeOf(a.e) || a.e.i - b.e.i); font(g, O.markNum, 700);
  for (const m of list) {
    m.w = m.e.k === 'ice' ? 22 * s + g.measureText(short(m.e.f)).width : 16 * s; m.h = 16 * s; m.l = Math.min(m.x - 8 * s, pw - m.w - 2); const b = {x:m.l, y:m.y - m.h / 2, w:m.w, h:m.h};
    if (out.length > pw / 24 || covers(taken, b)) continue; taken.push(b); out.push(m);
  }
  return out;
}
function drawEvents(g, out, X) {
  const s = G.theme.scale * O.markNum / 11; font(g, O.markNum, 700);
  for (const {e, x, y, l, w, h, col} of out.reverse()) {
    if (e.k === 'ice') seg(g, col, [[Math.max(0, X(e.t)), y], [x, y]], 2);
    g.fillStyle = C.bg; g.globalAlpha = .88; g.beginPath(); g.roundRect(l, y - h / 2, w, h, 3 * s); g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1.2; g.stroke();
    const cx = l + 8 * s, a = 3.4 * s; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath();
    if (e.k === 'pull') { g.moveTo(cx - a, y - a); g.lineTo(cx + a, y + a); g.moveTo(cx + a, y - a); g.lineTo(cx - a, y + a); }
    else if (e.k === 'add') { g.moveTo(cx - a, y); g.lineTo(cx + a, y); g.moveTo(cx, y - a); g.lineTo(cx, y + a); }
    else if (e.k === 'fill') { g.moveTo(cx - a, y); g.lineTo(cx - a * .2, y + a * .85); g.lineTo(cx + a * 1.1, y - a * .9); }
    else { g.moveTo(cx - a, y - a * .1); g.lineTo(cx, y - a * 1.25); g.lineTo(cx + a, y - a * .1); g.moveTo(cx - a * 1.3, y + a * .9); g.lineTo(cx + a * 1.3, y + a * .9); }   // a tip above a water line
    g.stroke(); g.lineCap = 'butt'; g.lineWidth = 1; if (e.k === 'ice') text(g, short(e.f), l + 17 * s, y + .5, col);
  }
  const m = S.mouse, on = m && [...out].reverse().find(q => m.x >= q.l - 2 && m.x <= q.l + q.w + 2 && Math.abs(m.y - q.y) < q.h / 2 + 2); return on ? tell(on.e) : null;
}

/* ---- the list ---- */
function renderEvents() {
  eventsDue = false; const box = $('eventsList'); if (!box.clientHeight) return; const {kind, least} = G.events, rows = [];
  for (let k = D.events.length - 1; k >= 0 && rows.length < 200; k--) {
    const e = D.events[k]; if (kind !== 'all' && kind !== 'main' && e.k !== kind || kind === 'main' && !(e.loud && (e.k === 'fill' || e.k === 'ice' || e.k === 'pull' && e.b <= 20)) || sizeOf(e) < least) continue; const [what, where, more] = tell(e);
    rows.push(make('li', {className:e.d < 0 ? 'bid' : 'ask', title:`${what}, ${where}`}, make('time', {textContent:clock(e.s, true)}), make('b', {textContent:what.replace(/^Large (.)/, (_, c) => c.toUpperCase()).replace(/,.*/, '')}), make('data', {textContent:short(sizeOf(e))}), make('span', {textContent:fmt(e.p)}), make('small', {textContent:more})));
  }
  if (!rows.length) rows.push(make('li', {className:'day', textContent:D.events.length ? 'Nothing of this kind yet. Try All events or a smaller size.' : 'Nothing yet. Large orders are listed here when they are pulled, filled or refilled.'}));
  const y = box.scrollTop, h = box.scrollHeight; box.replaceChildren(...rows); if (y > 10) box.scrollTop = y + box.scrollHeight - h;   // keep reading where you were
}

/* ---- alerts ---- */
const ALERTS = {price:'Price reaches a level I set', level:'Price reaches a key level', ice:'Possible iceberg', pull:'Large order pulled', fill:'Large order filled', add:'Large order placed', abs:'Absorption', big:'Big trade', lost:'Data stops or is old'};
const ALERT_START = {price:true, level:true, ice:true, pull:true, fill:false, add:false, abs:false, big:false, lost:true, size:0, near:20, wait:30, sound:'price', volume:.5, desktop:false, mute:false, show:true};
const cleanAlerts = a => Object.fromEntries(Object.entries(ALERT_START).map(([k, v]) => [k, typeof a?.[k] === typeof v && (typeof v !== 'number' || Number.isFinite(a[k]) && a[k] >= 0) && (k !== 'sound' || ['none', 'price', 'all'].includes(a[k])) ? a[k] : v]));
const cleanPrices = a => Object.fromEntries(Object.entries(a || {}).filter(([, l]) => Array.isArray(l)).map(([k, l]) => [k, l.filter(q => Number.isInteger(q?.p)).slice(0, 50).map(q => ({p:q.p, from:Math.sign(q.from) || 0}))]));
const pricesHere = () => G.prices[D.root] ||= [], heard = new Map(), recent = []; let audio = null;
function beep(up) {
  if (G.alerts.mute) return;
  try {
    audio ||= new AudioContext(); audio.resume(); const t = audio.currentTime + .02, vol = audio.createGain(); vol.connect(audio.destination); vol.gain.setValueAtTime(0, t);
    [[0, up ? 660 : 880], [.13, up ? 880 : 587]].forEach(([at, hz]) => { const o = audio.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.connect(vol); vol.gain.linearRampToValueAtTime(G.alerts.volume * .5, t + at + .01); vol.gain.exponentialRampToValueAtTime(.001, t + at + .12); o.start(t + at); o.stop(t + at + .13); });
  } catch { /* no sound device */ }
}
/* The last one is how long it stays, in milliseconds. */
function toast(up, head, ...lines) {
  const stay = typeof lines[lines.length - 1] === 'number' ? lines.pop() : 9000, box = $('toasts'), close = () => { clearTimeout(timer); t.remove(); }, t = make('div', {className:'toast ' + (up ? 'up' : 'down')}, make('b', {textContent:head}), ...lines.map(l => make('span', {textContent:l})), button('Close', () => close())), timer = setTimeout(close, stay);
  box.prepend(t); while (box.children.length > 4) box.lastChild.remove();
}
/* The same thing at the same price is announced once, then not again for the chosen time. */
function announce(kind, id, up, head, ...lines) {
  const A = G.alerts, now = performance.now(), key = kind + id; if (!A[kind] || now - (heard.get(key) ?? -1e9) < A.wait * 1000) return false;
  heard.set(key, now); if (heard.size > 500) heard.delete(heard.keys().next().value); lines = lines.filter(Boolean); if (replay) head = 'Replay: ' + head;
  recent.unshift({t:nowMs(), head, line:lines[0] || ''}); recent.length = Math.min(recent.length, 15);
  if (A.show || kind === 'lost') toast(up, head, ...lines, kind === 'price' || kind === 'level' || kind === 'lost' ? 30000 : 9000);
  if (!A.mute && A.sound !== 'none') if (A.sound === 'all' || A.sound === 'price' && (kind === 'price' || kind === 'level' || kind === 'lost')) beep(up);
  if (A.desktop && !replay && DESK) askDesk('notify', JSON.stringify({title:`${D.root}: ${head}`, text:lines.join('\n') || ' '})).catch(() => {});
  else if (A.desktop && !replay && window.Notification?.permission === 'granted') new Notification(`${D.root}: ${head}`, {body:lines.join('\n'), tag:key});
  return true;
}
const loudEnough = e => (G.alerts.size ? sizeOf(e) >= G.alerts.size : e.loud) && (e.k !== 'pull' || !G.alerts.near || e.b <= G.alerts.near);
/* A key level is announced when price reaches it from a distance, then not again until price has been well away from it:
   twice the usual range of a minute. Otherwise a price hovering around VWAP would ring all day. */
const levelSeen = new Map(); let levelAway = {at:0, n:8};
function levelAlerts(trades) {
  const c = charts.find(q => q.o.view === 'flow' && q.o.flowLevels) || charts.find(q => q.o.levels) || active; use(c); const now = trades[trades.length - 1][0], list = keyLevels(true);
  if (now - levelAway.at > 6e4 || now < levelAway.at) { const by = new Map(); for (let k = seek(D.trades, now - 36e5); k < D.trades.length; k++) { const [t, p] = D.trades[k], m = Math.floor(t / 6e4), r = by.get(m); if (!r) by.set(m, [p, p]); else { if (p < r[0]) r[0] = p; if (p > r[1]) r[1] = p; } } levelAway = {at:now, n:Math.max(8, 2 * median([...by.values()].map(r => r[1] - r[0])))}; }
  for (const [group, name, p, done] of list) {
    if (!done) { levelSeen.delete(name); continue; } let s = levelSeen.get(name); if (!s || group !== 'lvVwap' && s.p !== p) levelSeen.set(name, s = {side:0}); s.p = p;
    for (const [, q] of trades) {
      if (s.side && (q - p) * s.side <= 0) { const below = s.side < 0; s.side = 0; announce('level', name, below, `Price reached ${name === 'VWAP' ? name : name[0].toLowerCase() + name.slice(1)}`, `${fmt(Math.round(p))}, coming from ${below ? 'below' : 'above'}`); }
      else if (!s.side && Math.abs(q - p) >= levelAway.n) s.side = Math.sign(q - p);
    }
  }
}
let counted = {};
function newOnes(name, list) { const c = counted[name]; if (c?.of !== list) { counted[name] = {of:list, n:list.length}; return []; } const out = list.slice(c.n); c.n = list.length; return out; }
/* Called with everything that just arrived, never with history. */
function checkAlerts(trades, events) {
  for (const e of events) if (e && G.alerts[e.k] && loudEnough(e)) announce(e.k, `${e.p}/${e.d}/${e.c || ''}`, e.d < 0, ...tell(e));
  if (!trades.length) return;
  if (!replay) for (const a of [...pricesHere()]) for (const [, p] of trades) {
    const from = Math.sign(p - a.p); if (from && !a.from) { a.from = from; persist(); } if (!a.from || from === a.from) continue;
    pricesHere().splice(pricesHere().indexOf(a), 1); persist(); redraw(); heard.delete('price' + a.p); announce('price', a.p, a.from < 0, `Price reached ${fmt(a.p)}`, a.from < 0 ? 'coming from below' : 'coming from above'); break;
  }
  if (G.alerts.level) levelAlerts(trades);
  const c = charts.find(q => q.o.absorb) || active; use(c);
  if (G.alerts.abs) for (const e of newOnes('abs', absorbed())) announce('abs', `${e.p}/${e.side}`, e.side > 0, `Possible absorption by ${e.side > 0 ? 'buyers' : 'sellers'}`, `${e.n} ${e.side > 0 ? 'sold into' : 'bought at'} ${fmt(e.p)}`, e.held ? 'the price held' : '');
  use(active); if (G.alerts.big) for (const b of newOnes('big', S.bigs)) announce('big', `${b.p}/${b.side}`, b.side > 0, `Big trade, ${b.side > 0 ? 'bought' : b.side < 0 ? 'sold' : 'side unknown'}`, `${b.size} at ${fmt(b.p)}`);
}
function addPrice(p) { if (!pricesHere().some(a => a.p === p)) pricesHere().push({p, from:S.last ? Math.sign(S.last[1] - p) : 0}); G.alerts.price = true; persist(); redraw(); }
function drawPrices(g) {
  const v = S.geo; if (replay || !O.alertLines) return; font(g, 11, 600);
  for (const {p} of pricesHere()) { const y = Y0(v.Y(p)), s = `Alert ${fmt(p)}`, w = g.measureText(s).width + 12; if (y < 0 || y > v.ph) continue; seg(g, C.alert, [[0, y], [v.pw, y]], 1.2, [2, 4]); rect(g, C.alert, 1, v.pw - w, y - 8, w, 16); text(g, s, v.pw - w + 6, y + .5, ink(C.alert)); }
}
const Y0 = y => Math.round(y) + .5;
function alertMenu() {
  const A = G.alerts, on = (k, label) => { const b = make('input', {type:'checkbox', checked:A[k], onchange() { A[k] = b.checked; persist(); }}); return make('label', {className:'row'}, b, label); };
  const num = (label, k, max) => { const b = make('input', {type:'number', min:0, max, value:A[k], onchange() { const v = +b.value; if (b.value !== '' && v >= 0 && v <= max) { A[k] = Math.round(v); persist(); } b.value = A[k]; }}); return make('label', {className:'row field'}, label, b); };
  const price = make('input', {type:'number', step:D.tick, ariaLabel:'Price', placeholder:S.last ? fmt(S.last[1]) : 'Price'}), vol = make('input', {type:'range', min:.05, max:1, step:.05, value:A.volume, oninput() { A.volume = +vol.value; persist(); }, onchange() { beep(true); }});
  const again = () => { const from = popFrom; closePop(); openPop(from, alertMenu(), 'sheet half'); }, say = make('small', {role:'status'});
  const desk = on('desktop', 'Desktop notifications'), tick = desk.firstChild; tick.onchange = async () => { const ok = !tick.checked || DESK || await window.Notification?.requestPermission() === 'granted'; A.desktop = tick.checked && ok; tick.checked = A.desktop; say.textContent = ok ? '' : 'Your browser blocks notifications for this page. Allow them in the address bar.'; persist(); };
  return [make('fieldset', {}, make('legend', {textContent:'Tell me when'}), ...Object.entries(ALERTS).map(([k, l]) => on(k, l))),
    make('fieldset', {}, make('legend', {textContent:'How'}), pick('Sound', () => A.mute ? 'none' : A.sound, v => { if (v === 'none') setMute(true); else { A.sound = v; setMute(false); } renderSettings(); }, [['none', 'Off'], ['price', 'Price and data only'], ['all', 'Every alert']]), on('show', 'Messages on the screen'), make('label', {className:'row field'}, 'Volume', vol), desk, say, num('At least (contracts, 0 = auto)', 'size', 1e6), num('Pulled within (ticks of price)', 'near', 1e4), num('Same alert again after (s)', 'wait', 3600)),
    make('fieldset', {}, make('legend', {textContent:`Prices, ${D.root}`}), make('form', {className:'name', onsubmit(e) { e.preventDefault(); const p = Math.round(price.value / D.tick); if (price.value && p > 0) { addPrice(p); again(); } }}, price, make('button', {textContent:'Add'})), ...pricesHere().map(a => make('div', {className:'row field'}, fmt(a.p), button('Remove', () => { pricesHere().splice(pricesHere().indexOf(a), 1); persist(); redraw(); again(); }))), make('small', {textContent:'Or right-click a chart. Works for the market that is open, once per level.'})),
    make('fieldset', {}, make('legend', {textContent:'Last alerts'}), ...(recent.length ? recent.slice(0, 6).map(r => make('p', {className:'was', textContent:`${clock(r.t, true)}  ${r.head}. ${r.line}`})) : [make('small', {textContent:'None yet.'})]))];
}
