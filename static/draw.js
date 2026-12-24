'use strict';
const FONT = '"Plex Condensed","Segoe UI",system-ui,sans-serif', AXIS = 74, TIME = 24;
const fmt = p => (p * S.tick).toFixed(S.tick === .1 ? 1 : 2);
const two = n => String(n).padStart(2, '0');
/* Every time on screen is in the time zone chosen at the bottom right. */
const zoneCache = new Map(), zoneFmt = {};
function zoneShift(ms) {
  if (G.zone === 'local') return -new Date(ms).getTimezoneOffset() * 6e4; const h = Math.floor(ms / 9e5), key = G.zone + h; let o = zoneCache.get(key);
  if (o === undefined) { const f = zoneFmt[G.zone] ||= new Intl.DateTimeFormat('en-US', {timeZone:G.zone, hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric'}), p = {}; f.formatToParts(h * 9e5).forEach(x => p[x.type] = +x.value); if (zoneCache.size > 2e4) zoneCache.clear(); zoneCache.set(key, o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 9e5); }
  return o;
}
const inZone = ms => new Date(ms + zoneShift(ms)), dateText = (ms, o) => inZone(ms).toLocaleDateString([], {timeZone:'UTC', ...o});
const clock = (ms, sec) => { const d = inZone(ms); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${sec ? ':' + two(d.getUTCSeconds()) : ''}`; };
const dayName = ms => dateText(ms, {day:'numeric', month:'short'});
const short = n => { const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : a >= 1e4 ? (n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k' : String(Math.round(n)); };
const signed = n => (n > 0 ? '+' : '') + short(n);
const tint = (side, up, down) => side > 0 ? C[up] : side < 0 ? C[down] : C.dim;
const nowMs = () => Math.max(D.ms, S.last ? S.last[0] : 0);

function fit(cv) {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height); g.textBaseline = 'middle';
  return [g, r.width, r.height];
}
const font = (g, px, w = 400) => g.font = `${w} ${px * G.theme.scale}px ${FONT}`;
function rect(g, color, a, x, y, w, h) { g.globalAlpha = a; g.fillStyle = color; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
function text(g, s, x, y, color = C.text, align = 'left') { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); }
function seg(g, color, pts, width = 1, dash = []) { g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); g.lineWidth = 1; }
function clip(g, x, y, w, h, f) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); }
function note(g, s, W, H) { font(g, 14); text(g, s, W / 2, H / 2, C.dim, 'center'); }
function tag(g, p, x, y, bg) { rect(g, bg, 1, x, y - 9, AXIS, 18); font(g, 12, 600); text(g, fmt(p), x + 8, y, ink(bg)); }
/* The line at the top left: which market and bars this is, and the numbers under the pointer. Each part is a text or [text, color].
   Drops details from the end when the chart is narrow. "More" is a second line, for a mark you point at. */
function legend(g, parts, w, more) {
  font(g, 13, 600); const name = `${D.contract || D.root}  ${O.view === 'bars' ? O.frame : VIEWS[O.view]}`, gap = 12, room = w - 60; let x = 12; const wide = g.measureText(name).width; parts = parts.map(p => [p].flat());
  font(g, 12.5); const ws = parts.map(([s]) => g.measureText(s).width); while (parts.length && wide + ws.reduce((a, b) => a + b + gap, 0) > room) { parts.pop(); ws.pop(); }
  rect(g, C.bg, .82, 6, 5, 12 + wide + ws.reduce((a, b) => a + b + gap, 0), 22); font(g, 13, 600); text(g, name, x, 16.5); x += wide + gap; font(g, 12.5); parts.forEach(([s, col], i) => { text(g, s, x, 16.5, col || C.dim); x += ws[i] + gap; });
  if (more) { const s = more.join('   '); font(g, 12.5); rect(g, C.bg, .92, 6, 29, g.measureText(s).width + 14, 22); text(g, s, 12, 40.5); }
}
const crossLines = (g, x, y, w, h) => { const c = .5; g.globalAlpha = .75; if (x !== null) seg(g, C.cross, [[Math.round(x) + c, 0], [Math.round(x) + c, h]], 1, [4, 4]); if (y !== null) seg(g, C.cross, [[0, Math.round(y) + c], [w, Math.round(y) + c]], 1, [4, 4]); g.globalAlpha = 1; };
/* The vertical line of the crosshair can be locked to a moment, from the right-click menu. */
let heldAt = null; const heldX = x => heldAt === null || !S.geo.X ? x : S.geo.X(heldAt);
/* The pointer's price and time, each centered on its line, on the scales. */
function crossLabels(g, x, y, W, H, ax, p, ms, extra) {
  if (y !== null) tag(g, p, ax, y, C.crossTag); if (ms === null || x === null) return;
  const d = inZone(ms), s = `${dateText(ms, {weekday:'short', day:'numeric', month:'short'})} '${two(d.getUTCFullYear() % 100)}  ${clock(ms, extra)}`; font(g, 12, 600); const w = g.measureText(s).width + 16, l = clamp(x - w / 2, 0, W - w); rect(g, C.crossTag, 1, l, H - TIME + 2, w, TIME - 4); text(g, s, l + w / 2, H - TIME / 2 + .5, ink(C.crossTag), 'center');
}
function gridLines(g, Y, lo, hi, h, w) { if (!O.grid) return; const every = nice(44 / h); for (let p = Math.ceil(lo / every) * every; p <= hi; p += every) seg(g, C.line, [[0, Y(p)], [w, Y(p)]]); }
function priceAxis(g, Y, lo, hi, h, w, H0, last = -99, below = 15) {
  const every = nice(44 / h); font(g, 11);
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every) if (Y(p) > 8 && Y(p) < H0 - 6 && (Y(p) < last - 15 || Y(p) > last + below)) text(g, fmt(p), w + 8, Y(p), C.dim);
  return every;
}

/* ---- shared overlays ---- */
/* Circles first; the numbers are returned as a function, so that they can be written on top of everything else. */
function drawBigs(g, xAt, Y, from, to, foot, taken) {
  const hollow = foot || O.bigLook === 'ring'; let list = [], left = Infinity, right = -Infinity; const size = b => Math.min(30, 4 + Math.sqrt(b.size) * .95) * O.bigScale;
  for (let k = lowerBig(from); k < S.bigs.length && S.bigs[k].t <= to; k++) { const side = S.bigs[k].side; if (O.bigSide === 'buy' && side <= 0 || O.bigSide === 'sell' && side >= 0 || !shown(S.bigs[k].t)) continue; const x = xAt(S.bigs[k].t); if (x !== null) { list.push([S.bigs[k], x]); left = Math.min(left, x); right = Math.max(right, x); } }
  const room = Math.max(3, Math.round((right - left) / 30));    // when squeezed, keep the largest that fit
  if (list.length > room) list = list.sort((a, b) => b[0].size - a[0].size).slice(0, room);
  list.sort((a, b) => a[0].size - b[0].size);
  for (const [b, x] of list) {
    const r = size(b), y = Y(b.p);
    g.beginPath(); g.arc(x, y, r, 0, 7);
    if (!hollow) { g.globalAlpha = O.bigLook === 'soft' ? .38 : .8; g.fillStyle = tint(b.side, 'bigBuy', 'bigSell'); g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = hollow || O.bigLook === 'soft' ? tint(b.side, 'bigBuy', 'bigSell') : C.bg; g.lineWidth = hollow ? 2 : 1.5; g.stroke(); g.lineWidth = 1;
  }
  const numbers = []; if (O.bigText && !(foot && hollow)) for (const [b, x] of list.reverse()) {        // the largest first; a number that would sit on another one is left out
    const r = size(b), y = Y(b.p), q = {x:x - 10, y:y - 7, w:20, h:14}; if (r < 10 || covers(taken, q)) continue; taken.push(q); numbers.push([b, x, y]);
  }
  return () => { font(g, 11, 600); for (const [b, x, y] of numbers) { const col = hollow ? C.bg : mix(C.bg, tint(b.side, 'bigBuy', 'bigSell'), O.bigLook === 'soft' ? .42 : .8), w = g.measureText(b.size).width; rect(g, col, 1, x - w / 2 - 1, y - 5, w + 2, 10); text(g, b.size, x, y + .5, ink(col), 'center'); } };
}
/* Key levels. The lines are drawn right away; the names are returned as a function, so that they can go on top of everything
   else. Names that would sit on each other share one text, and step aside for marks that are already there.
   The next level above and below the screen is named at the edge, with how far away it is. */
function drawLevels(g, list, Y, pw, ph, right) {
  list = list.map(([group, name, p]) => ({name, p, y:Y(p), col:group === 'lvVwap' ? C.vwap : C.levels})).sort((a, b) => b.p - a.p); let last = null; const names = [];
  for (const l of list) {
    if (l.y < 0 || l.y > ph) continue; if (l.name !== 'VWAP') seg(g, l.col, [[0, l.y], [pw, l.y]], 1, [7, 4]);
    if (last && l.y - last.y < 14 * G.theme.scale) last.name += ', ' + (l.name === 'VWAP' ? l.name : l.name[0].toLowerCase() + l.name.slice(1)); else names.push(last = {...l});
  }
  return taken => {
    font(g, 11, 600); const up = list.filter(l => l.y < 0).pop(), down = list.find(l => l.y > ph), far = l => `${l.name} ${fmt(Math.round(l.p))}, ${fmt(Math.abs(Math.round(l.p) - S.last[1]))}`;
    const say = (s, ys, col) => {
      const w = g.measureText(s).width + 6; let at = null;
      for (const x of right ? [pw - w - 3] : [3, w + 14, pw * .5]) for (const y of ys) { const q = {x, y:y - 7, w, h:14}; if (!at && y > 6 && y < ph - 6 && !covers(taken, q)) at = q; }
      if (!at) return; taken.push(at); rect(g, C.bg, .9, at.x, at.y, w, 14); text(g, s, at.x + 3, at.y + 7.5, col);
    };
    if (O.lvNext && S.last) { if (up) say(far(up) + ' above', [11], up.col); if (down) say(far(down) + ' below', [ph - 11], down.col); }
    for (const l of names) say(l.name, [l.y - 9, l.y + 10], l.col);
  };
}
const lowerBig = ms => { let a = 0, b = S.bigs.length; while (a < b) { const m = a + b >> 1; S.bigs[m].t < ms ? a = m + 1 : b = m; } return a; };
const RANK = {High:3, Medium:2, Low:1};
const newsShown = () => S.news.filter(e => (G.country === 'All' || e.country === G.country || e.mine) && (e.mine || (RANK[e.impact] || 0) >= RANK[G.impact]));
function drawNews(g, xAt, w, h) {
  if (!O.news) return null;
  let hit = null;
  for (const e of newsShown()) {
    const x = xAt(e.t); if (x === null || x < 0 || x > w) continue;
    const col = e.impact === 'High' ? C.newsHigh : C.newsOther;
    seg(g, col, [[x, 0], [x, h]], 1, [5, 4]); g.fillStyle = col; g.beginPath(); g.moveTo(x - 6, h); g.lineTo(x + 6, h); g.lineTo(x, h - 9); g.fill();
    if (S.mouse && Math.abs(S.mouse.x - x) < 6) hit = e;
  }
  return hit;
}
const newsLine = e => [`${clock(e.t)}  ${e.country} ${e.title}`, e.actual && `Actual ${e.actual}`, e.forecast && `Forecast ${e.forecast}`, e.previous && `Previous ${e.previous}`].filter(Boolean);

/* ---- chart: candles that open into a footprint ---- */
function drawBars() {
  const [g, W, H] = fit(S.cv), z = S.z.bars, bars = S.bars;
  if (!bars.length) return note(g, 'Waiting for trades…', W, H);
  settle();
  const below = S.inds.filter(x => x.on && x.out && x.out.pane === 'below');
  const panes = [O.volume && 'volume', O.delta && 'delta', O.cvd && 'cvd', O.stats && 'stats', ...below].filter(Boolean);
  const each = panes.length ? Math.min(92, (H - TIME) * .5 / panes.length) : 0, pw = W - AXIS, ph = H - TIME - each * panes.length, lastI = bars.length - 1; S.pw = pw;
  if (S.refit) {
    S.refit = false; z.w = 11; S.off = 8;
  }
  S.off = clamp(S.off, 2 - lastI, Math.max(0, pw / z.w - 2)); const X = i => pw - (lastI - i + 1 + S.off) * z.w;
  const from = clamp(Math.floor(lastI + 1 + S.off - pw / z.w), 0, lastI), to = clamp(Math.ceil(lastI + S.off), from, lastI);
  if (S.auto || S.mid === null) {                  // the price scale fits the bars on screen, until you move it yourself
    let a = Infinity, b = -Infinity; for (let i = from; i <= to; i++) { a = Math.min(a, bars[i].l); b = Math.max(b, bars[i].h); } z.h = clamp(ph * .84 / (b - a + 1), .002, 40); S.mid = (a + b) / 2;
  }
  S.plotMid = ph / 2; const half = ph / 2 / z.h;
  const Y = p => ph / 2 - (p - S.mid) * z.h, lo = Math.floor(S.mid - half) - 1, hi = Math.ceil(S.mid + half) + 1, timed = S.frame.kind === 'time';
  const xAt = ms => {                             // any moment, also inside a bar or just ahead of the last one
    let a = from, b = to + 1; while (a < b) { const m = a + b >> 1; bars[m].t <= ms ? a = m + 1 : b = m; }
    const i = a - 1; if (i < from) return null;
    const len = timed ? S.frame.n : (i < lastI ? bars[i + 1].t : Math.max(nowMs(), bars[i].t + 1)) - bars[i].t, f = (ms - bars[i].t) / (len || 1);
    return X(i) + (i === lastI && timed ? f : Math.min(1, f)) * z.w;
  };
  const foot0 = O.footprint && z.w >= 58, grp = foot0 && !O.rows ? nice((O.footSize + 3) / z.h) : S.group, rowPx = z.h * grp, foot = foot0 && rowPx >= 11, t0 = bars[from].t, t1 = to === lastI ? Infinity : bars[to].end;
  let hit = null, held = null;
  clip(g, 0, 0, pw, ph, () => {
    if (O.heat) heatBehindBars(g, t0, Math.min(t1, D.ms), pw, xAt, Y, lo, hi);
    if (O.heat) g.globalAlpha = .4; gridLines(g, Y, lo, hi, z.h, pw); g.globalAlpha = 1;
    if (O.profile) drawProfile(g, O.profFrom === 'day' ? dayStart(to) : from, to, Y, z.h, pw);
    if (O.singles) for (const s of openSingles(tpoGroup())) {
      if (s.end && s.end < t0) continue;
      const a = xAt(Math.max(s.from, t0)), b = s.end ? xAt(s.end) : pw; if (a !== null) rect(g, C.singles, .16, a, Y(s.hi + .5), Math.max(2, (b ?? pw) - a), (s.hi - s.lo + 1) * z.h);
    }
    for (const q of S.zones) {
      if (!(q.kind === 'stack' ? O.stacked : O.unfinished) || q.i > to || q.end !== null && q.end < from) continue;
      const a = X(q.i) + z.w, b = q.end === null ? pw : X(q.end) + z.w / 2;
      if (q.kind === 'stack') rect(g, tint(q.side, 'stackBuy', 'stackSell'), .17, a, Y(q.hi + .5), Math.max(1, b - a), (q.hi - q.lo + 1) * z.h);
      else seg(g, C.open, [[a, Y(q.lo)], [b, Y(q.lo)]], 1, [2, 3]);
    }
    const levelNames = O.levels && drawLevels(g, keyLevels(false), Y, pw, ph, true);
    const cw = foot ? 5 : Math.max(1, Math.min(z.w * .66, 26));
    for (let i = from; i <= to; i++) {
      const b = bars[i], x = X(i), cx = foot ? x + 6 : x + z.w / 2; drawCandle(g, b, cx, cw, Y);
      if (foot && !b.mins) drawFoot(g, b, flowOf(b, i, grp), x, z.w, Y, rowPx, lo, hi, grp);
    }
    if (O.style === 'line') seg(g, C.closeLine, Array.from({length:to - from + 1}, (_, k) => [X(from + k) + (foot ? 6 : z.w / 2), Y(bars[from + k].c)]), 1.7);
    if (O.vwap) drawVwap(g, from, to, i => X(i) + z.w / 2, Y);
    const taken = [], numbers = O.big && drawBigs(g, xAt, Y, t0, t1, foot, taken); drawSplits(g, ms => { const i = Math.floor(barAt(ms)); return i < from || i > to ? null : X(i) + (foot ? 6 : z.w / 2); }, Y, t0, pw, taken);
    if (O.absorb) held = drawAbsorbed(g, e => { const i = Math.floor(barAt(e.t)), b = bars[i]; return !b || i < from || i > to || !shown(e.t) ? null : [X(i) + (foot ? 6 : z.w / 2), e.side > 0 ? Math.max(Y(e.p), Y(b.l)) : Math.min(Y(e.p), Y(b.h)), i]; }, Y, t0, t1, pw, ph, taken); if (numbers) numbers();
    for (const x of S.inds) if (x.on && x.out) { if (x.out.pane === 'chart') plotSeries(g, x, from, to, X, z.w, v => Y(v / S.tick)); drawMarks(g, x.out, from, to, i => X(i) + z.w / 2, Y); }
    if (levelNames) levelNames(taken);
    hit = drawNews(g, xAt, pw, ph);
    S.geo = {pw, ph, X:ms => X(barAt(ms)), T:x => momentAt((x - X(0)) / z.w), Y, P:y => S.mid + (ph / 2 - y) / z.h, h:z.h, w:z.w};
    drawDrawings(g); drawShared(g);
  });
  priceAxis(g, Y, lo, hi, z.h, pw, ph, Y(S.last[1]), O.countdown && timed ? 31 : 15);
  panes.forEach((p, k) => drawPane(g, p, ph + k * each, each, from, to, X, z.w, pw, W));
  font(g, 11); let lastDay = null, lx = -99;
  for (let i = from; i <= to; i++) {
    const x = X(i) + z.w / 2, d = dayName(bars[i].t), step = Math.max(1, Math.ceil(76 / z.w)); if (i % step || x < 24 || x - lx < 60) continue;
    text(g, d !== lastDay && lastDay !== null ? d : clock(bars[i].t, !timed || S.frame.n < 6e4), x, H - TIME / 2, d !== lastDay && lastDay !== null ? C.text : C.dim, 'center'); lastDay = d; lx = x;
  }
  const ly = Y(S.last[1]); if (ly > 0 && ly < ph) {
    seg(g, C.dim, [[0, ly], [pw, ly]], 1, [2, 4]); lastTag(g, pw, ly);
    const left = timed && S.frame.n > 1000 ? bars[lastI].t + S.frame.n - nowMs() : 0;
    if (O.countdown && left > 0) { const s = Math.ceil(left / 1000), t = s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; rect(g, C.bg, 1, pw, ly + 9, AXIS, 16); font(g, 11); text(g, t, pw + 8, ly + 17, C.dim); }
  }
  const m = S.mouse;
  if (m && m.x < pw && m.y < H - TIME) {
    const mx = heldX(m.x); crossLines(g, mx, m.y < ph ? m.y : null, pw, H - TIME);
    const i = Math.floor((mx - X(0)) / z.w), b = bars[i]; crossLabels(g, mx < 0 || mx > pw ? null : mx, m.y < ph ? m.y : null, W, H, pw, Math.round(S.mid + (ph / 2 - m.y) / z.h), b ? b.t : timed ? momentAt(i) : null, !timed || S.frame.n < 6e4);
    barLegend(g, b || bars[lastI], pw, hit ? newsLine(hit) : held);
  } else barLegend(g, bars[lastI], pw);
}
function barLegend(g, b, w, more) {
  const col = b.c >= b.o ? C.upWick : C.downWick, v = (k, p) => [`${k} ${fmt(p)}`, col]; legend(g, [v('O', b.o), v('H', b.h), v('L', b.l), v('C', b.c), [`Vol ${short(b.v)}`, C.text], b.known ? [`Delta ${signed(b.d)}`, tint(b.d, 'deltaUp', 'deltaDown')] : ['Delta not available']], w, more);
}
/* The last price on the scale, with the name of the market in front of it. */
function lastTag(g, x, y) {
  const col = S.last[3] >= 0 ? C.tagUp : C.tagDown; tag(g, S.last[1], x, y, col); if (!O.nameTag) return; font(g, 12, 600); const w = g.measureText(D.root).width + 12; rect(g, col, 1, x - w - 1, y - 9, w, 18); text(g, D.root, x - w / 2 - 1, y, ink(col), 'center');
}
function drawCandle(g, b, cx, cw, Y) {
  if (O.style === 'line') return;
  const up = O.colorBy === 'delta' && b.known ? b.d >= 0 : b.c >= b.o, k = up ? 'up' : 'down', top = Math.min(Y(b.o), Y(b.c)), h = Math.max(1.5, Math.abs(Y(b.o) - Y(b.c))), hollow = O.style === 'hollow' && b.c >= b.o && cw >= 3;
  g.fillStyle = C[k + 'Wick'];
  if (O.style === 'bars') { const t = Math.max(1, Math.min(2, cw / 5)); g.fillRect(cx - t / 2, Y(b.h), t, Math.max(1, Y(b.l) - Y(b.h))); g.fillRect(cx - cw / 2, Y(b.o) - t / 2, cw / 2, t); g.fillRect(cx, Y(b.c) - t / 2, cw / 2, t); return; }
  if (hollow) { g.fillRect(cx - .5, Y(b.h), 1, Math.max(0, top - Y(b.h))); g.fillRect(cx - .5, top + h, 1, Math.max(0, Y(b.l) - top - h)); }
  else { g.fillRect(cx - .5, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h))); g.fillStyle = C[k + 'Body']; g.fillRect(cx - cw / 2, top, cw, h); }
  if (cw >= 3 && (hollow || C[k + 'Edge'] !== C[k + 'Body'])) { g.strokeStyle = C[k + 'Edge']; g.strokeRect(cx - cw / 2 + .5, top + .5, Math.max(1, cw - 1), Math.max(1, h - 1)); }
}
function drawFoot(g, b, f, x, w, Y, rowPx, lo, hi, grp) {
  const mx = x + w / 2 + 4, hw = w / 2 - 9, px = Math.min(O.footSize, rowPx - 2), split = O.footStyle === 'split', shade = O.footColor; let most = 1;
  for (const r of f.rows.values()) most = Math.max(most, Math.abs(r[1] - r[0]));
  for (const [q, r] of f.rows) {
    const y0 = Y((q + 1) * grp - .5), y = y0 + rowPx / 2; if ((q + 1) * grp < lo || q * grp > hi) continue;
    const d = r[1] - r[0], total = r[0] + r[1] + r[2], bi = O.imbalance && f.buys.has(q), si = O.imbalance && f.sells.has(q), v = O.footStyle === 'delta' ? d : total;
    rect(g, C.footRow, .74, mx - hw, y0, hw * 2, rowPx - 1);
    if (shade === 'volume') rect(g, HEAT[Math.min(11, total / f.max * 11 | 0)], .75, mx - hw, y0, hw * 2, rowPx - 1);
    else if (shade === 'delta') rect(g, tint(d, 'footBuy', 'footSell'), .08 + .55 * Math.abs(d) / most, mx - hw, y0, hw * 2, rowPx - 1);
    else if (shade === 'bars' && split) { rect(g, C.footSell, .28, mx - hw * r[0] / f.max, y0, hw * r[0] / f.max, rowPx - 1); rect(g, C.footBuy, .28, mx, y0, hw * r[1] / f.max, rowPx - 1); }
    else if (shade === 'bars') rect(g, tint(d, 'footBuy', 'footSell'), .34, mx - hw, y0, hw * 2 * Math.abs(v) / (O.footStyle === 'delta' ? most : f.max), rowPx - 1);
    if (split) {
      if (si) rect(g, C.footSellImb, .5, mx - hw, y0, hw, rowPx - 1); if (bi) rect(g, C.footBuyImb, .5, mx, y0, hw, rowPx - 1);
      font(g, px, si ? 700 : 400); text(g, r[0], mx - 4, y, C.footText, 'right'); font(g, px, bi ? 700 : 400); text(g, r[1], mx + 4, y, C.footText);
    } else {
      font(g, px, bi || si ? 700 : 400); text(g, O.footStyle === 'delta' ? signed(v) : short(v), mx, y, C.footText, 'center');
      if (bi) rect(g, C.footBuyImb, 1, mx + hw - 3, y0, 3, rowPx - 1); if (si) rect(g, C.footSellImb, 1, mx - hw, y0, 3, rowPx - 1);
    }
    if (q === f.poc) { g.strokeStyle = C.footPoc; g.strokeRect(mx - hw + .5, y0 + .5, hw * 2 - 1, rowPx - 2); }
  }
}
const dayStart = to => { let i = to; while (i > 0 && S.bars[i - 1].day === S.bars[to].day) i--; return i; };
function profileRows(from, to, grp) {
  const prof = new Map(), put = (q, v, d) => { const r = prof.get(q); r ? (r[0] += v, r[1] += d) : prof.set(q, [v, d]); };
  for (let i = from; i <= to; i++) {
    const b = S.bars[i];
    if (b.mins) for (const r of b.mins) { const a = Math.floor(r[3] / grp), z = Math.floor(r[2] / grp), n = z - a + 1; for (let q = a; q <= z; q++) put(q, r[5] / n, (r[6] - r[7]) / n); }
    for (const [p, c] of b.cells) put(Math.floor(p / grp), c[0] + c[1] + c[2], c[1] - c[0]);
  }
  return prof;
}
/* Volume at each price, and how much more was bought or sold there.
   both: volume to the right of the line, delta to the left. volume, delta: one of them. side: volume colored by the stronger side. */
function drawProfile(g, from, to, Y, h, pw, x0 = 0, wide = pw * O.profWidth / 100, o = O, x1 = pw) {
  const grp = o.profRow || Math.max(1, nice(3 / h)), prof = profileRows(from, to, grp); if (!prof.size) return;
  let lo = Infinity, hi = -Infinity, max = 1, most = 1; for (const [q, r] of prof) { lo = Math.min(lo, q); hi = Math.max(hi, q); max = Math.max(max, r[0]); most = Math.max(most, Math.abs(r[1])); }
  const va = valueArea(new Map([...prof].map(([q, r]) => [q, r[0]])), lo, hi), rh = h * grp, bh = Math.max(1, rh - (rh > 4 ? 1 : 0)), y = q => Y((q + 1) * grp - .5), look = o.profLook, left = look === 'both' ? wide * .3 : 0, right = wide - left, ax = x0 + left, y0 = y(hi), y1 = y(lo) + rh;
  const list = [...prof].filter(([q]) => y(q) < 1e4 && y(q) > -200).sort((a, b) => b[0] - a[0]);
  if (look === 'side') for (const [q, r] of list) rect(g, q === va.poc ? C.profPoc : tint(r[1] || 1, 'profBuy', 'profSell'), q === va.poc ? .6 : q >= va.val && q <= va.vah ? .34 : .15, x0, y(q), r[0] / max * wide, bh);
  if (look === 'both' || look === 'volume') {
    for (const [q, r] of list) { const part = r[0] / max, inside = q >= va.val && q <= va.vah; if (o.sideColor) rect(g, tint(r[1] || 1, 'profBuy', 'profSell'), inside ? .55 : .24, ax, y(q), part * right, rh + .3); else rect(g, inside ? mix(mix(C.profValue, C.text, .35), C.profValue, clamp((part - .35) * 2.4, 0, 1)) : C.profOut, inside ? .5 + .32 * clamp((part - .35) * 2.4, 0, 1) : .42, ax, y(q), part * right, rh + .3); }
    if (o.profLine) { g.strokeStyle = mix(C.bg, C.text, .75); g.globalAlpha = .7; g.beginPath(); g.moveTo(ax, y0); let was = null; for (const [q, r] of list) { const x = ax + r[0] / max * right; if (was !== null && was - q > 1) { g.lineTo(ax, y(was) + rh); g.lineTo(ax, y(q)); } g.lineTo(x, y(q)); g.lineTo(x, y(q) + rh); was = q; } g.lineTo(ax, y1); g.stroke(); g.globalAlpha = 1; }
  }
  if (look === 'both') { for (const [q, r] of list) { const w = Math.abs(r[1]) / most * left; rect(g, tint(r[1] || 1, 'profBuy', 'profSell'), .85, ax - w, y(q), w, bh); } seg(g, C.dim, [[ax + .5, y0], [ax + .5, y1]]); }
  if (look === 'delta') { const mid = x0 + wide / 2; for (const [q, r] of list) { const w = Math.abs(r[1]) / most * wide / 2; rect(g, tint(r[1] || 1, 'profBuy', 'profSell'), .7, r[1] < 0 ? mid - w : mid, y(q), w, bh); } seg(g, C.dim, [[mid + .5, y0], [mid + .5, y1]]); }
  const mid = q => y(q) + rh / 2, end = o.profExtend ? x1 : x0 + wide;
  if (o.profPoc && look !== 'delta') { if (look !== 'side') seg(g, C.profPoc, [[ax, mid(va.poc)], [ax + right, mid(va.poc)]], 2); if (end > x0 + wide) seg(g, C.profPoc, [[x0 + wide, mid(va.poc)], [end, mid(va.poc)]], 1.2, [4, 3]); }
  if (o.profArea && look !== 'delta') for (const yy of [y(va.vah), y(va.val) + rh]) { g.globalAlpha = .8; seg(g, C.profValue, [[ax, yy], [end, yy]], 1, [5, 4]); g.globalAlpha = 1; }
}
function drawVwap(g, from, to, X, Y) {
  let day = null, pv = 0, v = 0, pvv = 0, parts = [];
  const flush = () => {
    if (parts.length > 1) for (const [k, a] of O.bands ? [[0, 1], [1, .55], [-1, .55], [2, .35], [-2, .35]] : [[0, 1]]) { g.globalAlpha = a; seg(g, C.vwap, parts.map(([x, m, s]) => [x, Y(m + k * s)]), k ? 1 : 1.7); }
    g.globalAlpha = 1; parts = [];
  };
  let i = from; while (i > 0 && S.bars[i - 1].day === S.bars[from].day) i--;
  for (; i <= to; i++) {
    const b = S.bars[i];
    if (b.day !== day) { flush(); day = b.day; [pv, v, pvv] = S.seed.get(day) || [0, 0, 0]; }
    pv += b.pv; v += b.v; pvv += b.pvv;
    if (i >= from && v) { const m = pv / v; parts.push([X(i), m, Math.sqrt(Math.max(0, pvv / v - m * m))]); }
  }
  flush();
}
function plotSeries(g, ind, from, to, X, w, Y, zero = 0) {
  const out = ind.out;
  for (const s of out.series) {
    const own = ind.colors[s.name], col = own || s.color || C.accent; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); let pen = false, py = 0;
    for (let i = Math.max(from, out.from); i <= to; i++) {
      const v = s.data[i - out.from]; if (!Number.isFinite(v)) { pen = false; continue; }
      const x = X(i) + w / 2, y = Y(v);
      if (s.style === 'bars') { g.fillStyle = own || (v >= 0 ? s.up || s.color || C.deltaUp : s.down || s.color || C.deltaDown); g.globalAlpha = .7; g.fillRect(x - w * .33, Math.min(y, Y(zero)), Math.max(1, w * .66), Math.max(1, Math.abs(y - Y(zero)))); g.globalAlpha = 1; }
      else if (s.style === 'dots') { g.fillStyle = col; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
      else { if (!pen) g.moveTo(x, y); else { if (s.style === 'step') g.lineTo(x, py); g.lineTo(x, y); } pen = true; py = y; }
    }
    if (pen || s.style === 'line' || s.style === 'step') g.stroke(); g.lineWidth = 1;
  }
}
function drawMarks(g, out, from, to, X, Y) {
  font(g, 11, 600);
  for (const m of out.markers) { const i = m.i + out.from; if (i < from || i > to || !S.bars[i]) continue; const y = m.below ? Y(S.bars[i].l) + 16 : Y(S.bars[i].h) - 16; m.text ? text(g, m.text, X(i), y, m.color || C.accent, 'center') : rect(g, m.color || C.accent, 1, X(i) - 3, y - 3, 6, 6); }
}
function drawPane(g, p, y0, h, from, to, X, w, pw, W) {
  const bars = S.bars;
  if (p === 'cvd') {
    const pts = [], last = bars.length - 1; for (let i = from; i <= to; i++) { const e = i === last ? nowMs() + 1 : S.frame.kind === 'time' ? bars[i].t + S.frame.n : bars[i].end + 1, s = countFrom(e - 1, bars[from].t); pts.push([X(i) + w / 2, deltaTo(e) - deltaTo(s), s]); }
    const xOf = ms => { const i = Math.floor(barAt(ms)); return i < from || i > to ? null : X(i) + w / 2; };
    return cvdPane(g, pts, y0, h, pw, pw, W, to === last && current(), splitLines(xOf, bars[from].t));
  }
  seg(g, C.edge, [[0, y0 + .5], [W, y0 + .5]]);
  let title, scale = '';
  clip(g, 0, y0, pw, h, () => {
    if (p === 'volume') {
      title = 'Volume'; let max = 1; for (let i = from; i <= to; i++) max = Math.max(max, bars[i].v); scale = short(max);
      for (let i = from; i <= to; i++) { const k = bars[i].v / max * (h - 8); rect(g, bars[i].c >= bars[i].o ? C.volUp : C.volDown, .6, X(i) + w * .17, y0 + h - k, Math.max(1, w * .66), k); }
    } else if (p === 'delta') {
      title = 'Delta'; let max = 1; for (let i = from; i <= to; i++) if (bars[i].known) max = Math.max(max, Math.abs(bars[i].d)); scale = '±' + short(max);
      const mid = y0 + h / 2, label = w >= 40; seg(g, C.line, [[0, mid], [pw, mid]]); font(g, 11);
      for (let i = from; i <= to; i++) { const b = bars[i]; if (!b.known) continue; const k = Math.abs(b.d) / max * (h / 2 - (label ? 15 : 4)); rect(g, tint(b.d || 1, 'deltaUp', 'deltaDown'), .75, X(i) + w * .17, b.d >= 0 ? mid - k : mid, Math.max(1, w * .66), k); if (label) text(g, signed(b.d), X(i) + w / 2, b.d >= 0 ? mid - k - 7 : mid + k + 8, C.text, 'center'); }
    } else if (p === 'stats') {
      title = w < 46 ? 'Zoom in' : ''; const row = h / 5; if (w < 46) return;
      for (let i = from; i <= to; i++) {
        const b = bars[i], vals = b.known ? [b.v, b.d, b.v ? Math.round(b.d / b.v * 100) + '%' : '–', b.mins ? '–' : b.dMax, b.mins ? '–' : b.dMin] : [b.v, '–', '–', '–', '–'];
        font(g, Math.min(11, row - 3)); if (b.known) rect(g, tint(b.d, 'deltaUp', 'deltaDown'), .22, X(i) + 1, y0 + row, w - 2, row * 2);
        vals.forEach((v, k) => text(g, typeof v === 'number' ? (k ? signed(v) : short(v)) : v, X(i) + w / 2, y0 + row * (k + .5) + 1, C.text, 'center'));
      }
    } else {
      title = p.name; let a = Infinity, b = -Infinity; const o = p.out;
      for (const s of o.series) for (let i = Math.max(from, o.from); i <= to; i++) { const v = s.data[i - o.from]; if (Number.isFinite(v)) { a = Math.min(a, v); b = Math.max(b, v); } }
      if (o.series.some(s => s.style === 'bars')) { a = Math.min(a, 0); b = Math.max(b, 0); }
      o.levels.forEach(l => { a = Math.min(a, l.value); b = Math.max(b, l.value); });
      if (a > b) return; if (a === b) { a -= 1; b += 1; }
      const Y = v => y0 + h - 7 - (v - a) / (b - a) * (h - 14);
      o.levels.forEach(l => seg(g, l.color || C.dim, [[0, Y(l.value)], [pw, Y(l.value)]], 1, [3, 4])); plotSeries(g, p, from, to, X, w, Y);
      const s = o.series[0], v = s && s.data[s.data.length - 1]; if (Number.isFinite(v)) scale = Math.abs(v) >= 1000 ? short(v) : v.toFixed(2);
    }
  });
  if (p === 'stats' && w >= 46) { font(g, Math.min(11, h / 5 - 3)); ['Volume', 'Delta', 'Delta %', 'Max delta', 'Min delta'].forEach((s, k) => text(g, s, pw + 8, y0 + h / 5 * (k + .5) + 1, C.dim)); return; }
  clip(g, pw, y0, AXIS, h, () => { font(g, 11); text(g, title, pw + 8, y0 + 13, C.dim); text(g, scale, pw + 8, y0 + 28, C.text); });
}

/* ---- TPO ---- */
function drawTpo() {
  const [g, W, H] = fit(S.cv), z = S.z.tpo, list = S.tpo[O.tpoDay], pw = W - AXIS, ph = H - TIME - 20;
  if (!list.length) return note(g, 'No session data yet. TPO needs past 1-minute bars or trades from the day session.', W, H);
  const grp = tpoGroup(), profs = list.map(s => tpoProfile(s, grp));
  const wide = profs.map((p, i) => O.tpoSplit ? list[i].periods.length : Math.max(...[...p.rows.values()].map(r => r.length)));
  S.pw = pw; if (S.refit) { S.refit = false; const s = list.slice(-3), n = Math.max(...wide.slice(-3)); z.w = clamp((pw - 120) / s.length / (n + 3), 3, 13); S.tx = 0; }
  const place = () => { const xs = []; let x = pw - 34 + S.tx; for (let i = list.length - 1; i >= 0; i--) { x -= Math.max(56, wide[i] * z.w); xs[i] = x; x -= 26; } return xs; }; let xs = place(); if (xs[0] > pw - 120) { S.tx -= xs[0] - pw + 120; xs = place(); }
  if (S.auto || S.mid === null) { const s = list.filter((_, i) => xs[i] < pw && xs[i] + Math.max(56, wide[i] * z.w) > 0), t = s.length ? s : list.slice(-1), a = Math.min(...t.map(x => x.lo)), b = Math.max(...t.map(x => x.hi)); z.h = clamp(ph * .9 / (b - a + 1), .002, 40); S.mid = (a + b) / 2; }
  S.plotMid = ph / 2; const Y = p => ph / 2 - (p - S.mid) * z.h, half = ph / 2 / z.h, lo = Math.floor(S.mid - half) - 1, hi = Math.ceil(S.mid + half) + 1, rowPx = z.h * grp, letters = rowPx >= 8 && z.w >= 7, px = Math.min(13, rowPx, z.w * 1.35);
  const yOf = q => Y((q + 1) * grp - .5);
  clip(g, 0, 0, pw, ph, () => {
    gridLines(g, Y, lo, hi, z.h, pw);
    if (O.tpoExtend) for (const s of openSingles(grp)) {
      let n = s.end ? list.findIndex(q => q.end >= s.end) : -1; const a = xs[s.n] + wide[s.n] * z.w, b = n < 0 ? pw : xs[n];
      if (b > a) rect(g, C.tpoSingle, .13, a, Y(s.hi + .5), b - a, (s.hi - s.lo + 1) * z.h);
    }
    list.forEach((s, i) => {
      const p = profs[i], x0 = xs[i]; if (x0 > pw || x0 + Math.max(56, wide[i] * z.w) < 0) return;
      const single = new Set(p.singles.flatMap(([a, b]) => Array.from({length:b - a + 1}, (_, k) => a + k))), tail = new Set(p.tails.flatMap(([a, b]) => Array.from({length:b - a + 1}, (_, k) => a + k)));
      rect(g, C.tpoValue, .07, x0 - 4, yOf(p.vah), wide[i] * z.w + 8, (p.vah - p.val + 1) * rowPx);
      rect(g, C.tpoPoc, .3, x0 - 4, yOf(p.poc), wide[i] * z.w + 8, Math.max(1, rowPx - 1));
      font(g, px);
      for (const [q, r] of p.rows) {
        const y = yOf(q); if (y < -rowPx || y > ph) continue;
        const isS = single.has(q), inside = q >= p.val && q <= p.vah;
        r.forEach((k, n) => {
          const cx = x0 + (O.tpoSplit ? k : n) * z.w;
          if (isS) rect(g, C.tpoSingle, letters ? .85 : 1, cx, y, z.w - 1, Math.max(1, rowPx - 1));
          if (letters) text(g, LETTERS[k], cx + z.w / 2, y + rowPx / 2, isS ? ink(C.tpoSingle) : tail.has(q) ? C.tpoTail : inside ? C.tpoIn : C.tpoOut, 'center');
          else if (!isS) rect(g, tail.has(q) ? C.tpoTail : inside ? C.tpoIn : C.tpoOut, .75, cx, y, Math.max(1, z.w - 1), Math.max(1, rowPx - 1));
        });
      }
      const ib = s.periods.slice(0, 2).filter(Boolean); if (ib.length && s.periods[0]) { const a = Math.max(...ib.map(v => v.hi)), b = Math.min(...ib.map(v => v.lo)); rect(g, C.tpoHour, .9, x0 - 9, Y(a + .5), 3, (a - b + 1) * z.h); }
      for (const [v, col] of [[s.open, C.text], [s.close, i === list.length - 1 ? tint(S.last[3] || 1, 'tagUp', 'tagDown') : C.tagDown]]) { g.fillStyle = col; const y = Y(v); g.beginPath(); g.moveTo(x0 - 12, y - 4); g.lineTo(x0 - 5, y); g.lineTo(x0 - 12, y + 4); g.fill(); }
    });
    S.geo = {pw, ph, X:null, T:null, Y, P:y => S.mid + (ph / 2 - y) / z.h, h:z.h, w:0};
    drawDrawings(g); drawShared(g);
  });
  font(g, 11);
  clip(g, 0, ph, pw, H - ph, () => list.forEach((s, i) => { const d = new Date(s.day * DAY).toLocaleDateString([], {timeZone:'UTC', weekday:'short', day:'numeric', month:'short'}); text(g, d, xs[i], ph + 12, C.text); text(g, `POC ${fmt(profs[i].poc * grp)}`, xs[i], ph + 28, C.dim); }));
  seg(g, C.edge, [[0, ph + .5], [W, ph + .5]]); priceAxis(g, Y, lo, hi, z.h, pw, ph);
  const ly = Y(S.last[1]); if (ly > 0 && ly < ph) lastTag(g, pw, ly);
  const m = S.mouse;
  if (m && m.x < pw && m.y < ph) {
    const v = Math.round(S.mid + (ph / 2 - m.y) / z.h), i = xs.findIndex((a, k) => m.x >= a - 14 && m.x < a + Math.max(56, wide[k] * z.w) + 12);
    crossLines(g, m.x, m.y, pw, ph); crossLabels(g, null, m.y, W, H, pw, v, null);
    if (i >= 0) { const p = profs[i], up = q => (q + 1) * grp - 1, singles = p.singles.map(([a, b]) => `${fmt(a * grp)}–${fmt(up(b))}`).join(', '); legend(g, [[`High ${fmt(list[i].hi)}`, C.text], [`Low ${fmt(list[i].lo)}`, C.text], [`Value ${fmt(p.val * grp)}–${fmt(up(p.vah))}`, C.text], [`POC ${fmt(p.poc * grp)}`, C.tpoPoc], [`Single prints ${singles || 'none'}`]], pw); return; }
  }
  legend(g, [], pw);
}

/* ---- depth ladder and tape ---- */
let domMid = null;
/* Total size waiting on each side near the price, how one-sided it is, and the largest order on each side. */
function drawSides() {
  const [g, W] = fit($('sides')); if (!W) return; const sum = l => l.reduce((a, [, s]) => a + s, 0), big = l => l.reduce((a, q) => q[1] > (a?.[1] || 0) ? q : a, null), bids = S.bids.slice(0, G.depth), asks = S.asks.slice(0, G.depth), b = sum(bids), a = sum(asks); font(g, 12);
  if (!b || !a) return text(g, D.status === 'stale' || D.status === 'offline' ? 'No current orders to show' : 'Waiting for orders…', 0, 20, C.dim);
  const x = W * b / (b + a), lean = Math.round((b - a) / (b + a) * 100); text(g, short(b), 0, 8); text(g, short(a), W, 8, C.text, 'right'); font(g, 12, 600); text(g, signed(lean) + '%', W / 2, 8, C.text, 'center');
  rect(g, C.domBid, .9, 0, 18, x - 1, 4); rect(g, C.domAsk, .9, x + 1, 18, W - x - 1, 4); font(g, 11); if (W > 200) text(g, 'largest', W / 2, 34, C.dim, 'center');
  for (const [q, at, align] of [[big(bids), 0, 'left'], [big(asks), W, 'right']]) text(g, `${q[1]} at ${fmt(q[0])}`, at, 34, C.dim, align);
}
function drawLadder() {
  drawSides();
  const [g, W, H] = fit($('ladder')); if (!W || !S.last) return;
  const row = 18, n = Math.floor(H / row), bid = new Map(S.bids), ask = new Map(S.asks), now = S.bids.length && S.asks.length ? Math.floor((S.bids[0][0] + S.asks[0][0]) / 2) : S.last[1];
  if (domMid === null || Math.abs(now - domMid) > n * .3) domMid = now;      // hold still until price nears the edge
  const top = domMid + Math.floor(n / 2), done = new Map(), sizes = []; let max = 1;
  for (let k = seek(S.trades, S.last[0] - 3e5); k < S.trades.length; k++) { const [, p, size, side] = S.trades[k]; if (p > top || p <= top - n) continue; let d = done.get(p); if (!d) done.set(p, d = [0, 0]); if (side) d[side < 0 ? 0 : 1] += size; }
  for (let p = top; p > top - n; p--) { max = Math.max(max, bid.get(p) || 0, ask.get(p) || 0); const d = done.get(p); if (d) sizes.push(...d.filter(Boolean)); }
  // one busy price must not flatten the rest
  sizes.sort((a, b) => a - b); const most = Math.max(1, Math.min(sizes[sizes.length - 1] || 1, (sizes[Math.floor(sizes.length * .9)] || 1) * 1.5));
  const c = [0, .17, .37, .63, .83, 1].map(v => v * W); font(g, 12);
  for (let k = 0; k < n; k++) {
    const p = top - k, y = k * row, ty = y + row / 2, b = bid.get(p), s = ask.get(p), d = done.get(p), last = p === S.last[1];
    if (last) rect(g, C.domLast, .16, c[2], y, c[3] - c[2], row);
    if (d && d[0]) { const w = Math.min(1, d[0] / most) * (c[1] - 4); rect(g, C.domSold, .24, c[1] - 2 - w, y + 1, w, row - 2); text(g, short(d[0]), c[1] - 6, ty, C.domPrice, 'right'); }
    if (d && d[1]) { const w = Math.min(1, d[1] / most) * (c[5] - c[4] - 4); rect(g, C.domBought, .24, c[4] + 2, y + 1, w, row - 2); text(g, short(d[1]), c[4] + 6, ty, C.domPrice); }
    if (b) { const w = b / max * (c[2] - c[1]); rect(g, C.domBid, .5, c[2] - w, y + 1, w, row - 2); text(g, b, c[2] - 5, ty, C.text, 'right'); }
    if (s) { rect(g, C.domAsk, .5, c[3], y + 1, s / max * (c[4] - c[3]), row - 2); text(g, s, c[3] + 5, ty); }
    text(g, fmt(p), W / 2, ty, last ? C.domLast : C.domPrice, 'center');
  }
}
function drawTape() {
  const [g, W, H] = fit($('prints')); if (!W) return;
  const row = 18, big = bigSize(); font(g, 12);
  for (let k = 0; k < H / row && k < S.trades.length; k++) {
    const [ms, p, size, side] = S.trades[S.trades.length - 1 - k], y = k * row + row / 2;
    if (size >= big) rect(g, tint(side, 'tapeBuy', 'tapeSell'), .28, 0, y - row / 2, W, row - 1);
    text(g, clock(ms, true), 8, y, C.dim); text(g, fmt(p), W - 42, y, tint(side, 'tapeBuy', 'tapeSell'), 'right'); text(g, short(size), W - 8, y, C.text, 'right');
  }
}
const DRAW = {bars:drawBars, flow:() => drawFlow(), tpo:drawTpo};
