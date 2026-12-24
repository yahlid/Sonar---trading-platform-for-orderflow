'use strict';
/* Plays back recorded data through the same path as live data, so everything on screen behaves exactly as it did.
   The order book is rebuilt from the recorded order changes, never guessed from trades. */
let replay = null;
const SPEEDS = [.25, .5, 1, 2, 5, 10], lateBy = (list, ms, at) => { let a = 0, b = list.length; while (a < b) { const m = a + b >> 1; at(list[m]) <= ms ? a = m + 1 : b = m; } return a; };
function startReplay(src, name, of = '') {
  src.book = src.book.filter(b => b[2].length); const rows = src.book.flatMap(b => b[2]), T = src.trades; if (!rows.length) return false;
  const from = rows[0][0], to = Math.max(rows[rows.length - 1][0], T.length ? T[T.length - 1][0] : 0);
  replay = {src, rows, name, of, from, to, t:from, r:0, k:0, v:0, play:false, speed:1, at:0, thin:new Map()};
  D.contract = ''; document.body.classList.add('replaying'); $('replayBar').hidden = false; $('symbol').disabled = true; $('toasts').replaceChildren();
  Object.assign($('replayAt'), {min:from, max:to, step:100}); jump(from + Math.min(3e5, (to - from) / 4)); arrange(); return true;
}
function stopReplay() {
  if (!replay) return; replay = null; document.body.classList.remove('replaying'); $('replayBar').hidden = true; $('symbol').disabled = false; $('toasts').replaceChildren();
  D.contract = ''; D.bids = []; D.asks = []; setStatus('connecting'); setTimeout(renderJournal); ws.onclose = null; ws.close(); connect(); arrange();
}
function jump(t) {                                 // rebuild everything as it was known at that moment, nothing from later
  $('toasts').replaceChildren();
  const R = replay, s = R.src; R.t = t = clamp(Math.round(t), R.from, R.to); R.r = lateBy(R.rows, t, r => r[0]); R.k = lateBy(s.trades, t, x => x[0]); R.v = lateBy(s.events, t, e => e.s);
  const n = lateBy(s.book, t, b => b[2][0][0]), book = s.book.slice(0, n).map((b, i) => {
    if (i === n - 1) return [b[0], b[1], b[2].slice(0, lateBy(b[2], t, r => r[0]))]; if (i >= n - FINE) return [b[0], b[1], [...b[2]]];
    if (!R.thin.has(i)) R.thin.set(i, thin(b[2])); return [b[0], b[1], R.thin.get(i)];
  });
  receive({type:'init', root:s.root, contract:s.contract, tick:s.tick, day:s.day, big:s.big, minutes:s.minutes.filter(r => r[0] + 6e4 <= t), trades:s.trades.slice(0, R.k), book, events:s.events.slice(0, R.v), ...stamp(t)}); syncReplay();
}
const stamp = ms => ({ms, status:'replay', note:replay.name, bids:null, asks:null});
function advance(t) {
  const R = replay, s = R.src, m = {type:'update', trades:[], events:[], rows:[]}; R.t = t = Math.min(t, R.to);
  while (R.r < R.rows.length && R.rows[R.r][0] <= t) m.rows.push(R.rows[R.r++]);
  while (R.k < s.trades.length && s.trades[R.k][0] <= t) m.trades.push(s.trades[R.k++]);
  while (R.v < s.events.length && s.events[R.v].s <= t) m.events.push(s.events[R.v++]);
  receive({...m, ...stamp(t)}); if (t >= R.to) R.play = false; syncReplay();
}
const upcoming = () => { const R = replay; return Math.min(R.rows[R.r]?.[0] ?? Infinity, R.src.trades[R.k]?.[0] ?? Infinity, R.src.events[R.v]?.s ?? Infinity); };
function stepOn() { const t = upcoming(); replay.play = false; if (t < Infinity) advance(t); else syncReplay(); }
function stepBack() {
  const R = replay, last = (list, at) => { const k = lateBy(list, R.t - 1, at); return k ? at(list[k - 1]) : -Infinity; }; R.play = false;
  const t = Math.max(last(R.rows, r => r[0]), last(R.src.trades, x => x[0])); if (t >= R.from) jump(t); else syncReplay();
}
function play() { const R = replay; if (R.t >= R.to) jump(R.from); R.play = !R.play; R.at = performance.now(); syncReplay(); }
setInterval(() => {
  const R = replay, now = performance.now(); if (!R?.play) return; let t = R.t + Math.min(1000, now - R.at) * R.speed; R.at = now;
  const next = upcoming(); if (next < Infinity && next - t > 1e4) t = next - 1000;     // nothing was recorded here: skip it
  advance(t);
}, 100);
function syncReplay() {
  const R = replay; $('replayPlay').textContent = R.play ? 'Pause' : 'Play'; $('replayPlay').setAttribute('aria-pressed', R.play); if (document.activeElement !== $('replayAt') || !R.drag) $('replayAt').value = R.t;
  $('replayClock').textContent = `${new Date(R.t).toLocaleDateString([], {weekday:'short', day:'numeric', month:'short'})} ${clock(R.t, true)}.${Math.floor(R.t % 1000 / 100)}`; D.pace = R.play ? R.speed : 0;
}
$('replayPlay').onclick = play; $('replayOn').onclick = stepOn; $('replayBack').onclick = stepBack; $('replayEnd').onclick = stopReplay;
$('replaySpeed').append(...SPEEDS.map(v => make('option', {value:v, textContent:v + '×'}))); $('replaySpeed').value = 1; $('replaySpeed').onchange = e => { replay.speed = +e.target.value; syncReplay(); };
$('replayAt').oninput = e => { const R = replay; R.play = false; R.drag = true; $('replayClock').textContent = clock(+e.target.value, true); }; $('replayAt').onchange = e => { replay.drag = false; jump(+e.target.value); };
addEventListener('keydown', e => {
  if (!replay || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) || $('indicators').open) return; const f = {' ':play, ArrowRight:stepOn, ArrowLeft:stepBack}[e.key]; if (f) { e.preventDefault(); f(); }
});

const replayLoaded = () => startReplay({root:D.root, contract:D.contract, tick:D.tick, day:D.day, big:D.bigDefault, simulated:D.status === 'demo', minutes:[...D.minutes], trades:[...D.trades], book:D.book.map(b => [b.t, b.base, [...b.rows]]), events:[...D.log]}, `${D.contract}${D.status === 'demo' ? ', simulated' : ''}`);

/* ---- choosing what to replay ---- */
async function replayMenu(from) {
  const say = make('small', {role:'status'}), hours = h => `${clock(h * 36e5)}`, list = await fetch('/recordings').then(r => r.json()).catch(() => []);
  const days = new Map(); for (const r of list) for (const h of r.hours) { const d = new Date(h * 36e5).toLocaleDateString([], {weekday:'short', day:'numeric', month:'short', year:'numeric'}), k = `${r.id}|${d}`; if (!days.has(k)) days.set(k, {r, d, hours:[]}); days.get(k).hours.push(h); }
  const all = [...days.values()].sort((a, b) => b.hours[0] - a.hours[0]), day = make('select', {ariaLabel:'Day'}, ...all.map((x, i) => make('option', {value:i, textContent:`${x.d}, ${x.r.contract}${x.r.simulated ? ' (simulated)' : ''}`}))), hour = make('select', {ariaLabel:'From'}), size = list.reduce((a, r) => a + r.bytes, 0);
  const fill = () => hour.replaceChildren(...all[day.value].hours.map(h => make('option', {value:h, textContent:'from ' + hours(h)}))); if (all.length) { day.onchange = fill; fill(); }
  const go = async () => {
    const {r} = all[day.value]; say.textContent = 'Loading…';
    try { const a = await fetch(`/recording?of=${encodeURIComponent(r.id)}&hour=${hour.value}&count=4`); if (!a.ok) throw 0; const src = await a.json(); if (!startReplay(src, `${r.contract}${r.simulated ? ', simulated' : ''}`, r.id)) throw 0; closePop(); } catch { say.textContent = 'This recording could not be opened.'; }
  };
  openPop(from, [title('Replay'), ...(all.length ? [make('div', {className:'name'}, day, hour, button('Open', go)), make('small', {textContent:`Loads up to 4 hours. All recordings together: ${(size / 1e6).toFixed(1)} MB, in the folder "recordings".`})] : [make('small', {textContent:D.status === 'demo' ? 'Nothing recorded yet. Rithmic data is recorded by itself. The simulated market is only recorded if you start the app with --record.' : 'Nothing recorded yet. The first minute is saved after about a minute.'})]), rule(),
    item(`Replay what is loaded now${D.book.length ? `, from ${clock(D.book[0].t)}` : ''}`, replayLoaded, {disabled:!D.book.length}), item('Check how well the marks work…', openStudy), say]);
}
$('replayButton').onclick = e => { const b = e.currentTarget; if (popFrom === b) return closePop(); if (replay) return stopReplay(); replayMenu(b); };
