'use strict';
/* Signal check: what price did after each kind of mark. The marks are found with the same rules and settings the charts use.
   A mark counts from the moment it was known, never from the moment it is drawn at, and automatic sizes come only from
   data before it. Every result is compared with entering at any other moment of the same hour, in the same direction. */
const SIGNALS = {
  abs:['Absorption', 'up after buyers absorbed, down after sellers'], ice:['Possible iceberg', 'up after a buying one, down after a selling one'], fill:['Large order filled', 'up after a bid, down after an ask'],
  pull:['Large order pulled', 'down after a bid, up after an ask'], split:['Price and CVD disagree', 'up at a low, down at a high'], big:['Big trade', 'the way it traded']
};
const STUDY_START = {target:20, stop:10, minutes:30, cost:2}, HOLE = 3e5, SURE_AT = 2.6;      // 2.6: about 1 in 100 by luck
const cleanStudy = s => Object.fromEntries(Object.entries(STUDY_START).map(([k, v]) => [k, Number.isFinite(s?.[k]) && s[k] >= (k === 'cost' ? 0 : 1) && s[k] <= 1e4 ? s[k] : v]));

/* Every mark as [moment it was known, direction to expect]. from: nothing before this counts. ref: earlier trades, for automatic sizes. */
function marksIn(t, events, ref, root, from) {
  const out = Object.fromEntries(Object.keys(SIGNALS).map(k => [k, []])), put = (k, at, side) => { if (at >= from) out[k].push([at, side]); }, enough = ref.length >= 2000;
  if (O.absSize || enough) { const h = enough ? habitOf(ref) : {size:20, back:3}, w = watch({...watcher({time:O.absTime, size:O.absSize || h.size, past:O.absPast, back:h.back, hold:O.absHold}), list:t}); for (const e of w.marks) put('abs', e.seen, e.side); }
  const keep = ranks, seen = new Set(), least = O.least[root]?.orders ?? O.heatMin; ranks = new Map();
  try {
    for (const e of events) {
      if (!['ice', 'fill', 'pull'].includes(e.k)) continue; const loud = standsOut(e); if ((O.markSize ? sizeOf(e) < O.markSize : !loud) || Math.max(e.n, sizeOf(e)) < least || e.k === 'pull' && O.markNear && e.b > O.markNear) continue;
      if (e.k === 'ice') { const id = `${e.i}|${e.t}|${e.p}`; if (seen.has(id)) continue; seen.add(id); }       // only the first time it was noticed
      put(e.k, e.s, e.k === 'pull' ? e.d : -e.d);
    }
  } finally { ranks = keep; }
  const min = Math.max(1, O.cvdMin), sum = new Float64Array(t.length); let total = 0; t.forEach(([, , n, side], i) => { if (n >= min) total += n * side; sum[i] = total; });
  for (const d of splitsOf(t, sum, 0, Infinity)) put('split', d.known, -d.side);
  const size = G.bigBy[root] || enough && bigOf(ref); if (size) { let run = null; for (const [ms, , n, side] of t) { if (O.combine && side && run && run.side === side && ms - run.end <= O.joinMs) { run.n += n; run.end = ms; } else run = {n, side, end:ms, told:false}; if (!run.told && run.n >= size) { run.told = true; if (side) put('big', ms, side); } } }
  for (const k in out) out[k].sort((a, b) => a[0] - b[0]);
  return out;
}
/* One entry at the first trade after that moment. Returns [ticks won or lost, 1 target / -1 stop / 0 time was up, when it ended],
   or null when the data ends or has a hole before that. */
function outcome(at, price, k, side, set) {
  const n = at.length; if (k >= n) return null; const p0 = price[k], end = at[k] + set.minutes * 6e4; let was = at[k];
  for (let i = k + 1; i < n; i++) {
    const ms = at[i]; if (ms - was > HOLE) return null; if (ms > end) return [(price[i - 1] - p0) * side, 0, end]; was = ms; const move = (price[i] - p0) * side;
    if (move >= set.target) return [set.target, 1, ms]; if (move <= -set.stop) return [move, -1, ms];      // a stop fills where the market is, a target at its price
  }
  return null;
}
/* Adds one stretch of data to the results. */
function studyPart(res, t, events, ref, root, from, set) {
  const at = Float64Array.from(t, x => x[0]), price = Int32Array.from(t, x => x[1]), after = ms => { let a = 0, b = at.length; while (a < b) { const m = a + b >> 1; at[m] <= ms ? a = m + 1 : b = m; } return a; }, base = new Map();
  const start = Math.ceil(Math.max(from, at[0]) / 3e4) * 3e4;
  for (let ms = start; ms < at[at.length - 1]; ms += 3e4) for (const side of [1, -1]) {
    const k = after(ms); if (k >= at.length || at[k] - ms > HOLE) continue; const r = outcome(at, price, k, side, set); if (!r) continue;
    const key = Math.floor(ms / 36e5) * side; let b = base.get(key); if (!b) base.set(key, b = [0, 0, 0]); b[0]++; b[1] += r[1] > 0; b[2] += r[0]; res.any[0]++; res.any[1] += r[1] > 0; res.any[2] += r[0];
  }
  const found = marksIn(t, events, ref, root, from);
  for (const k in found) {
    const q = res.by[k]; let busy = 0; q.seen += found[k].length;
    for (const [ms, side] of found[k]) {
      if (ms <= busy) continue; const i = after(ms); if (i >= at.length || at[i] - ms > HOLE) continue; const r = outcome(at, price, i, side, set), b = base.get(Math.floor(ms / 36e5) * side); if (!r || !b || b[0] < 20) continue;
      busy = r[2]; q.rows.push([side, r[1] > 0 ? 1 : 0, r[0], b[1] / b[0], b[2] / b[0]]);       // one at a time, as you would trade it
    }
    if (found[k].length) q.days.add(fullDay(t[0][0]));
  }
  res.days.add(fullDay(t[0][0]));
}
const newStudy = () => ({days:new Set(), any:[0, 0, 0], by:Object.fromEntries(Object.keys(SIGNALS).map(k => [k, {seen:0, rows:[], days:new Set()}]))});
/* What one line says. It needs 100 entries on 5 days, and a difference that luck gives about once in 100 times. */
function judge(q, set) {
  const n = q.rows.length, mean = f => q.rows.reduce((a, r) => a + f(r), 0) / n; if (!n) return {n, says:'None yet', tone:''};
  const win = mean(r => r[1]), usual = mean(r => r[3]), avg = mean(r => r[2]) - set.cost, d = mean(r => r[2] - r[4]), spread = Math.sqrt(q.rows.reduce((a, r) => a + (r[2] - r[4] - d) ** 2, 0) / Math.max(1, n - 1)), z = spread ? d / (spread / Math.sqrt(n)) : 0, side = s => { const l = q.rows.filter(r => r[0] === s); return l.length ? `${Math.round(l.reduce((a, r) => a + r[1], 0) / l.length * 100)}% of ${l.length}` : 'none'; };
  const [says, tone] = n < 100 || q.days.size < 5 ? [`Too few to say (${n < 100 ? `${n} of 100 entries` : `${q.days.size} of 5 days`})`, ''] : z >= SURE_AT ? avg > 0 ? ['Better than any other moment', 'up'] : ['Better than other moments, but not enough to pay the costs', ''] : z <= -SURE_AT ? ['Worse than any other moment', 'down'] : ['No different from any other moment', ''];
  return {n, win, usual, avg, z, says, tone, more:`Up: ${side(1)}. Down: ${side(-1)}.`};
}

/* ---- the window ---- */
let studyRun = 0;
async function openStudy() {
  const list = await fetch('/recordings').then(r => r.json()).catch(() => []), groups = new Map(); studyRun++;
  for (const r of list) { const k = `${r.root}${r.simulated ? ', simulated' : ''}`; if (!groups.has(k)) groups.set(k, {name:k, root:r.root, simulated:r.simulated, parts:[]}); groups.get(k).parts.push(r); }
  const real = [...groups.values()].sort((a, b) => a.simulated - b.simulated || (b.root === D.root) - (a.root === D.root)), days = g => new Set(g.parts.flatMap(r => r.hours.map(h => fullDay(h * 36e5)))).size;
  const from = make('select', {ariaLabel:'Data'}, ...real.map((g, i) => make('option', {value:i, textContent:`${g.name}, ${days(g)} recorded day${days(g) === 1 ? '' : 's'}`})), make('option', {value:'now', textContent:`${D.root}, what is loaded now${D.status === 'demo' ? ' (simulated)' : ''}`}));
  const set = G.study, field = (label, k, min) => { const b = make('input', {type:'number', min, value:set[k], onchange() { const v = +b.value; if (b.value !== '' && v >= min && v <= 1e4) { set[k] = k === 'cost' ? v : Math.round(v); persist(); } b.value = set[k]; }}); return make('label', {}, label, b); };
  const go = make('button', {textContent:'Check'}), say = make('p', {role:'status'}), out = make('div'); say.textContent = 'What would have happened if you had entered every time one of these marks appeared?';
  const form = make('form', {onsubmit(e) { e.preventDefault(); const v = from.value; runStudy(v === 'now' ? null : real[v], say, out, go); }}, from, field('Target, ticks', 'target', 1), field('Stop, ticks', 'stop', 1), field('Minutes at most', 'minutes', 1), field('Costs, ticks', 'cost', 0), go);
  $('studyBody').replaceChildren(form, say, out); $('study').showModal();
}
async function runStudy(group, say, out, go) {
  const run = ++studyRun, set = {...G.study}, res = newStudy(), c = charts.find(q => q.o.view === 'flow') || active, wait = () => new Promise(r => setTimeout(r)), root = group ? group.root : D.root, sim = group ? group.simulated : D.status === 'demo' || !!replay?.src.simulated; go.disabled = true; out.replaceChildren();
  try {
    const jobs = group ? group.parts.flatMap(r => { const by = new Map(); for (const h of r.hours) { const d = fullDay(h * 36e5); if (!by.has(d)) by.set(d, []); by.get(d).push(h); } return [...by.values()].map((hours, i) => ({r, hours, first:!i})); }) : [null]; let before = [];
    for (let i = 0; i < jobs.length; i++) {
      say.textContent = jobs.length > 1 ? `Working on day ${i + 1} of ${jobs.length}…` : 'Working…'; await wait(); let t, events; const j = jobs[i];
      if (!j) { t = [...D.trades]; events = [...D.log]; }
      else { t = []; events = []; for (let h = j.hours[0]; h <= j.hours[j.hours.length - 1]; h += 4) { if (!j.hours.some(q => q >= h && q < h + 4)) continue; const a = await fetch(`/recording?marks=1&of=${encodeURIComponent(j.r.id)}&hour=${h}&count=4`); if (!a.ok) throw Error('A recording could not be read.'); const m = await a.json(); for (const x of m.trades) t.push(x); for (const x of m.events) events.push(x); } if (j.first) before = []; }
      if (run !== studyRun || !$('study').open) return; if (t.length < 100) continue;
      const alone = before.length < 2000, from = alone ? t[0][0] + 36e5 : t[0][0], ref = alone ? t.slice(0, seek(t, from)) : before;       // without an earlier day, the first hour sets the sizes and is not counted
      use(c); try { if (t[t.length - 1][0] > from) studyPart(res, t, events, ref, root, from, set); } finally { use(active); } before = t;
    }
    showStudy(res, set, sim, say, out);
  } catch (e) { say.textContent = `This did not work. ${e.message || ''}`; } finally { go.disabled = false; }
}
function showStudy(res, set, sim, say, out) {
  const pct = v => `${Math.round(v * 100)}%`, one = v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`, [n, win, sum] = res.any;
  if (!n) { say.textContent = 'There is too little data. It needs more than an hour, and the first hour only sets the automatic sizes.'; return; }
  say.textContent = `${res.days.size} day${res.days.size === 1 ? '' : 's'}. Entering at any moment reached the target first ${pct(win / n)} of the time and made ${one(sum / n - set.cost)} ticks on average.`;
  const row = (tag, ...cells) => make('tr', {}, ...cells.map((c, i) => c instanceof Node ? c : make(tag, {textContent:c, className:i ? 'num' : ''})));
  const body = Object.entries(SIGNALS).map(([k, [name, way]]) => { const q = judge(res.by[k], set), td = (s, c = 'num') => make('td', {textContent:s, className:c}); return make('tr', {title:q.more || ''}, make('td', {}, make('b', {textContent:name}), make('small', {textContent:way})), td(q.n), td(q.n ? pct(q.win) : ''), td(q.n ? pct(q.usual) : ''), td(q.n ? one(q.avg) : ''), td(q.says, q.tone)); });
  out.replaceChildren(...(sim ? [make('p', {className:'sim', textContent:'Simulated market. These results say nothing about the real one.'})] : []), make('table', {}, make('thead', {}, row('th', 'After this mark', 'Entries', 'Target first', 'Any moment', 'Ticks each', make('th', {textContent:'What it says'}))), make('tbody', {}, ...body)),
    make('p', {className:'fine', textContent:`Target ${set.target}, stop ${set.stop}, at most ${set.minutes} minutes. Ticks each: the average per entry after ${set.cost} ticks of costs. One entry at a time per kind of mark. "Any moment" is the same direction in the same hour, without a mark. It uses the sizes set on your heatmap. What worked before may not work again, and trying many targets until one looks good proves nothing.`}));
}
$('studyClose').onclick = () => $('study').close();
