'use strict';
/* Trades you write down yourself, and how many contracts fit your limits. Tidemark cannot see your account and cannot
   place orders, so everything here is what you typed or marked. The trades are saved in recordings/journal.json. */
const TICK_VALUE = {NQ:5, MNQ:.5, ES:12.5, MES:1.25, CL:10, GC:10}, MICRO = {NQ:'MNQ', ES:'MES', CL:'MCL', GC:'MGC'};       // dollars per tick and contract
const LIMIT_START = {dayLoss:0, room:0, per:0, most:0, fees:0, stop:40, at:0, roomAt:0}, cleanLimits = r => Object.fromEntries(Object.entries(LIMIT_START).map(([k, v]) => [k, Number.isFinite(r?.[k]) && r[k] >= 0 && r[k] < 1e14 ? r[k] : v]));
const cleanBook = b => ({show:b?.show !== false, kind:['practice', 'sim'].includes(b?.kind) ? b.kind : 'live', n:Number.isInteger(b?.n) && b.n > 0 && b.n < 1e4 ? b.n : 1, open:b?.open !== false});
let trades = [], bookSay = '', bookPick = null, bookOpen = '';        // bookOpen: the open trade the panel shows
const groupOf = t => t.kind === 'live' ? 'live' : t.sim ? 'sim' : 'practice';        // each has its own list and total
const practising = () => !!replay || D.status === 'demo', kindNow = () => practising() ? 'practice' : 'live';
const inTicks = n => `${n > 0 ? '+' : ''}${n} tick${Math.abs(n) === 1 ? '' : 's'}`;
const dollars = v => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', {maximumFractionDigits:Math.abs(v) < 1000 && v % 1 ? 2 : 0})}`, gain = v => (v > 0 ? '+' : '') + dollars(v);
const at = (t, p) => (p * t.tick).toFixed(t.tick === .1 ? 1 : 2), ticksOf = t => t.t2 ? (t.p2 - t.p1) * t.side : null, money = t => t.t2 ? ticksOf(t) * (TICK_VALUE[t.root] || 0) * t.n - G.limits.fees * t.n : 0;
const openTrade = () => trades.find(t => !t.t2 && t.t1 <= nowMs() + 1 && t.contract === D.contract && t.kind === kindNow() && t.of === (replay?.of || ''));
function goodTrade(t) {
  const num = (v, d = null) => Number.isFinite(v) ? v : d; if (typeof t?.id !== 'string' || !Number.isFinite(t.t1) || !Number.isFinite(t.p1)) return null;
  return {id:t.id, root:String(t.root || ''), contract:String(t.contract || ''), tick:num(t.tick, .25), kind:t.kind === 'live' ? 'live' : 'practice', sim:!!t.sim, of:String(t.of || ''), side:t.side < 0 ? -1 : 1, n:Math.max(1, Math.round(num(t.n, 1))), stop:num(t.stop, 0), t1:t.t1, p1:Math.round(t.p1), t2:num(t.t2, 0), p2:Math.round(num(t.p2, 0)), best:num(t.best), worst:num(t.worst), note:String(t.note || '').slice(0, 4000)};
}
async function bookSend(change) {
  try {
    const r = await fetch('/journal', change ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(change)} : {}), a = await r.json(); if (!r.ok) throw Error(a.error);
    trades = a.map(goodTrade).filter(Boolean).sort((x, y) => x.t1 - y.t1); if (change) bookSay = '';
  } catch (e) { bookSay = e.message?.startsWith('Failed') || !e.message ? 'Not saved: the app is not running.' : e.message; }
  redraw(); renderJournal();
}
/* side: 1 bought, -1 sold. Without a moment and price it is now, at the last price. */
function gotIn(side, when = nowMs(), p = S.last?.[1]) {
  if (p === undefined || !G) return; if (!replay && !['live', 'demo'].includes(D.status) && arguments.length < 2) { bookSay = 'There is no current price now. Right-click the chart where you got in.'; return renderJournal(); }
  when = Math.min(when, nowMs()); const L = G.limits, t = {id:`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, root:D.root, contract:D.contract, tick:D.tick, kind:kindNow(), sim:replay ? !!replay.src.simulated : D.status === 'demo', of:replay?.of || '', side, n:G.book.n, stop:L.stop, t1:Math.round(when), p1:p, t2:0, p2:0, best:null, worst:null, note:''};
  const fit = t.kind === 'live' && fits(t.root, t.stop); G.book.kind = groupOf(t); bookPick = t.id; persist(); bookSend({put:t}).then(() => { if (fit && fit.n < t.n && !bookSay) { bookSay = `That is more than your limits fit: ${fit.n} ${t.root} with this stop.`; renderJournal(); } });
}
function gotOut(when = nowMs(), p = S.last?.[1]) {
  const t = openTrade(); if (!t || p === undefined) return; when = Math.min(Math.round(when), nowMs()); if (when < t.t1) { bookSay = 'The exit has to be after the entry.'; return renderJournal(); }
  bookSend({put:{...t, t2:when, p2:p, ...travel(t, when, p)}});
}
/* How far price went for you and against you while the trade was open, in ticks. */
function travel(t, t2, p2) {
  const d = D.trades; if (!d.length || d[0][0] > t.t1 || t.contract !== D.contract) return {best:null, worst:null}; let best = Math.max(0, (p2 - t.p1) * t.side), worst = Math.min(0, (p2 - t.p1) * t.side);
  for (let k = seek(d, t.t1); k < d.length && d[k][0] <= t2; k++) { const m = (d[k][1] - t.p1) * t.side; if (m > best) best = m; if (m < worst) worst = m; } return {best, worst:-worst};
}

/* ---- on the charts ---- */
/* What a trade made: in ticks, points or money. Fees are only taken off once a trade is closed. */
const result = (t, n, as, closed) => as === 'none' ? '' : as === 'ticks' ? inTicks(n) : as === 'points' ? `${n > 0 ? '+' : ''}${(n * t.tick).toFixed(2)} points` : gain(closed ? money(t) : n * (TICK_VALUE[t.root] || 0) * t.n);
function drawTrades(g) {
  const v = S.geo, now = nowMs(), start = t => O.exWide || !v.X ? 0 : Math.max(0, v.X(t.t1)); if (!G.book.show || !O.exMarks || !trades.length) return;
  for (const t of trades) {
    if (t.contract !== D.contract || t.kind !== kindNow() || t.t1 > now || t.of && replay && t.of !== replay.of) continue;      // in replay nothing shows before its time
    const done = t.t2 && t.t2 <= now, y1 = v.Y(t.p1), col = t.side > 0 ? C.tagUp : C.tagDown;
    if (!done && t.id === openTrade()?.id) {
      seg(g, C.text, [[start(t), y1], [v.pw, y1]], 1, [2, 3]); font(g, 11, 600); const say = (s, y, c) => { if (!O.exLabels) return; const w = g.measureText(s).width + 10, x = O.exSide === 'left' ? 4 : v.pw - w - 4; rect(g, c, 1, x, y - 8, w, 16); text(g, s, x + 5, y + .5, ink(c)); };
      if (t.stop) { const ys = v.Y(t.p1 - t.stop * t.side); seg(g, C.tagDown, [[start(t), ys], [v.pw, ys]], 1.2, [6, 4]); if (ys > 8 && ys < v.ph - 8) say('Your stop', ys, C.tagDown); } if (y1 > 8 && y1 < v.ph - 8) { const won = result(t, (S.last[1] - t.p1) * t.side, O.openPl); say(`${t.side > 0 ? 'Long' : 'Short'} ${t.n}${won ? '  ' + won : ''}`, y1, col); }
    }
    if (!v.X) continue; const x1 = v.X(t.t1), x2 = done ? v.X(t.t2) : 0, y2 = done ? v.Y(t.p2) : 0; if ((done ? Math.max(x1, x2) : x1) < -20 || x1 > v.pw + 20) continue;
    const shape = (x, y, c, path) => { g.beginPath(); path(x, y); g.closePath(); g.fillStyle = c; g.strokeStyle = C.bg; g.lineWidth = 4; g.stroke(); g.strokeStyle = C.text; g.lineWidth = 1.6; g.fill(); g.stroke(); g.lineWidth = 1; };
    if (done) { seg(g, C.bg, [[x1, y1], [x2, y2]], 4); seg(g, C.text, [[x1, y1], [x2, y2]], 1.6, [5, 3]); }
    shape(x1, y1, col, (x, y) => { const d = t.side; g.moveTo(x, y); g.lineTo(x - 7, y + 12 * d); g.lineTo(x + 7, y + 12 * d); });        // the tip is at your price
    if (done) { shape(x2, y2, C.bg, (x, y) => g.rect(x - 4.5, y - 4.5, 9, 9)); if (!O.exLabels || O.donePl === 'none') continue; font(g, 12, 700); const n = ticksOf(t), s = result(t, n, O.donePl, true), w = g.measureText(s).width + 8, x = clamp(x2 + 9, 2, v.pw - w - 2); rect(g, C.bg, .85, x, y2 - 9, w, 18); text(g, s, x + 4, y2 + .5, n < 0 ? C.tagDown : C.tagUp); }
  }
}

/* ---- limits ---- */
/* How many contracts fit a stop. Losses written down since then are taken off; wins never add room. */
const lost = f => Math.min(0, trades.filter(t => t.kind === 'live' && t.t2 && f(t)).reduce((a, t) => a + money(t), 0)), lostToday = () => { const d = fullDay(Date.now()); return lost(t => fullDay(t.t2) === d); };
function fits(root, stop) {
  const L = G.limits, tick = TICK_VALUE[root]; if (!tick || !stop || !(L.dayLoss || L.room || L.per)) return null; const each = stop * tick + L.fees;
  const left = [L.per && ['your risk per trade', L.per], L.dayLoss && ['what is left of your daily loss limit', Math.max(0, L.dayLoss + lostToday())], L.room && ['the room to your max loss', Math.max(0, L.room + lost(t => t.t2 > L.roomAt))]].filter(Boolean).sort((a, b) => a[1] - b[1]);
  const [why, room] = left[0], raw = Math.floor(room / each + 1e-9), n = L.most ? Math.min(raw, L.most) : raw; return {n, each, room, why:n < raw ? 'the most contracts you may hold' : why, left, micro:MICRO[root] ? Math.floor(room / (stop * tick / 10 + L.fees) + 1e-9) : 0};
}
function limitWords() {
  const L = G.limits, f = fits(D.root, L.stop); if (!TICK_VALUE[D.root]) return ['', 'The value of a tick in this market is not known here.'];
  if (!f) return ['Your limits', 'Type the numbers from your Lucid dashboard and see how many contracts fit your stop. Tidemark cannot see your account.'];
  return [f.n ? `${f.n} ${D.root} fit${f.n === 1 ? 's' : ''} a ${L.stop} tick stop` : `No ${D.root} fits a ${L.stop} tick stop`, f.n ? `Loses ${dollars(f.each * f.n)} if it is hit, ${dollars(f.each)} each. Set by ${f.why}.` : `One loses ${dollars(f.each)}, and ${f.why} is ${dollars(f.room)}.${f.micro ? ` ${f.micro} ${MICRO[D.root]} would fit.` : ''}`];
}
function renderLimits() {
  const L = G.limits, [head, more] = limitWords(), old = L.at && fullDay(L.at) !== fullDay(Date.now()), field = (label, k, hint, whole) => { const b = make('input', {type:'number', min:0, step:whole ? 1 : 'any', value:L[k] || '', placeholder:'–', onchange() { const v = +b.value; if (v >= 0 && v < 1e9) { L[k] = whole ? Math.round(v) : v; if (k !== 'stop') L.at = Date.now(); if (k === 'room') L.roomAt = Date.now(); persist(); } renderLimits(); }}); return make('label', {className:'row field', title:hint}, label, b); };
  const d = make('details', {open:G.book.open}, make('summary', {}, make('b', {textContent:head}))); d.ontoggle = () => { if (G.book.open !== d.open) { G.book.open = d.open; persist(); } };
  d.append(make('p', {textContent:more}), field(`Stop, ticks (${dollars(TICK_VALUE[D.root] || 0)} each)`, 'stop', 'Also used for trades you write down', true), field('Daily loss limit, $', 'dayLoss', 'What you may lose in one day. Only losses you write down here as live trades are taken off.'), field('Room to max loss now, $', 'room', 'Your balance minus the balance at which the account is closed. It can move, so type it again each day.'), field('Risk per trade, $', 'per', 'What you want to lose at most on one trade'), field('Most contracts allowed', 'most', 'What your account may hold in this market', true), field('Fees per contract, $', 'fees', 'For buying and selling together'),
    ...(old ? [make('p', {className:'warn', textContent:`Typed in on ${dateText(L.at, {weekday:'long', day:'numeric', month:'short'})}. Check them, above all the room to max loss.`})] : []));
  const off = lostToday(); if (L.dayLoss && off < 0) d.append(make('p', {textContent:`${dollars(-off)} lost in live trades written down today is taken off the daily limit.`}));
  const focus = document.activeElement?.closest?.('#limits') && [...$('limits').querySelectorAll('input')].indexOf(document.activeElement); $('limits').replaceChildren(d); if (focus >= 0 && focus !== false) $('limits').querySelectorAll('input')[focus]?.focus();
}

/* ---- the panel ---- */
function renderJournal() {
  if (!$('journalList')) return; renderLimits(); const B = G.book, t = openTrade(); bookOpen = t?.id || '';
  const n = make('input', {type:'number', min:1, max:9999, value:B.n, ariaLabel:'Contracts', title:'Contracts', onchange() { const v = Math.round(+n.value); if (v > 0 && v < 1e4) { B.n = v; persist(); } n.value = B.n; }});
  $('journalNow').replaceChildren(...(t ? [make('p', {id:'journalOpen'}), button('I closed it', () => gotOut(), {className:'wide'})] : [n, button('I bought', () => gotIn(1), {title:'Writes it down at the last price'}), button('I sold', () => gotIn(-1), {title:'Writes it down at the last price'})]), make('small', {textContent:bookSay || (t ? 'Or right-click the chart where you got out.' : 'Only a note to yourself. No order is sent. Or right-click the chart where you got in.'), className:bookSay ? 'warn' : ''}));
  const list = trades.filter(q => groupOf(q) === B.kind), done = list.filter(q => q.t2), won = done.filter(q => money(q) > 0), sum = done.reduce((a, q) => a + money(q), 0), avg = l => l.length ? l.reduce((a, q) => a + money(q), 0) / l.length : 0, lost = done.filter(q => money(q) < 0);
  $('journalSum').replaceChildren(...(done.length ? [make('b', {textContent:gain(sum), className:sum < 0 ? 'down' : 'up'}), ` in ${done.length} trade${done.length === 1 ? '' : 's'}, ${Math.round(won.length / done.length * 100)}% won. `, won.length && lost.length ? `Average win ${dollars(avg(won))}, loss ${dollars(-avg(lost))}.` : '', G.limits.fees ? '' : ' Before fees.'] : ['']));
  const rows = []; let day = '';
  for (const q of [...list].reverse().slice(0, 300)) {
    const d = dateText(q.t1, {weekday:'long', day:'numeric', month:'short'}); if (d !== day) rows.push(make('li', {className:'day', textContent:day = d})); const m = money(q), open = bookPick === q.id;
    const li = make('li', {className:q.side > 0 ? 'long' : 'short'}, button('', () => { bookPick = open ? null : q.id; renderJournal(); }, {ariaExpanded:open, className:'line'})), b = li.firstChild;
    b.append(make('time', {textContent:clock(q.t1)}), make('b', {textContent:`${q.side > 0 ? 'Long' : 'Short'} ${q.n} ${q.root}`}), make('data', {textContent:q.t2 ? gain(m) : 'open', className:!q.t2 ? '' : m < 0 ? 'down' : m > 0 ? 'up' : ''}), make('span', {textContent:q.t2 ? `${at(q, q.p1)} to ${at(q, q.p2)}` : `at ${at(q, q.p1)}`}), q.note && !open ? make('small', {textContent:q.note.split('\n')[0]}) : '');
    if (open) li.append(tradeForm(q)); rows.push(li);
  }
  if (!rows.length) rows.push(make('li', {className:'day', textContent:{live:'No live trades yet.', practice:'No practice trades yet. Replay a recorded day and write down what you would do.', sim:'No trades on simulated prices yet.'}[B.kind]}));
  if (!$('journalList').contains(document.activeElement) || !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) $('journalList').replaceChildren(...rows); $('journalKind').value = B.kind; tickJournal();
}
function tradeForm(q) {
  const save = more => bookSend({put:{...q, ...more}}), num = (label, value, step, set) => { const b = make('input', {type:'number', step, value, onchange() { const v = +b.value; b.blur(); if (b.value !== '' && Number.isFinite(v)) save(set(v)); }}); return make('label', {}, label, b); };
  const note = make('textarea', {value:q.note, placeholder:'Why did you take it? What did you see?', ariaLabel:'Note', onchange() { save({note:note.value}); }}); let sure = false; const go = button('Go to this moment', () => goTo(q));
  const gone = button('Remove', () => { if (!sure) { sure = true; gone.textContent = 'Really remove?'; return; } bookPick = null; bookSend({remove:q.id}); });
  return make('div', {className:'trade'}, ...(q.t2 ? [make('p', {textContent:`${inTicks(ticksOf(q))} after ${lasted(q.t2 - q.t1)}.${q.best !== null ? ` It went ${q.best} tick${q.best === 1 ? '' : 's'} for you and ${q.worst} against you.` : ''}${q.sim ? ' Simulated prices.' : ''}`})] : []),
    make('div', {className:'nums'}, num('Contracts', q.n, 1, v => ({n:Math.max(1, Math.round(v))})), num('In at', at(q, q.p1), q.tick, v => { const p1 = Math.round(v / q.tick); return {p1, ...(q.t2 ? travel({...q, p1}, q.t2, q.p2) : {})}; }), ...(q.t2 ? [num('Out at', at(q, q.p2), q.tick, v => { const p2 = Math.round(v / q.tick); return {p2, ...travel(q, q.t2, p2)}; })] : [])), note, make('div', {className:'group'}, go, gone));
}
function tickJournal() { const t = openTrade(), e = $('journalOpen'); if ((t?.id || '') !== bookOpen) return renderJournal(); if (!t || !e || !S.last) return; const n = (S.last[1] - t.p1) * t.side, m = n * (TICK_VALUE[t.root] || 0) * t.n; e.replaceChildren(make('b', {textContent:`${t.side > 0 ? 'Long' : 'Short'} ${t.n} at ${at(t, t.p1)}`}), `, now ${inTicks(n)}, ${gain(m)}`); }

/* ---- back to the moment ---- */
async function goTo(q) {
  const t = q.t1 - 3e4, say = s => { bookSay = s; renderJournal(); }, show = () => { for (const c of charts) { use(c); resetView(); } use(active); say(''); };
  if (replay && replay.src.contract === q.contract && !!replay.src.simulated === q.sim && (replay.of || '') === q.of && t >= replay.from && t <= replay.to) { replay.play = false; jump(t); return show(); }
  const list = await fetch('/recordings').then(r => r.json()).catch(() => []), h = Math.floor(q.t1 / 36e5), r = list.find(r => r.contract === q.contract && (q.of ? r.id === q.of : !!r.simulated === q.sim) && r.hours.includes(h));
  if (r) {
    say('Loading…'); const early = Math.floor((q.t1 - 9e5) / 36e5), from = r.hours.includes(early) ? early : h; try { const a = await fetch(`/recording?of=${encodeURIComponent(r.id)}&hour=${from}&count=4`); if (!a.ok) throw 0; const src = await a.json(); if (replay) stopReplay(); if (startReplay(src, `${r.contract}${r.simulated ? ', simulated' : ''}`, r.id) && t <= replay.to) { jump(t); return show(); } } catch { /* said below */ }
  } else if (!replay && !q.of && D.contract === q.contract && q.sim === (D.status === 'demo') && D.book.length && D.book[0].t <= t && t <= D.ms) { replayLoaded(); jump(t); return show(); }
  say(q.of || q.kind === 'live' ? 'This moment is not in your recordings.' : 'This moment is gone. Practice on simulated prices is only kept while the app is open.');
}
function journalFile() {
  const cell = v => `"${String(v).replace(/^([=+@]|-(?![\d.]))/, "'$1").replace(/"/g, '""')}"`, day = ms => { const d = inZone(ms); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${clock(ms, true)}`; };
  const rows = trades.map(t => [t.kind === 'live' ? 'live' : t.sim ? 'practice, simulated' : 'practice, replay', t.contract, t.side > 0 ? 'long' : 'short', t.n, day(t.t1), at(t, t.p1), t.t2 ? day(t.t2) : '', t.t2 ? at(t, t.p2) : '', t.t2 ? ticksOf(t) : '', t.t2 ? money(t).toFixed(2) : '', t.best ?? '', t.worst ?? '', t.note]);
  download('tidemark-journal.csv', new Blob(['\ufeff' + [['kind', 'contract', 'side', 'contracts', 'in', 'price in', 'out', 'price out', 'ticks', 'dollars', 'best ticks', 'worst ticks', 'note'], ...rows].map(r => r.map(cell).join(',')).join('\r\n')], {type:'text/csv'}));
}
