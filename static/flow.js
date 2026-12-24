'use strict';
/* The Heatmap view: orders waiting over time as heat, executed trades as bubbles. */

/* ---- order history: one block per clock minute, holding the book as it began and every change after ---- */
const FINE = 10, KEEP = 240, GAP = 3000, LENGTHS = [100, 200, 500, 1e3, 2e3, 5e3, 1e4, 15e3, 3e4, 6e4, 12e4, 3e5];
const noScale = () => ({at:0, top:0, all:[], lows:new Map()});
/* Is what the book shows true right now? Not when the app, the connection or the data has stopped. */
const current = () => D.status === 'replay' || (D.status === 'live' || D.status === 'demo') && ws?.readyState === 1 && performance.now() - D.at < 3000;
let slices = new Map(), scale = noScale();
Object.assign(D, {book:[], depth:new Map(), low:Infinity, high:-Infinity, bid:null, ask:null});
function change(list) { for (let k = 0; k < list.length; k += 2) { const p = list[k]; if (list[k + 1]) D.depth.set(p, list[k + 1]); else D.depth.delete(p); if (p < D.low) D.low = p; if (p > D.high) D.high = p; } }
function loadBook(blocks) {
  Object.assign(D, {book:blocks.map(([t, base, rows]) => ({t, base, rows})), depth:new Map(), low:Infinity, high:-Infinity, bid:null, ask:null}); slices = new Map(); scale = noScale();
  for (const b of D.book) { change(b.base); for (const r of b.rows) { change(r[1]); D.bid = r[2]; D.ask = r[3]; } }
}
function addBook(row) {
  const t = Math.floor(row[0] / 6e4) * 6e4; let b = D.book[D.book.length - 1]; const old = b?.rows[b.rows.length - 1]?.[0];
  if (row[0] - old > GAP) for (const [ms, cache] of slices) for (const i of cache.keys()) if ((i + 1) * ms > old) cache.delete(i);   // nothing arrived for a while: draw that part again, blank
  if (!b || b.t !== t) {
    D.book.push(b = {t, base:[...D.depth].flat(), rows:[]}); if (D.book.length > KEEP) D.book.shift();
    const past = D.book[D.book.length - 1 - FINE]; if (past) past.rows = thin(past.rows);
  }
  b.rows.push(row); change(row[1]); D.bid = row[2]; D.ask = row[3];
}
function thin(rows) {                              // half-second steps, stamped with their last change
  const out = []; let last = null;
  for (const [ms, list, bid, ask] of rows) {
    if (!last || Math.floor(last[0] / 500) !== Math.floor(ms / 500)) out.push(last = [ms, new Map(), bid, ask]);
    last[0] = ms; last[2] = bid; last[3] = ask; for (let k = 0; k < list.length; k += 2) last[1].set(list[k], list[k + 1]);
  }
  return out.map(([ms, m, bid, ask]) => [ms, [...m].flat(), bid, ask]);
}
/* The book cut into equal slices of time, fixed to the clock, so a finished slice never changes while the chart moves.
   Each price gets its average size over the slice: an order that was there for half of it counts half. */
function sliceRange(ms, a, b) {
  let cache = slices.get(ms); if (!cache) { if (slices.size > 7) slices.delete(slices.keys().next().value); slices.set(ms, cache = new Map()); }
  b = Math.min(b, Math.floor(D.ms / ms)); if (cache.size > 24000) cache.clear();
  for (let i = a; i <= b; i++) { if (cache.get(i)?.done) continue; let e = i; while (e < b && !cache.get(e + 1)?.done) e++; buildSlices(cache, ms, i, e); i = e; }
  return cache;
}
function buildSlices(cache, ms, a, b) {
  const from = a * ms, to = Math.min((b + 1) * ms, D.ms), book = D.book;
  if (!book.length || to < book[0].t) { for (let i = a; i <= b; i++) cache.set(i, {done:(i + 1) * ms <= D.ms, v:null}); return; }
  let c = book.length - 1; while (c > 0 && book[c].t > from) c--;
  const off = D.low, n = D.high - off + 1, size = new Int32Array(n), since = new Float64Array(n), sum = new Float64Array(n), net = new Float64Array(n), mark = new Uint8Array(n), touched = [];
  for (let k = 0, l = book[c].base; k < l.length; k += 2) size[l[k] - off] = l[k + 1];
  // v counts only time in which the book was known, so an outage stays blank instead of stretching old orders
  let i = a, now = from, v = 0, v0 = 0, alive = false, before = null, bid = null, ask = null, seen = null;
  // time passes: also keep the lowest and highest best bid and ask of the slice, so a quick spike stays visible when zoomed out
  const pass = t => { if (!alive || t <= now) return; v += t - now; if (bid === null || ask === null) return; if (!seen) seen = [bid, bid, ask, ask]; else { if (bid < seen[0]) seen[0] = bid; if (bid > seen[1]) seen[1] = bid; if (ask < seen[2]) seen[2] = ask; if (ask > seen[3]) seen[3] = ask; } };
  const close = end => {
    pass(end); now = end; const known = v - v0, s = {done:(i + 1) * ms <= D.ms, v:null, lo:0, bid, ask, seen}; seen = null;
    if (known > 0) {
      let lo = 0, hi = n - 1; while (lo < n && !size[lo] && !mark[lo]) lo++; while (hi > lo && !size[hi] && !mark[hi]) hi--;
      const out = size.slice(lo, hi + 1);
      for (const p of touched) { const q = v - Math.max(since[p], v0), t = sum[p] + Math.abs(size[p]) * q, w = net[p] + size[p] * q; out[p - lo] = Math.round(t / known) * (w < 0 ? -1 : 1); }
      s.v = out; s.lo = lo + off;
    }
    for (const p of touched) { sum[p] = net[p] = 0; mark[p] = 0; since[p] = v; } touched.length = 0; cache.set(i++, s); v0 = v;
  };
  const run = t => { while (i <= b && (i + 1) * ms <= t) close((i + 1) * ms); if (t > now) { pass(t); now = t; } };
  const step = (next, coming = next) => { const dead = before === null ? now : coming - before > GAP ? before + 1000 : next; if (dead > now) { alive = true; run(dead); } if (next > now) { alive = false; run(next); } };
  if (c > 0) { const r = book[c - 1].rows, l = r[r.length - 1]; if (l) { before = l[0]; bid = l[2]; ask = l[3]; } }
  let coming; scan: for (; c < book.length; c++) for (const r of book[c].rows) {
    if (r[0] >= to) { coming = r[0]; break scan; }
    const past = r[0] <= from; if (!past) step(r[0]);
    for (let k = 0, l = r[1]; k < l.length; k += 2) {
      const p = l[k] - off;
      if (!past) { const q = v - Math.max(since[p], v0); sum[p] += Math.abs(size[p]) * q; net[p] += size[p] * q; since[p] = v; if (!mark[p]) { mark[p] = 1; touched.push(p); } }
      size[p] = l[k + 1];
    }
    before = r[0]; bid = r[2]; ask = r[3];
  }
  step(to, coming); if (i <= b) close(to);
  for (; i <= b; i++) cache.set(i, {done:false, v:null});
}
/* Two sizes decide what is drawn. Below the first, orders are not drawn at all, so a level that was used up or pulled
   turns dark again. From the second on they get full strength: larger than 97% of the levels near the price over the
   last 15 minutes. Both move in steps, at most every 10 seconds, so the picture does not flicker. */
function strength() {
  const at = share => scale.all[Math.min(scale.all.length - 1, Math.floor(scale.all.length * share))] || 1, step = (was, now) => was && Math.abs(now / was - 1) <= .2 ? was : now;
  if (!scale.at || D.ms - scale.at >= 1e4) {
    const all = [], near = p => S.last && Math.abs(p - S.last[1]) <= 200; for (const [p, s] of D.depth) if (near(p)) all.push(Math.abs(s));
    for (const b of D.book.slice(-15)) for (let k = 0; k < b.base.length; k += 2) if (near(b.base[k])) all.push(Math.abs(b.base[k + 1]));
    scale.all = all.sort((x, y) => x - y); scale.at = D.ms; scale.top = Math.max(2, step(scale.top, at(.97))); for (const [cut, was] of scale.lows) scale.lows.set(cut, step(was, at(cut)));
  }
  if (!scale.lows.has(O.cut)) scale.lows.set(O.cut, at(O.cut)); return [O.cut ? Math.min(scale.lows.get(O.cut), scale.top * .8) : 0, scale.top];
}

/* ---- heat ---- */
let ramped = 0; const ramps = new Map(), sheet = document.createElement('canvas');
function ramp(stops) {                             // 256 colors ready to be written as pixels
  const key = stops.join(); let r = ramps.get(key); if (r) return r; if (ramps.size > 40) ramps.clear();
  const list = stops.map(rgb); r = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { const x = Math.min(list.length - 1.0001, i / 255 * (list.length - 1)), k = x | 0, m = list[k].map((q, j) => Math.round(q + (list[k + 1][j] - q) * (x - k))); r[i] = (255 << 24 | m[2] << 16 | m[1] << 8 | m[0]) >>> 0; }
  r.id = ++ramped; ramps.set(key, r); return r;
}
function rampsOf(look) {
  const l = LOOKS[look], own = (key, list) => ramp(list.map((_, i) => C[`${l.pre}_${key}${i}`]));
  if (!l.pre) { const r = ramp([C.heat0, C.heat1, C.heat2, C.heat3]); return [r, r]; }
  if (l.heat) { const r = own('heat', l.heat); return [r, r]; } return [own('bid', l.bids), own('ask', l.asks)];
}
/* How strongly each size is drawn, 0 (not at all) to 255. Some styles keep a last bit of color for sizes far above full strength.
   A minimum you choose only hides: what stays keeps its color, so a 200 looks the same with and without the filter. */
function tones(look) {
  const [cut, top] = strength(), own = leastOf('orders'), low = Math.max(1, own ? Math.min(own, cut) : cut), full = Math.max(low + 1, top / Math.exp(O.gain)), {bend, over = 0} = LOOKS[look], out = new Uint8Array(Math.ceil(full * (over ? 4 : 1)) + 1);
  for (let s = 0; s < out.length; s++) if (s >= low) out[s] = 255 * (s < full ? (.04 + .96 * ((s - low) / (full - low)) ** bend) * (1 - over) : 1 - over + over * Math.min(1, Math.log(s / full) / Math.log(4)));
  out.least = Math.max(1, own || Math.ceil(cut)); return out;
}
/* Paint columns of sizes into the sheet: one pixel per slice and price row. Rows narrower than a pixel share it, largest wins.
   Bands too thin to see get soft edges, but never across the best bid or ask. */
function paintHeat(cols, lo, hi, rowPx, look) {
  const grp = Math.max(1, Math.ceil(1 / rowPx)), row = rowPx * grp, top = Math.floor(hi / grp), rows = top - Math.floor(lo / grp) + 1, w = cols.length;
  if (sheet.width < w || sheet.height < rows) { sheet.width = Math.max(sheet.width, w); sheet.height = Math.max(sheet.height, rows); }
  const img = new ImageData(w, rows), px = new Uint32Array(img.data.buffer), [bids, asks] = rampsOf(look), tone = tones(look), big = tone.length - 1, least = tone.least, floor = leastOf('orders') ? tone[Math.min(big, least)] : 0;     // soft edges never take the color of a size the filter hides
  const soft = O.thick ? Math.max(0, Math.min(4, Math.round((10 / row - 1) / 2))) : 0, fall = Array.from({length:soft + 1}, (_, k) => 1 - (k / (soft + 1)) ** 2), seen = grp > 1 || soft ? new Uint8Array(rows) : null;
  for (let x = 0; x < w; x++) {
    const s = cols[x]; if (!s?.v) continue; if (seen) seen.fill(0);
    const under = s.bid === null || s.bid === undefined ? Infinity : s.bid, above = s.ask === null || s.ask === undefined ? -Infinity : s.ask;
    for (let p = Math.max(lo, s.lo), e = Math.min(hi, s.lo + s.v.length - 1); p <= e; p++) {
      const q = s.v[p - s.lo], a = q < 0 ? -q : q; if (a < least) continue; const t = tone[a > big ? big : a]; if (!t) continue; const r = Math.floor(p / grp), map = q < 0 ? bids : asks;
      if (!seen) { px[(top - r) * w + x] = map[t]; continue; }
      for (let d = -soft; d <= soft; d++) {
        const y = top - r - d; if (y < 0 || y >= rows || d && (q < 0 ? (r + d) * grp > under : (r + d + 1) * grp - 1 < above)) continue;
        const v = d ? Math.max(floor, t * fall[d < 0 ? -d : d] | 0) : t; if (v > seen[y]) { seen[y] = v; px[y * w + x] = map[v]; }
      }
    }
  }
  sheet.getContext('2d').putImageData(img, 0, 0); return {w, rows, y:Y => Y((top + 1) * grp - .5), h:rows * grp};
}
const bookNow = () => { const lo = D.low, v = new Int32Array(Math.max(0, D.high - lo + 1)); for (const [p, s] of D.depth) v[p - lo] = s; return {v, lo, bid:D.bid, ask:D.ask}; };
function heatBehindBars(g, t0, t1, pw, xAt, Y, lo, hi) {
  if (!D.book.length || t1 <= t0) return;
  const start = Math.max(t0, D.book[0].t), ms = LENGTHS.find(n => n >= (t1 - t0) / pw) || LENGTHS[LENGTHS.length - 1], a = Math.floor(start / ms), b = Math.floor(t1 / ms); if (b < a) return;
  const cache = sliceRange(ms, a, b), cols = []; for (let i = a; i <= b; i++) cols.push(cache.get(i));
  const h1 = Y(0) - Y(1), m = paintHeat(cols, lo, hi, h1, 'mine'), y = m.y(Y); g.imageSmoothingEnabled = false; g.globalAlpha = O.heatAlpha;
  for (let i = a; i <= b; i++) { if (!cache.get(i)?.v) continue; const x = xAt(Math.max(t0, i * ms)), e = xAt(Math.min((i + 1) * ms, D.ms)); if (x !== null) g.drawImage(sheet, i - a, 0, 1, m.rows, x, y, Math.max(.8, (e ?? x + 1) - x), m.h * h1); }
  g.globalAlpha = 1;
}

/* ---- bubbles: executed trades only, so nothing appears before a trade happens ----
   smart   neighbours that would overlap at this zoom become one bubble
   price   one bubble until the price changes
   time    one bubble per slice of time
   volume  one bubble every so many contracts, the rest carries over
   Each sits at the average time and price of its trades, weighted by size, and grows only while it is still open. */
const autoSpan = pxSec => LENGTHS.find(n => n / 1000 * pxSec >= 9) || LENGTHS[LENGTHS.length - 1];
function bubbles(t0, t1, pxSec, rowPx) {
  const out = [], list = S.trades, span = O.joinSize && O.join === 'time' ? O.joinSize * 1000 : autoSpan(pxSec), fence = O.join === 'volume' ? 3e5 : span * 40, wide = O.show === 'large' ? 2 : 1, least = leastOf('bubbles'), reach = wide * 18 * O.dotScale / pxSec * 1000, near = Math.max(wide > 1 ? 3 : 0, wide * 17 * O.dotScale / rowPx), lot = O.joinSize || bigSize();
  let b = null, key = null;
  for (let k = seek(list, Math.floor(t0 / fence) * fence); k < list.length; k++) {
    let [ms, p, n, side] = list[k]; if (ms > t1) break;
    const f = Math.floor(ms / fence);
    while (n > 0) {
      const next = O.join === 'time' ? Math.floor(ms / span) : f;
      if (!b || key !== next || O.join === 'price' && p !== b.at || O.join === 'smart' && (ms - b.t0 > reach || Math.abs(p - b.at) > near) || O.join === 'volume' && b.n >= lot) { out.push(b = {at:p, t0:ms, t1:ms, n:0, buy:0, sell:0, ts:0, ps:0}); key = next; }
      const q = O.join === 'volume' ? Math.min(n, lot - b.n) : n; n -= q;
      b.n += q; b.ts += (ms - b.t0) * q; b.ps += p * q; b.t1 = ms; if (side > 0) b.buy += q; else if (side < 0) b.sell += q;
    }
  }
  // full size: a big trade, or twice what usually trades in the time one bubble covers here
  const full = O.join === 'volume' ? lot : Math.max(bigSize() * .7, S.pace * (O.join === 'time' ? span * 1.5 : reach) * 2);
  S.dots = {full, auto:O.show === 'large' ? Math.ceil(full * .22) : 1};
  let shown = out.filter(q => q.n >= (least || S.dots.auto) && (O.dotSide === 'both' || (O.dotSide === 'buy' ? q.buy > q.sell : q.sell > q.buy))); if (shown.length > 3000) { const cut = shown.map(q => q.n).sort((x, y) => y - x)[3000]; shown = shown.filter(q => q.n > cut); }
  for (const q of shown) { q.t = q.t0 + q.ts / q.n; q.p = q.ps / q.n; q.r = Math.max(1.6, Math.min(30 * Math.max(1, O.dotScale / 1.4), 12 * O.dotScale * Math.sqrt(q.n / full))); }
  return shown;
}
const shine = {};
function gloss(kind) {                             // light from the top left; the plain one has no bright spot
  if (shine[kind]) return shine[kind]; const cv = shine[kind] = make('canvas', {width:128, height:128}), g = cv.getContext('2d'), l = g.createRadialGradient(46, 40, 4, 64, 64, 64);
  for (const [at, col] of kind === 'solid' ? [[0, 'rgba(255,255,255,.22)'], [.45, 'rgba(255,255,255,.03)'], [.75, 'rgba(0,0,0,.16)'], [1, 'rgba(0,0,0,.6)']] : [[0, 'rgba(255,255,255,.85)'], [.35, 'rgba(255,255,255,.18)'], [.7, 'rgba(0,0,0,.05)'], [1, 'rgba(0,0,0,.55)']]) l.addColorStop(at, col);
  g.fillStyle = l; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill(); return cv;
}
function drawBubble(g, b, x, y) {
  const r = b.r, both = b.buy + b.sell, share = both ? b.buy / both : .5, disc = c => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (O.dots === 'solid') { g.globalAlpha = Math.min(1, (r < 4 ? .95 : .74) * O.dotAlpha); disc(share >= .5 ? C.dotBuy : C.dotSell); g.globalAlpha = 1; }   // see-through, so the price stays visible
  else if (r < 3 || O.dots === 'blend' || O.dots === 'glossy') disc(share >= .5 ? mix(C.dotMix, C.dotBuy, share * 2 - 1) : mix(C.dotSell, C.dotMix, share * 2));
  else if (O.dots === 'pie') { disc(C.dotBuy); if (share < 1) { const a = Math.PI * (1 - share); g.fillStyle = C.dotSell; g.beginPath(); if (share > 0) g.moveTo(x, y); g.arc(x, y, r, Math.PI / 2 - a, Math.PI / 2 + a); g.fill(); } }
  else { disc(C.dotBuy); g.save(); g.beginPath(); g.rect(x - r, y + r - 2 * r * (1 - share), 2 * r, 2 * r); g.clip(); disc(C.dotSell); g.restore(); }
  if (r >= 2.5) { g.globalAlpha = O.dots === 'pie' || O.dots === 'split' ? .55 : 1; g.drawImage(gloss(O.dots === 'solid' ? 'solid' : 'glossy'), x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1; }
  if (O.dotText && r >= 9) { font(g, O.dotNum, 700); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.65)'; g.textAlign = 'center'; g.strokeText(short(b.n), x, y); g.lineWidth = 1; text(g, short(b.n), x, y, '#ffffff', 'center'); }
}

/* ---- the view ---- */
function inLook(look, f) {                         // draw with this style's colors, then put the app's back
  const l = LOOKS[look], keep = {}; if (!l.pre) return f();
  for (const k in l.c) { keep[k] = C[k]; C[k] = C[`${l.pre}_${k}`]; } const own = G.theme.own, on = {cross:.55, scaleLine:.16, water:.09, edge:.2, priceLine:.6, prevClose:.7, gridV:.12, line:0}; delete on.line; for (const k in on) { keep[k] = C[k]; C[k] = own[k] && k !== 'edge' ? own[k] : mix(C.bg, C.text, on[k]); }
  try { f(); } finally { Object.assign(C, keep); }
}
const drawFlow = () => inLook(O.look, flowView);
function flowView() {
  const [g, W, H] = fit(S.cv), z = S.z.flow, live = S.end === null; S.spots = []; S.tags = []; S.panes = []; rect(g, C.bg, 1, 0, 0, W, H);
  if (!S.last) return note(g, 'Waiting for trades…', W, H);
  const band = Math.min(110, H * .16), within = O.paneIn && O.pane !== 'none', volH = O.pane === 'none' || within ? 0 : band, cvdH = O.cvd ? Math.min(H * .4, band * O.cvdSize) : 0, roomy = W > 560, wideW = O.waiting && roomy ? Math.min(92, W * .1) : 0, wideT = O.traded && roomy ? Math.min(82, W * .09) : 0, pw = W - AXIS - wideW - wideT, ph = H - TIME - volH - cvdH;
  const outer = O.look === 'deep', ax = outer ? W - AXIS : pw, side = outer ? pw : pw + AXIS;     // prices beside the heatmap and contracts to their right; DeepCharts has its prices on the outside
  const edge = pw - (O.extend ? Math.min(110, pw * .12) : 14);
  S.pw = pw; S.edge = edge; if (S.refit) { z.w = 1.6; S.ahead = 0; }
  if (S.refit || S.fitPrice) {                      // fit the price range of the visible time
    S.refit = S.fitPrice = false; const from = (S.end ?? nowMs()) - edge / z.w * 1000, stop = S.end ?? Infinity; let a = Infinity, b = -Infinity; if (S.end === null) a = b = S.last[1]; for (let k = seek(S.trades, from); k < S.trades.length && S.trades[k][0] <= stop; k++) { const p = S.trades[k][1]; if (p < a) a = p; if (p > b) b = p; }
    if (b >= a) { z.h = clamp(ph * .55 / (b - a + 1), .3, 14); S.mid = (a + b) / 2; } S.glide = false;
  }
  S.plotMid = ph / 2; const half = ph / 2 / z.h;
  if (S.mid === null) S.mid = S.last[1];
  if (S.auto && live) {                                  // slide back to the price instead of jumping
    const d = S.last[1] - S.mid; if (Math.abs(d) > half * 3) S.mid = S.last[1]; else if (Math.abs(d) > half * .72) S.glide = true;
    if (S.glide) { S.mid += d * .1; S.dirty = true; if (Math.abs(d) < half * .1) S.glide = false; }
  }
  const Y = p => ph / 2 - (p - S.mid) * z.h, lo = Math.floor(S.mid - half) - 1, hi = Math.ceil(S.mid + half) + 1;
  // between updates the picture keeps moving at an even pace, up to a quarter second
  const smooth = live && z.w >= 8 && current() && D.ms && D.pace; if (smooth) S.dirty = true;
  const end = S.end ?? nowMs() + S.ahead + (smooth ? Math.min(250, performance.now() - D.at) * D.pace : 0), X = ms => edge + (ms - end) / 1000 * z.w, t0 = end - edge / z.w * 1000, t1 = end + (pw - edge) / z.w * 1000;
  const ms = LENGTHS.find(n => n / 1000 * z.w >= .99) || LENGTHS[LENGTHS.length - 1], first = Math.floor(Math.max(t0, D.book[0]?.t ?? t1) / ms), last = Math.floor(Math.min(t1, D.ms) / ms), cols = [], now = X(Math.max(end, D.ms));
  if (last >= first) { const cache = sliceRange(ms, first, last); for (let i = first; i <= last; i++) cols.push(cache.get(i)); }
  const fresh = live && D.depth.size && current(), seam = Math.floor(Math.min(now, X((last + 1) * ms))), dots = O.show === 'none' ? [] : bubbles(t0 - 3e4 / z.w, Math.min(t1, nowMs()), z.w, z.h); let hit, held, event;
  clip(g, 0, 0, pw, ph, () => {
    g.imageSmoothingEnabled = false;
    if (cols.length) { const m = paintHeat(cols, lo, hi, z.h, O.look), x0 = X(first * ms); g.drawImage(sheet, 0, 0, m.w, m.rows, x0, m.y(Y), Math.min(X((last + 1) * ms), now) - x0 > 0 ? X((last + 1) * ms) - x0 : 0, m.h * z.h); if (X((last + 1) * ms) > now) rect(g, C.bg, 1, now, 0, pw, ph); }
    // from the last recorded moment on: the book as it is now, carried to the right edge if wanted
    const reach = O.extend ? pw : now; if (fresh && seam < reach) { const m = paintHeat([bookNow()], lo, hi, z.h, O.look); g.drawImage(sheet, 0, 0, 1, m.rows, seam, m.y(Y), reach - seam, m.h * z.h); }
    if (O.breaks) { const xs = []; for (let t = fullStart(t0) + DAY; t < t1; t = fullStart(t + DAY / 2) + DAY) xs.push(X(t)); upright(g, xs, ph, C.breaks, O.breaksW, O.breaksD); } watermark(g, pw, ph);
    if (O.flowGrid) {
      if (O.look === 'atas' && z.h >= 7) for (let p = lo; p <= hi; p++) rect(g, C.line, .3, 0, Math.round(Y(p - .5)), pw, 1);
      else if (O.look === 'mine' || O.look === 'deep') { g.globalAlpha = .4; gridLines(g, Y, lo, hi, z.h, pw, true); g.globalAlpha = 1; }
      if (O.look === 'bookmap') { const every = timeStep(z.w); g.globalAlpha = .45; for (let t = Math.ceil(t0 / every) * every; t < end; t += every) seg(g, C.line, [[X(t), 0], [X(t), ph]], 1, [2, 4]); g.globalAlpha = 1; }
    }
    if (within) flowPane(g, ph - band * .8, band * .8, pw, ax, W, t0, Math.min(t1, nowMs()), X, z.w);
    let names = null; if (O.flowLevels) { if (O.lvVwap) flowVwap(g, X, Y, t0, Math.min(t1, nowMs()), pw, z.w); names = drawLevels(g, keyLevels(true), Y, pw, ph, false); }
    if (O.best !== 'none') bestLines(g, cols, first, ms, X, Y, now, pw, z.w, fresh);
    for (const b of dots) { b.x = X(b.t); b.y = Y(b.p); if (b.p >= lo - 2 && b.p <= hi + 2 && b.x > -30) drawBubble(g, b, b.x, b.y); }
    spot('dots', 0, (x, y) => dots.some(b => Math.hypot(b.x - x, b.y - y) <= Math.max(4, b.r))); if (O.best !== 'none') spot('best', 1, (x, y) => { const s = x >= now ? D : cols[Math.floor((end + (x - edge) / z.w * 1000) / ms) - first]; return !!s && [s.bid, s.ask].some(p => p !== null && p !== undefined && Math.abs(Y(p) - y) < 5); });
    if (O.extend && live && now < pw) { g.globalAlpha = .6; seg(g, C.line, [[Math.round(now) + .5, 0], [Math.round(now) + .5, ph]]); g.globalAlpha = 1; }
    const taken = [], marks = O.marks ? placeEvents(g, X, Y, t0, Math.min(t1, nowMs()), pw, ph, taken) : []; drawSplits(g, X, Y, t0, pw, taken);
    if (O.absorb) held = drawAbsorbed(g, e => [X(e.t), Y(e.p)], Y, t0, Math.min(t1, nowMs()), pw, ph, taken, X); event = drawEvents(g, marks, X); spot('marks', 0, (x, y) => marks.some(m => x >= m.l - 1 && x <= m.l + m.w + 1 && Math.abs(y - m.y) <= m.h / 2 + 1)); names?.(taken);
    { const least = Math.max(leastOf('orders'), strength()[0], 1); spot('orders', 5, (x, y) => { const p = Math.round(S.mid + (ph / 2 - y) / z.h), t = end + (x - edge) / z.w * 1000, s = x > pw || y > ph ? null : t > D.ms ? fresh && bookNow() : cols[Math.floor(t / ms) - first]; return !!s?.v && Math.abs(s.v[p - s.lo] || 0) >= least; }); }
    hit = drawNews(g, X, pw, ph);
    S.geo = {pw, ph, ax, X, T:x => end + (x - edge) / z.w * 1000, Y, P:y => S.mid + (ph / 2 - y) / z.h, h:z.h, w:S.frame.kind === 'time' ? S.frame.n / 1000 * z.w : 0};
    drawDrawings(g); drawShared(g); let high, low; if (O.hlTag || O.hlLine) { high = -Infinity; low = Infinity; for (let k = seek(S.trades, t0); k < S.trades.length && S.trades[k][0] <= t1; k++) { const p = S.trades[k][1]; if (p > high) high = p; if (p < low) low = p; } } priceMarks(g, Y, pw, ph, high, low);
  });
  if (wideW) waitingColumn(g, side + wideT, wideW, Y, lo, hi, z.h, ph);     // the two columns face each other
  if (wideT) tradedColumn(g, side, wideT, t0, Math.min(t1, nowMs()), Y, lo, hi, z.h, ph);
  spot('orders', 6, (x, y) => y < ph && x > pw && (x < ax || x > ax + AXIS)); if (volH) spot('best', 6, (x, y) => y >= ph && y < ph + volH); if (cvdH) spot('cvd', 6, (x, y) => y >= ph + volH && y < ph + volH + cvdH); if (within) spot('best', 5.5, (x, y) => x < pw && y > ph - band * .8 && y < ph);
  if (volH) S.panes.push({id:'best', y:ph, h:volH}); if (cvdH) S.panes.push({id:'cvd', y:ph + volH, h:cvdH});
  if (volH) flowPane(g, ph, volH, pw, ax, W, t0, Math.min(t1, nowMs()), X, z.w);
  if (cvdH) { const pts = [], stop = Math.min(t1, nowMs()), left = Math.max(t0, S.trades[0]?.[0] ?? t0); for (let x = Math.max(0, X(left)); ; x += 2) { const t = Math.min(stop, end + (x - edge) / z.w * 1000), s = countFrom(t, t0); pts.push([Math.min(x, X(stop)), deltaTo(t + 1) - deltaTo(s), s]); if (t >= stop) break; } cvdPane(g, pts, ph + volH, cvdH, pw, ax, W, live && current(), splitLines(X, t0)); }
  seg(g, C.edge, [[0, ph + .5], [W, ph + .5]]); priceScale(g, Y, lo, hi, z.h, ax, ph, ph);
  const te = timeStep(z.w); font(g, O.axisNum); for (let t = Math.ceil(t0 / te) * te; t < t1; t += te) if (X(t) > 30 && X(t) < pw - 25) text(g, clock(t, te < 6e4), X(t), H - TIME / 2, C.dim, 'center');
  drawFilter();
  const m = S.mouse;
  if (m && (m.x < ax || m.x >= ax + AXIS) && m.y < ph) {
    const p = Math.round(S.mid + (ph / 2 - m.y) / z.h), t = end + (m.x - edge) / z.w * 1000, b = [...dots].reverse().find(q => Math.hypot(q.x - m.x, q.y - m.y) <= Math.max(5, q.r));
    const mx = heldAt === null ? m.x : X(heldAt), over = mx >= 0 && mx < pw; crossLines(g, over ? mx : null, m.y, ax, H - TIME); if (!outer) styled(g, C.cross, [[ax + AXIS, Math.round(m.y) + .5], [W, Math.round(m.y) + .5]], O.crossW, O.crossD); crossLabels(g, over ? mx : null, m.y, W, H, ax, p, over ? heldAt ?? t : null, true); if (m.x >= pw) return legend(g, [], pw);
    const s = t > D.ms ? current() && bookNow() : cols[Math.floor(t / ms) - first], q = s?.v?.[p - s.lo];
    legend(g, [[`${fmt(p)}`, C.text], q ? [`${Math.abs(q)} waiting to ${q < 0 ? 'buy' : 'sell'}`, q < 0 ? C.bestBid : C.bestAsk] : s?.v ? 'nothing waiting' : 'not recorded'], pw, hit ? newsLine(hit) : event || held ? event || held : b ? [`${short(b.n)} traded`, `${short(b.buy)} bought, ${short(b.sell)} sold`, `around ${fmt(Math.round(b.p))}`, clock(b.t0, true) + (b.t1 - b.t0 > 1000 ? '–' + clock(b.t1, true) : '')] : null);
  } else legend(g, [], pw);
}
/* VWAP as it was at each moment, and from now on where it is. It starts again at 18:00 New York time. */
function flowVwap(g, X, Y, t0, stop, pw, pxSec) {
  const from = Math.max(t0, D.trades[0]?.[0] ?? stop), step = 3 / pxSec * 1000; if (from >= stop) return; let part = [], day = fullDay(from); const parts = [part];
  for (let t = from; ; t = Math.min(stop, t + step)) { const d = fullDay(t), v = vwapAt(t); if (d !== day) { day = d; parts.push(part = []); } if (v !== null) part.push([X(t), Y(v)]); if (t >= stop) break; }
  for (const p of parts) if (p.length > 1) { seg(g, C.vwap, p, 1.6); spot('levels', 1, (x, y) => onPath(p, x, y)); } const e = part[part.length - 1]; if (e && e[0] < pw) seg(g, C.vwap, [e, [pw, e[1]]], 1.2, [7, 4]);
}
const timeStep = pxSec => ([5, 10, 15, 30, 60, 120, 300, 600, 1800].find(n => n * pxSec >= 90) || 3600) * 1000;
function bestLines(g, cols, first, ms, X, Y, now, pw, pxSec, fresh) {
  if (O.best === 'filled') {
    /* One unbroken line, asks on top and a bid edge below. A slice shows every price it touched and always reaches back to
       where the last one ended, so a jump is a solid piece and never a hole. Only time without data stays empty. */
    const h = Y(0) - Y(1), t = Math.max(2.4, Math.min(5, h)) / 2, w = ms / 1000 * pxSec, wide = Math.max(0, (3 - w) / 2), bids = new Path2D(), asks = new Path2D(), between = new Path2D(), apart = new Path2D();
    const put = (x, e, [b0, b1, a0, a1], spread) => {
      bids.rect(x, Y(b1) - t, e - x, (b1 - b0) * h + 2.8 * t); asks.rect(x, Y(a1) - t, e - x, (a1 - a0) * h + 2 * t);
      const y = Y(a0) + t - .5, gap = Y(b0) - t + .5 - y; if (gap > 0) (spread <= 4 ? between : apart).rect(x, y, e - x, gap);       // the spread belongs to the line too, only a lasting wide one is faint
    };
    const reach = (r, bid, ask) => bid === null || ask === null ? r : [Math.min(r[0], bid), Math.max(r[1], bid), Math.min(r[2], ask), Math.max(r[3], ask)];
    const far = s => s && s.bid !== null && s.ask !== null ? s.ask - s.bid : 0; let was = null;
    cols.forEach((s, i) => { const x = X((first + i) * ms); if (!s?.v || !s.seen) { was = null; return; } if (x >= now) return; put(was ? x - wide : x, Math.min(now, x + w + wide + .4), was ? reach(s.seen, was.bid, was.ask) : s.seen, was ? Math.min(far(s), far(was)) : far(s)); was = s; });
    if (fresh && was && was.bid !== null && was.ask !== null && D.bid !== null && D.ask !== null && (D.bid !== was.bid || D.ask !== was.ask)) put(now - 3, now, reach([D.bid, D.bid, D.ask, D.ask], was.bid, was.ask), D.ask - D.bid);
    g.fillStyle = C.bestBid; g.fill(bids); g.fillStyle = C.bestAsk; g.globalAlpha = .2; g.fill(apart); g.globalAlpha = 1; g.fill(between); g.fill(asks);
    if (O.extend && fresh && now < pw) for (const [p, col] of [[D.bid, C.bestBid], [D.ask, C.bestAsk]]) if (p !== null) seg(g, col, [[now, Y(p)], [pw, Y(p)]], 1.5, [5, 4]);
    return;
  }
  const join = O.best === 'smooth' ? Math.max(1, Math.round(7 / (ms / 1000 * pxSec))) : 1;
  for (const [k, col] of [['bid', C.bestBid], ['ask', C.bestAsk]]) {
    g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); let prev = null;
    if (join === 1) cols.forEach((s, i) => { if (!s?.v || s[k] === null) { prev = null; return; } const x = X((first + i) * ms), y = Y(s[k]); if (prev === null) g.moveTo(x, y); else { g.lineTo(x, prev); if (y !== prev) g.lineTo(x, y); } prev = y; g.lineTo(Math.min(now, X((first + i + 1) * ms)), y); });
    else for (let i = -(((first % join) + join) % join); i < cols.length; i += join) { let sum = 0, n = 0; for (let j = Math.max(0, i); j < Math.min(cols.length, i + join); j++) if (cols[j]?.v && cols[j][k] !== null) { sum += cols[j][k]; n++; } if (!n) { prev = null; continue; } const x = Math.min(now, X((first + i + join / 2) * ms)), y = Y(sum / n); prev === null ? g.moveTo(x, y) : g.lineTo(x, y); prev = y; }
    if (fresh && prev !== null && D[k] !== null) { if (join === 1 && Y(D[k]) !== prev) g.lineTo(now, prev); g.lineTo(now, Y(D[k])); }
    g.stroke(); g.lineWidth = 1; if (O.extend && fresh && D[k] !== null && now < pw) seg(g, col, [[now, Y(D[k])], [pw, Y(D[k])]], 1.5, [5, 4]);
  }
}
const rowsAt = h => h >= 12 ? 1 : nice(12 / h);
/* Orders waiting right now, one bar per price row. When rows are too thin to read, neighbours are added up.
   With a minimum you chose, the numbers and bright bars count only the orders that pass it; the rest stays faint.
   Bars start on the right, facing the traded ones. */
function waitingColumn(g, x, w, Y, lo, hi, h, ph) {
  const grp = rowsAt(h), sum = new Map(), least = leastOf('orders');
  if (current()) for (const [p, s] of D.depth) if (p >= lo - grp && p <= hi + grp) { const q = Math.floor(p / grp), r = sum.get(q) || [0, 0, 0, 0], n = Math.abs(s), k = s < 0 ? 0 : 1; r[k] += n; if (n >= least) r[k + 2] += n; sum.set(q, r); }
  // one huge order must not flatten the rest: the longest bar is a bit above the largest usual size
  const sizes = [...sum.values()].map(r => r[0] + r[1]).sort((m, n) => m - n), max = Math.max(1, Math.min(sizes[sizes.length - 1] || 1, (sizes[Math.floor(sizes.length * .92)] || 1) * 1.4));
  rect(g, C.bg, 1, x, 0, w, ph);
  clip(g, x, 0, w, ph, () => { font(g, 11); for (const [q, r] of sum) { const fit = Math.min(1, max / (r[0] + r[1])), b = r[0] * fit, a = r[1] * fit, y = Y((q + 1) * grp - .5), rh = Math.max(1, h * grp - (h * grp > 6 ? 1 : 0)), k = (w - 6) / max, b2 = r[2] * fit, a2 = r[3] * fit, n = r[2] + r[3], bar = (col, op, from, size) => rect(g, col, op, x + w - (from + size) * k, y, size * k, rh); if (least) { bar(C.bookBid, .22, 0, b); bar(C.bookAsk, .22, b, a); } bar(C.bookBid, .9, 0, b2); bar(C.bookAsk, .9, b2, a2); if (n) text(g, short(n), x + w - 5, y + rh / 2 + .5, C.text, 'right'); } });
}
/* What traded at each price during the time on screen: sold on the left, bought on the right. */
function tradedColumn(g, x, w, t0, t1, Y, lo, hi, h, ph) {
  const grp = rowsAt(h), sum = new Map(); let max = 1;
  for (let k = seek(S.trades, t0); k < S.trades.length && S.trades[k][0] <= t1; k++) { const [, p, n, side] = S.trades[k], q = Math.floor(p / grp); let r = sum.get(q); if (!r) sum.set(q, r = [0, 0, 0]); r[side < 0 ? 0 : side > 0 ? 1 : 2] += n; max = Math.max(max, r[0] + r[1] + r[2]); }
  rect(g, C.bg, 1, x, 0, w, ph);
  clip(g, x, 0, w, ph, () => { font(g, 11); for (const [q, [s, b, u]] of sum) { if ((q + 1) * grp < lo || q * grp > hi) continue; const y = Y((q + 1) * grp - .5), rh = Math.max(1, h * grp - (h * grp > 6 ? 1 : 0)), k = (w - 6) / max; rect(g, C.dotSell, .7, x + 3, y, s * k, rh); rect(g, C.dotBuy, .7, x + 3 + s * k, y, b * k, rh); if (u) rect(g, C.dim, .5, x + 3 + (s + b) * k, y, u * k, rh); text(g, short(s + b + u), x + 7, y + rh / 2 + .5); } });
}
function flowPane(g, y0, h, pw, ax, W, t0, t1, X, pxSec) {
  const slot = LENGTHS.find(n => n / 1000 * pxSec >= (O.pane === 'net' || O.pane === 'solid' ? 14 : 6)) || 3e5, vols = new Map(); let max = 1;
  if (!O.paneIn) rect(g, C.bg, 1, 0, y0, W, h);
  const from = Math.floor(t0 / slot) * slot; for (let k = seek(S.trades, from); k < S.trades.length && S.trades[k][0] <= t1; k++) { const [ms, , n, side] = S.trades[k], t = Math.floor(ms / slot) * slot; let v = vols.get(t); if (!v) vols.set(t, v = [0, 0, 0]); v[side > 0 ? 0 : side < 0 ? 1 : 2] += n; }
  const w = Math.max(1, slot / 1000 * pxSec - 1); font(g, 11);
  vols.forEach(v => max = Math.max(max, O.pane === 'split' ? Math.max(v[0], v[1]) : v[0] + v[1] + v[2]));
  clip(g, 0, y0, pw, h, () => vols.forEach(([b, s, u], t) => {
    const x = X(t), k = (O.pane === 'split' ? h / 2 - 5 : h - 8) / max, base = y0 + h;
    if (O.pane === 'split') { rect(g, C.volUp, .85, x, y0 + h / 2 - b * k, w, b * k); rect(g, C.volDown, .85, x, y0 + h / 2, w, s * k); }
    else if (O.pane === 'stack') { rect(g, C.volDown, .9, x, base - s * k, w, s * k); rect(g, C.volUp, .9, x, base - (s + b) * k, w, b * k); if (u) rect(g, C.dim, .6, x, base - (s + b + u) * k, w, u * k); }
    else if (O.pane === 'solid') { const n = (b + s + u) * k; rect(g, b >= s ? C.volUp : C.volDown, O.paneIn ? 1 : .88, x, base - n, w, n); }
    else { const q = b + s ? (b - s) / (b + s) : 0, n = (b + s + u) * k; rect(g, q >= 0 ? mix(C.dotMix, C.volUp, Math.min(1, q * 1.6)) : mix(C.dotMix, C.volDown, Math.min(1, -q * 1.6)), .92, x, base - n, w, n); }
  }));
  if (O.paneIn) { const s = `Volume ${short(max)} max`; rect(g, C.bg, .75, 3, y0 - 12, g.measureText(s).width + 8, 16); return text(g, s, 7, y0 - 4, C.dim); } const one = O.pane === 'net' || O.pane === 'solid';
  text(g, one ? 'Volume' : 'Bought', ax + 6, y0 + 14, one ? C.dim : C.volUp); text(g, one ? short(max) + ' max' : 'Sold', ax + 6, y0 + 29, one ? C.text : C.volDown);
}
