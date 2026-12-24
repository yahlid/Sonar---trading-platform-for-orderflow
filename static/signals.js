'use strict';
/* Cumulative delta and absorption. Both are worked out from the trades themselves, so every chart and timeframe agrees. */

/* ---- cumulative delta: bought minus sold, added up ---- */
const runs = new Map(); let minuteRun = null;
function running(least) {                          // the total after each trade, counting only trades of at least this size
  const t = D.trades; let r = runs.get(least);
  if (!r || r.first !== t[0] || r.n > t.length) { if (runs.size > 4) runs.clear(); runs.set(least, r = {first:t[0], n:0, total:0, sum:new Float64Array(t.length * 1.3 + 4096 | 0)}); }
  if (r.sum.length < t.length) { const wide = new Float64Array(t.length * 1.3 | 0); wide.set(r.sum); r.sum = wide; }
  for (; r.n < t.length; r.n++) { const [, , n, side] = t[r.n]; if (n >= least) r.total += n * side; r.sum[r.n] = r.total; }
  return r.sum;
}
function minutesTotal() {
  if (minuteRun?.of !== D.minutes) { let s = 0; minuteRun = {of:D.minutes, sum:Float64Array.from(D.minutes, r => s += r[6] - r[7])}; }
  return minuteRun.sum;
}
/* Everything bought minus sold before a moment. Days before the individual trades start come from 1-minute history. */
function deltaTo(ms) {
  const least = Math.max(1, O.cvdMin), sum = running(least), k = seek(D.trades, ms), now = k ? sum[k - 1] : 0; if (least > 1 || !D.minutes.length) return now;
  const from = S.tickFrom, m = minutesTotal(); if (ms <= from) { const n = seek(D.minutes, ms - 59999); return n ? m[n - 1] : 0; }
  const n = seek(D.minutes, from), a = seek(D.trades, from); return (n ? m[n - 1] : 0) + now - (a ? sum[a - 1] : 0);
}
/* The moment the count last started from zero. */
function countFrom(ms, left) {
  if (O.cvdFrom === 'screen') return left; if (O.cvdFrom === 'full') return fullStart(ms);
  const ny = ms + nyOffset(ms), open = Math.floor(ny / DAY) * DAY + S.day[0] * 6e4; return (open > ny ? open - DAY : open) - nyOffset(ms);
}
/* Points are [x, value, start], where a new start breaks the line. Green above zero, red below. */
function cvdPane(g, pts, y0, h, pw, ax, W, ahead, splits = []) {
  if (O.view === 'flow' || O.backFill === 'solid') rect(g, C.bg, 1, 0, y0, W, h); seg(g, C.edge, [[0, y0 + .5], [W, y0 + .5]]); font(g, 11);
  if (!pts.length) return text(g, 'CVD', ax + 6, y0 + 14, C.dim);
  let a = Infinity, b = -Infinity; for (const [, v] of pts) { if (v < a) a = v; if (v > b) b = v; }
  if (a > 0 && a < (b - a) * .4) a = 0; if (b < 0 && -b < (b - a) * .4) b = 0; if (b - a < 4) { a -= 2; b += 2; }
  const Y = v => y0 + 10 + (b - v) / (b - a) * (h - 20), zero = Y(0), end = pts[pts.length - 1], every = nice((b - a) / Math.max(1.5, h / 34));
  clip(g, 0, y0, pw, h, () => {
    for (let v = Math.ceil(a / every) * every; v <= b; v += every) { g.globalAlpha = v ? .3 : .75; seg(g, C.dim, [[0, Math.round(Y(v)) + .5], [pw, Math.round(Y(v)) + .5]], 1); } g.globalAlpha = 1;
    const path = () => { g.beginPath(); pts.forEach(([x, v, s], i) => i && s === pts[i - 1][2] ? g.lineTo(x, Y(v)) : g.moveTo(x, Y(v))); };
    for (const [col, top, bottom] of [[C.cvdUp, y0, zero], [C.cvdDown, zero, y0 + h]]) {
      if (bottom <= y0 || top >= y0 + h) continue;
      clip(g, 0, top, pw, bottom - top, () => {
        if (O.cvdLook === 'area') { const base = clamp(zero, y0, y0 + h); g.beginPath(); let from = null; pts.forEach(([x, v, s], i) => { if (!i || s !== pts[i - 1][2]) { if (from !== null) g.lineTo(pts[i - 1][0], base); g.moveTo(x, base); from = x; } g.lineTo(x, Y(v)); }); g.lineTo(end[0], base); g.globalAlpha = .28; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
        path(); g.strokeStyle = col; g.lineWidth = O.cvdWidth; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 1;
      });
    }
    for (const [x1, v1, x2, v2] of splits) { seg(g, C.cvdSplit, [[x1, Y(v1)], [x2, Y(v2)]], 1.8); for (const [x, v] of [[x1, v1], [x2, v2]]) { g.fillStyle = C.cvdSplit; g.beginPath(); g.arc(x, Y(v), 2.6, 0, 7); g.fill(); } }
    if (ahead && end[0] < pw) seg(g, end[1] >= 0 ? C.cvdUp : C.cvdDown, [[end[0], Y(end[1])], [pw, Y(end[1])]], O.cvdWidth, [8, 6]);
  });
  const col = end[1] >= 0 ? C.cvdUp : C.cvdDown, y = clamp(Y(end[1]), y0 + 9, y0 + h - 9); font(g, 11, 600); rect(g, C.bg, .8, 4, y0 + 4, g.measureText('CVD').width + 8, 16); text(g, 'CVD', 8, y0 + 12, C.dim); font(g, 11);
  clip(g, ax, y0, W - ax, h, () => { for (let v = Math.ceil(a / every) * every; v <= b; v += every) { const q = Y(v); if (Math.abs(q - y) > 13 && q > y0 + 6 && q < y0 + h - 5) text(g, short(v), ax + 8, q, C.dim); } rect(g, col, 1, ax, y - 9, AXIS, 18); font(g, 12, 600); text(g, signed(end[1]), ax + 8, y, ink(col)); });
}

/* ---- price and CVD disagree ----
   A swing high is the highest price for some minutes before and after it. When the next swing high is higher but CVD there
   is lower, fewer buyers pushed the price up. The reverse for swing lows. It is only known once those minutes have passed. */
const SPLIT = 15000, splitRuns = new Map();
function disagreements() {
  const t = D.trades; if (!t.length) return []; const least = Math.max(1, O.cvdMin), now = Math.floor(t[t.length - 1][0] / SPLIT), id = `${least}|${O.splitMin}`, old = splitRuns.get(id); if (old?.now === now && old.first === t[0]) return old.out;
  const out = splitsOf(t, running(least), seek(t, t[t.length - 1][0] - 12 * 36e5), now); if (splitRuns.size > 6) splitRuns.clear(); splitRuns.set(id, {now, first:t[0], out}); return out;
}
function splitsOf(t, sum, from, now) {
  const N = Math.max(1, Math.round(O.splitMin * 6e4 / SPLIT)), slots = []; let c = null;
  for (let k = from; k < t.length; k++) { const s = Math.floor(t[k][0] / SPLIT), p = t[k][1]; if (s === now) break; if (!c || c.s !== s) slots.push(c = {s, hi:k, lo:k}); if (p > t[c.hi][1]) c.hi = k; if (p < t[c.lo][1]) c.lo = k; }
  const out = [];
  for (const [side, at] of [[1, 'hi'], [-1, 'lo']]) {
    let last = null;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i].s, p = t[slots[i][at]][1] * side; let ok = s + N < now && s - N >= slots[0].s;
      for (let j = i - 1; ok && j >= 0 && slots[j].s >= s - N; j--) ok = t[slots[j][at]][1] * side < p; for (let j = i + 1; ok && j < slots.length && slots[j].s <= s + N; j++) ok = t[slots[j][at]][1] * side <= p; if (!ok) continue;
      const q = {k:slots[i][at], t:t[slots[i][at]][0], p:p * side, c:sum[slots[i][at]] * side}; if (last && q.t - last.t < 36e5 && countFrom(q.t, 0) === countFrom(last.t, 0) && p > last.p * side && q.c < last.c) out.push({side, a:last, b:q, known:(s + N + 1) * SPLIT}); last = q;
    }
  }
  return out.sort((x, y) => x.b.t - y.b.t);
}
/* The same as lines for the CVD pane: [x, CVD, x, CVD]. */
function splitLines(X, left) {
  if (!O.cvdSplit) return []; const v = ms => deltaTo(ms + 1) - deltaTo(countFrom(ms, left)), out = [];
  for (const d of disagreements()) { if (d.a.t < left) continue; const x1 = X(d.a.t), x2 = X(d.b.t); if (x1 !== null && x2 !== null) out.push([x1, v(d.a.t), x2, v(d.b.t)]); } return out;
}
/* And on the price itself, with the reason in words. */
const covers = (taken, b) => taken.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
function drawSplits(g, X, Y, left, pw, taken) {
  if (!O.cvd || !O.cvdSplit || !O.cvdPrice) return; font(g, 11, 600);
  for (const {side, a, b} of disagreements()) {
    if (a.t < left) continue; const x1 = X(a.t), x2 = X(b.t); if (x1 === null || x2 === null || x1 > pw) continue; const y = Y(b.p) - side * 14, s = side > 0 ? 'higher price, lower CVD' : 'lower price, higher CVD', w = g.measureText(s).width + 10, box = {x:clamp(x2 - w / 2, 2, Math.max(2, pw - w - 2)), y:y - 8, w, h:16};
    const l = [[x1, Y(a.p) - side * 5], [x2, Y(b.p) - side * 5]]; seg(g, C.cvdSplit, l, 1.6); spot('cvd', 1, (x, y) => onPath(l, x, y) || O.cvdWords && boxed(box, x, y)); if (!O.cvdWords || covers(taken, box)) continue; taken.push(box); rect(g, C.bg, .75, box.x, y - 8, w, 16); text(g, s, box.x + 5, y, C.cvdSplit);
  }
}

/* ---- absorption ----
   Many contracts trade into one price within a short time, and the price does not go through it: someone is waiting there
   and taking all of it. Sellers hitting a bid that holds are absorbed by buyers, and the reverse.
   A mark is only made once the level has held, and after that it never moves or disappears. */
const watchers = new Map(); let habits = null;
function watcher(o) { return {first:D.trades[0], n:0, wait:o.time * 1000, size:o.size, past:o.past, back:o.back, hold:o.hold, open:[], hits:new Map(), marks:[]}; }
function watch(w) {
  const list = w.list || D.trades;
  for (; w.n < list.length; w.n++) {
    const [ms, p, n, side] = list[w.n];
    for (let i = w.open.length - 1; i >= 0; i--) {
      const e = w.open[i], away = (p - e.p) * e.side, broke = away < -w.past;
      if (!broke && away < w.back && ms - e.last <= w.wait) continue;
      w.open.splice(i, 1); e.held = !broke; if (w.hold && !broke) { e.seen = ms; w.marks.push(e); }
    }
    if (!side) continue;
    const key = p * 2 + (side > 0 ? 1 : 0), now = w.open.find(e => e.key === key); if (now) { now.n += n; now.ts += (ms - now.t0) * n; now.last = ms; now.t = now.t0 + now.ts / now.n; continue; }
    let q = w.hits.get(key); if (!q) w.hits.set(key, q = {list:[], from:0, sum:0});
    q.list.push([ms, n, w.n]); q.sum += n; while (ms - q.list[q.from][0] > w.wait) q.sum -= q.list[q.from++][1];
    if (q.from > 200) { q.list.splice(0, q.from); q.from = 0; }
    if (q.sum < w.size) continue;
    // only what traded since the price was last beyond this level counts
    for (let k = w.n; k >= q.list[q.from][2]; k--) if ((p - list[k][1]) * side < -w.past) { while (q.from < q.list.length && q.list[q.from][2] < k) q.sum -= q.list[q.from++][1]; break; }
    if (q.sum < w.size) continue;
    const t0 = q.list[q.from][0]; let ts = 0; for (let k = q.from; k < q.list.length; k++) ts += (q.list[k][0] - t0) * q.list[k][1];
    const e = {key, p, side:-side, n:q.sum, t0, ts, last:ms, t:t0 + ts / q.sum, seen:ms, held:null}; w.hits.delete(key); w.open.push(e); if (!w.hold) w.marks.push(e);
  }
  return w;
}
/* Automatic settings for this market: how far price usually moves in the chosen time, and the smallest size that gives
   at most 30 marks per hour of trading. Worked out once when the data loads, so marks already shown stay. */
const SIZES = [5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 5000];
function habit() {
  const id = `${D.root}|${O.absTime}|${O.absPast}`; if (habits?.load !== D.minutes) habits = {load:D.minutes, by:new Map()};
  const old = habits.by.get(id); if (old) return old; if (D.trades.length < 2000) return {size:20, back:3}; const out = habitOf(D.trades); habits.by.set(id, out); return out;
}
function habitOf(t) {
  const wait = O.absTime * 1000, moves = [], from = Math.max(0, t.length - 2e5); let slot = -1, lo = 0, hi = 0, open = 0;
  for (let k = from; k < t.length; k++) { const s = Math.floor(t[k][0] / wait), p = t[k][1]; if (k > from) open += Math.min(6e4, t[k][0] - t[k - 1][0]); if (s !== slot) { if (slot >= 0) moves.push(hi - lo); slot = s; lo = hi = p; } if (p < lo) lo = p; if (p > hi) hi = p; }
  const back = Math.max(2, Math.round(median(moves) / 2)), most = Math.max(5, open / 36e5 * 30), many = size => watch({...watcher({time:O.absTime, size, past:O.absPast, back, hold:true}), list:t, n:from}).marks.length > most;
  let a = 0, b = SIZES.length - 1; while (a < b) { const m = a + b >> 1; if (many(SIZES[m])) a = m + 1; else b = m; }
  return {size:SIZES[a], back};
}
function absorbed() {
  if (!D.trades.length) return []; const h = habit(), o = {time:O.absTime, size:O.absSize || h.size, past:O.absPast, back:h.back, hold:O.absHold}, id = Object.values(o).join(); let w = watchers.get(id);
  if (!w || w.first !== D.trades[0] || w.n > D.trades.length) { if (watchers.size > 6) watchers.clear(); watchers.set(id, w = watcher(o)); }
  return watch(w).marks;
}
/* The start of the first bar that went through an absorbed price later on, or null while it still holds. */
function brokenAt(e) {
  const s = e.by?.gen === S.gen && e.by.of === S ? e.by : e.by = {gen:S.gen, of:S, i:Math.floor(barAt(e.last)) + 1, t:null}; if (s.t !== null) return s.t;
  for (; s.i < S.bars.length; s.i++) { const b = S.bars[s.i]; if (e.side > 0 ? b.l < e.p - O.absPast : b.h > e.p + O.absPast) return s.t = b.t; if (s.i === S.bars.length - 1) break; } return null;
}
/* The number of contracts absorbed, next to the price that held. When labels would overlap, the largest stay.
   place(mark) gives x, the edge the label should clear, and on the Chart view the bar, where each bar shows its largest one per side. */
function drawAbsorbed(g, place, Y, t0, t1, pw, ph, taken, xOf) {
  const all = absorbed().filter(e => O.absSide === 'both' || (O.absSide === 'buy') === e.side > 0), px = O.absNum, list = [], out = [], bars = new Set(); for (let k = all.length - 1; k >= 0 && all[k].t > t0 - 6e5; k--) { const e = all[k]; if (e.t < t0 || e.t > t1) continue; const at = place(e), y = Y(e.p); if (at && at[0] > -20 && at[0] < pw + 20 && y > -10 && y < ph + 10) list.push([e, at[0], y, at[1], at[2]]); }
  list.sort((a, b) => b[0].n - a[0].n || a[0].t - b[0].t); font(g, px, 700); const s = G.theme.scale * px / 13, bh = 18 * s;
  for (const [e, x, y, edge, bar] of list) {
    if (bar !== undefined) { if (bars.has(bar * e.side || e.side / 2)) continue; bars.add(bar * e.side || e.side / 2); }
    const w = g.measureText(short(e.n)).width + 20 * s, up = e.side < 0;
    for (const off of bar === undefined ? [8, 30, 52] : [6, 26]) {
      const b = {x:x - w / 2, y:up ? edge - off - bh : edge + off, w, h:bh}; if (b.y < 0 || b.y + b.h > ph) break;
      if (covers(taken, b)) continue; taken.push(b); out.push({e, x, y, b}); break;
    }
    if (out.length > pw / (bar === undefined ? 30 : 60)) break;
  }
  if (O.absLine) for (const {e, x, y} of out) { const end = brokenAt(e), z = end === null ? pw : Math.max(x, Math.min(pw, xOf(end))); g.globalAlpha = .8; seg(g, e.side > 0 ? C.absBuy : C.absSell, [[x, y], [z, y]], 1.2, [5, 3]); g.globalAlpha = 1; spot('absorb', 1, (a, c) => a >= x && a <= z && Math.abs(c - y) < 4); }
  spot('absorb', 0, (x, y) => out.some(q => boxed(q.b, x, y, 1) || Math.abs(q.x - x) < 9 && Math.abs(q.y - y) < 5));
  for (const {e, x, y, b} of out) {
    const col = e.side > 0 ? C.absBuy : C.absSell, up = e.side < 0, ix = b.x + 9 * s, iy = b.y + b.h / 2, d = up ? 1 : -1, far = Math.abs(up ? y - b.y - b.h : b.y - y) > 12;
    if (far) seg(g, col, [[x, y], [x, up ? b.y + b.h : b.y]], 1.2, [2, 3]); rect(g, C.bg, .78, b.x, b.y, b.w, b.h); rect(g, col, 1, x - 7, y - 1.5, 14, 3);
    // a wall with an arrow that stops at it
    g.fillStyle = col; g.fillRect(ix - 5 * s, iy - d * 5 * s - 1.2 * s, 10 * s, 2.4 * s); g.beginPath(); g.moveTo(ix, iy - d * 2.2 * s); g.lineTo(ix - 4.2 * s, iy + d * 4.6 * s); g.lineTo(ix + 4.2 * s, iy + d * 4.6 * s); g.fill();
    font(g, px, 700); text(g, short(e.n), ix + 8 * s, iy + .5, col);
  }
  const m = S.mouse, on = m && out.find(({b, x, y}) => m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h || Math.abs(m.x - x) < 9 && Math.abs(m.y - y) < 5);
  return on ? [`${on.e.side > 0 ? 'Buyers' : 'Sellers'} absorbed ${short(on.e.n)} at ${fmt(on.e.p)}`, `${clock(on.e.t0, true)}–${clock(on.e.last, true)}`, on.e.held ? 'the price held' : on.e.held === false ? 'the price then went through' : 'still being tested'] : null;
}
