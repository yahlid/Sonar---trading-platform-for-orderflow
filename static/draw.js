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
const clock = (ms, sec) => { const d = inZone(ms); const h = d.getUTCHours(), rest = `:${two(d.getUTCMinutes())}${sec ? ':' + two(d.getUTCSeconds()) : ''}`; return G.time.h12 ? `${h % 12 || 12}${rest} ${h < 12 ? 'AM' : 'PM'}` : two(h) + rest; };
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
/* What a double-click can open. Every tool says, while it is drawn, where it is.
   rank 0: marks, 1: lines, 2: the profile, 3: candles and footprint, 4: zones, 5: the heat, 6: charts below. A small thing always wins from a large one. */
const spot = (id, rank, hit) => S.spots.push({id, rank, hit});
const boxed = (b, x, y, m = 0) => x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m, onPath = (pts, x, y, m = 5) => pts.some((q, i) => i && offLine(pts[i - 1], q, x, y) < m);
const spotAt = (x, y) => S.spots.filter(s => s.hit(x, y)).sort((a, b) => a.rank - b.rank)[0];

/* ---- shared overlays ---- */
/* Bubbles first; the numbers are returned as a function, so that they can be written on top of everything else. */
const figure = {circle:(g, x, y, r) => g.arc(x, y, r, 0, 7), square:(g, x, y, r) => g.rect(x - r * .9, y - r * .9, r * 1.8, r * 1.8), diamond:(g, x, y, r) => { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.2, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r * 1.2, y); g.closePath(); }};
function drawBigs(g, xAt, Y, from, to, foot, taken, pw) {
  const hollow = foot || O.bigLook === 'ring'; let list = [], left = Infinity, right = -Infinity; const size = b => Math.min(30, 4 + Math.sqrt(b.size) * .95) * O.bigScale, wanted = b => !(O.bigSide === 'buy' && b.side <= 0 || O.bigSide === 'sell' && b.side >= 0 || O.bigMost && b.size > O.bigMost || !shown(b.t));
  if (O.bigLine) for (let k = S.bigs.length - 1; k >= 0; k--) {                                           // lines from the largest, until the price has left and comes back
    const b = S.bigs[k]; if (b.size < O.bigLine || !wanted(b) || b.t > to) continue; const x = b.t < from ? 0 : xAt(b.t), e = backAt(b); if (x === null || e !== null && e < from) continue; const z = e === null ? pw : xAt(e) ?? pw, y = Y(b.p); g.globalAlpha = .8; seg(g, tint(b.side, 'bigBuy', 'bigSell'), [[x, y], [z, y]], 1.3); g.globalAlpha = 1; spot('big', 1, (px, py) => px >= x && px <= z && Math.abs(py - y) < 4);
  }
  for (let k = lowerBig(from); k < S.bigs.length && S.bigs[k].t <= to; k++) { if (!wanted(S.bigs[k])) continue; const x = xAt(S.bigs[k].t); if (x !== null) { list.push([S.bigs[k], x]); left = Math.min(left, x); right = Math.max(right, x); } }
  const room = O.bigAll ? 1500 : Math.max(3, Math.round((right - left) / 30));    // when squeezed, keep the largest that fit
  if (list.length > room) list = list.sort((a, b) => b[0].size - a[0].size).slice(0, room);
  list.sort((a, b) => a[0].size - b[0].size); const shape = figure[O.bigShape];
  for (const [b, x] of list) {
    const r = size(b), y = Y(b.p);
    g.beginPath(); shape(g, x, y, r);
    if (!hollow) { g.globalAlpha = O.bigLook === 'soft' ? .38 : .8; g.fillStyle = tint(b.side, 'bigBuy', 'bigSell'); g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = hollow || O.bigLook === 'soft' ? tint(b.side, 'bigBuy', 'bigSell') : C.bg; g.lineWidth = hollow ? 2 : 1.5; g.stroke(); g.lineWidth = 1;
  }
  const at = list.map(([b, x]) => [x, Y(b.p), Math.max(6, size(b))]); spot('big', 0, (x, y) => at.some(([a, b, r]) => Math.hypot(x - a, y - b) <= r));
  const numbers = [], px = O.bigNum; font(g, px, 600); if (O.bigText && !(foot && hollow)) for (const [b, x] of list.reverse()) {        // the largest first; a number that would sit on another one is left out
    const r = size(b), y = Y(b.p), w = g.measureText(b.size).width, q = {x:x - 1 - w / 2, y:y - px * .64, w:w + 2, h:px * 1.28}; if (r * 2 < w * .9 || r < 7 || covers(taken, q)) continue; taken.push(q); numbers.push([b, x, y]);
  }
  return () => { font(g, px, 600); for (const [b, x, y] of numbers) { const col = hollow ? C.bg : mix(C.bg, tint(b.side, 'bigBuy', 'bigSell'), O.bigLook === 'soft' ? .42 : .8), w = g.measureText(b.size).width; rect(g, col, 1, x - w / 2 - 1, y - px * .45, w + 2, px * .9); text(g, b.size, x, y + .5, ink(col), 'center'); } };
}
/* When the price came back to a big trade after a whole bar away from it, or null. What was found stays, it never changes. */
function backAt(b) {
  if (b.back && b.back.gen === S.gen) { if (b.back.t !== undefined) return b.back.t; } else b.back = {gen:S.gen, i:Math.floor(barAt(b.end)) + 1, away:false}; const s = b.back;
  for (; s.i < S.bars.length; s.i++) { const q = S.bars[s.i], on = q.l <= b.p && q.h >= b.p; if (on && s.away) return s.t = q.t; if (!on && s.i < S.bars.length - 1) s.away = true; if (s.i === S.bars.length - 1) break; } return null;
}
/* Key levels. The lines are drawn right away; the names are returned as a function, so that they can go on top of everything
   else. Names that would sit on each other share one text, and step aside for marks that are already there.
   The next level above and below the screen is named at the edge, with how far away it is. */
function drawLevels(g, list, Y, pw, ph, right) {
  list = list.map(([group, name, p]) => ({name, p, y:Y(p), col:group === 'lvVwap' ? C.vwap : C.levels})).sort((a, b) => b.p - a.p); let last = null; const names = [];
  for (const l of list) {
    if (l.y < 0 || l.y > ph) continue; if (O.lvPrice) l.name += ' ' + shownAs(Math.round(l.p)); if (!l.name.startsWith('VWAP')) seg(g, l.col, [[0, l.y], [pw, l.y]], O.lvWidth, O.lvDash === 1 ? [7, 4] : DASH[O.lvDash]);
    if (last && l.y - last.y < 14 * G.theme.scale) last.name += ', ' + (l.name.startsWith('VWAP') ? l.name : l.name[0].toLowerCase() + l.name.slice(1)); else names.push(last = {...l});
  }
  spot('levels', 1, (x, y) => x <= pw && list.some(l => Math.abs(l.y - y) < 5));
  return taken => {
    font(g, 11, 600); const up = list.filter(l => l.y < 0).pop(), down = list.find(l => l.y > ph), far = l => `${l.name} ${fmt(Math.round(l.p))}, ${fmt(Math.abs(Math.round(l.p) - S.last[1]))}`;
    const say = (s, ys, col) => {
      const w = g.measureText(s).width + 6; let at = null;
      for (const x of right ? [pw - w - 3] : [3, w + 14, pw * .5]) for (const y of ys) { const q = {x, y:y - 7, w, h:14}; if (!at && y > 6 && y < ph - 6 && !covers(taken, q)) at = q; }
      if (!at) return; taken.push(at); rect(g, C.bg, .9, at.x, at.y, w, 14); text(g, s, at.x + 3, at.y + 7.5, col);
    };
    if (O.lvNext && S.last) { if (up) say(far(up) + ' above', [11], up.col); if (down) say(far(down) + ' below', [ph - 11], down.col); }
    if (O.lvNames) for (const l of names) say(l.name, [l.y - 9, l.y + 10], l.col);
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
    if (O.newsText) { font(g, 11, 600); const s = `${e.country} ${e.title}`.slice(0, 40); g.save(); g.translate(x - 8, h - 14); g.rotate(-Math.PI / 2); rect(g, C.bg, .8, -3, -7, g.measureText(s).width + 6, 14); text(g, s, 0, .5, col); g.restore(); }
    if (S.mouse && Math.abs(S.mouse.x - x) < 6) hit = e; spot('news', 1, (a, b) => Math.abs(a - x) < 5 && b <= h);
  }
  return hit;
}
const newsLine = e => [`${clock(e.t)}  ${e.country} ${e.title}`, e.actual && `Actual ${e.actual}`, e.forecast && `Forecast ${e.forecast}`, e.previous && `Previous ${e.previous}`].filter(Boolean);

/* ---- chart: candles that open into a footprint ---- */
function drawBars() {
  const [g, W, H] = fit(S.cv), z = S.z.bars, bars = S.bars;
  S.spots = []; S.tags = []; S.panes = []; if (!bars.length) return note(g, 'Waiting for trades…', W, H);
  settle();
  const below = S.inds.filter(x => x.on && x.out && x.out.pane === 'below');
  const panes = [...O.paneOrder.split(',').filter(k => O[k]), ...below];
  const sizes = panes.map(p => ({volume:O.volSize, delta:O.deltaSize, cvd:O.cvdSize, stats:O.statSize})[p] || 1), parts = sizes.reduce((a, b) => a + b, 0), unit = parts ? Math.min(92, (H - TIME) * .5 / panes.length, (H - TIME) * .65 / parts) : 0;
  const pw = W - AXIS, ph = H - TIME - unit * parts, lastI = bars.length - 1; S.pw = pw;
  if (S.refit) {
    S.refit = false; z.w = 11; S.off = O.padRight;
  }
  S.off = clamp(S.off, 2 - lastI, Math.max(0, pw / z.w - 2)); const X = i => pw - (lastI - i + 1 + S.off) * z.w;
  const from = clamp(Math.floor(lastI + 1 + S.off - pw / z.w), 0, lastI), to = clamp(Math.ceil(lastI + S.off), from, lastI);
  let low = Infinity, high = -Infinity; for (let i = from; i <= to; i++) { low = Math.min(low, bars[i].l); high = Math.max(high, bars[i].h); }
  if (O.lockRatio) z.h = clamp(S.tick * z.w / O.ratioN, .002, 60);
  if (S.auto || S.mid === null) fitPrices(z, low, high, ph);         // the price scale fits the bars on screen, until you move it yourself
  S.plotMid = ph / 2; const half = ph / 2 / z.h;
  const Y = p => ph / 2 - (p - S.mid) * z.h, lo = Math.floor(S.mid - half) - 1, hi = Math.ceil(S.mid + half) + 1, timed = S.frame.kind === 'time';
  const xAt = ms => {                             // any moment, also inside a bar or just ahead of the last one
    let a = from, b = to + 1; while (a < b) { const m = a + b >> 1; bars[m].t <= ms ? a = m + 1 : b = m; }
    const i = a - 1; if (i < from) return null;
    const len = timed ? S.frame.n : (i < lastI ? bars[i + 1].t : Math.max(nowMs(), bars[i].t + 1)) - bars[i].t, f = (ms - bars[i].t) / (len || 1);
    return X(i) + (i === lastI && timed ? f : Math.min(1, f)) * z.w;
  };
  const foot0 = O.footprint && z.w >= O.footOpen, grp = foot0 && !O.rows ? nice((O.footSize + 3) / z.h) : S.group, rowPx = z.h * grp, foot = foot0 && rowPx >= 11, t0 = bars[from].t, t1 = to === lastI ? Infinity : bars[to].end;
  let hit = null, held = null; const marks = timeMarks(from, to, X, z.w, !timed || S.frame.n < 6e4);
  clip(g, 0, 0, pw, ph, () => {
    watermark(g, pw, ph); if (O.heat) heatBehindBars(g, t0, Math.min(t1, D.ms), pw, xAt, Y, lo, hi);
    if (O.gridV) upright(g, marks.map(m => m.x), ph, C.gridV, O.gridVW, O.gridVD); gridLines(g, Y, lo, hi, z.h, pw); if (O.breaks) { const xs = []; for (let i = Math.max(1, from); i <= to; i++) if (bars[i].day !== bars[i - 1].day) xs.push(X(i)); upright(g, xs, ph, C.breaks, O.breaksW, O.breaksD); }
    if (O.profile) chartProfile(g, from, to, X, Y, z.h, pw);
    if (O.singles) for (const s of openSingles(tpoGroup())) {
      if (s.end && (s.end < t0 || !O.singOld)) continue;
      const a = xAt(Math.max(s.from, t0)), b = s.end ? xAt(s.end) : pw; if (a !== null) { const q = {x:a, y:Y(s.hi + .5), w:Math.max(2, (b ?? pw) - a), h:(s.hi - s.lo + 1) * z.h}; rect(g, C.singles, O.singAlpha, q.x, q.y, q.w, q.h); spot('singles', 4, (x, y) => boxed(q, x, y, 2)); }
    }
    for (const q of S.zones) {
      if (!(q.kind === 'stack' ? O.stacked : O.unfinished) || q.i > to || q.end !== null && q.end < from) continue;
      const a = X(q.i) + z.w, b = q.end === null ? pw : X(q.end) + z.w / 2;
      if (q.kind === 'stack') { if (q.end !== null && !O.stackOld || O.stackSide === 'buy' && q.side < 0 || O.stackSide === 'sell' && q.side > 0) continue; const r = {x:a, y:Y(q.hi + .5), w:Math.max(1, b - a), h:(q.hi - q.lo + 1) * z.h}; rect(g, tint(q.side, 'stackBuy', 'stackSell'), O.stackAlpha, r.x, r.y, r.w, r.h); spot('stack', 4, (x, y) => boxed(r, x, y, 1)); }
      else { const y0 = Y(q.lo); seg(g, C.open, [[a, y0], [b, y0]], 1, [2, 3]); spot('imb', 1, (x, y) => x >= a && x <= b && Math.abs(y - y0) < 4); }
    }
    const levelNames = O.levels && drawLevels(g, keyLevels(false), Y, pw, ph, true);
    const cw = foot ? 5 : Math.max(1, Math.min(z.w * O.barWide / 100, 26 * O.barWide / 66));
    for (let i = from; i <= to; i++) {
      const b = bars[i], x = X(i), cx = foot ? x + 6 : x + z.w / 2; drawCandle(g, b, cx, cw, Y, bars[i - 1]);
      if (foot && !b.mins) drawFoot(g, b, flowOf(b, i, grp), x, z.w, Y, rowPx, lo, hi, grp);
    }
    spot(foot ? 'foot' : 'bars', 3, (x, y) => { const i = Math.floor((x - X(0)) / z.w), b = bars[i]; return x <= pw && !!b && y >= Y(b.h) - 3 && y <= Y(b.l) + 3 && (foot || Math.abs(x - X(i) - z.w / 2) <= Math.max(3, cw / 2 + 1)); });
    if (O.style === 'line') seg(g, C.closeLine, Array.from({length:to - from + 1}, (_, k) => [X(from + k) + (foot ? 6 : z.w / 2), Y(bars[from + k].c)]), 1.7);
    if (O.vwap) drawVwap(g, from, to, i => X(i) + z.w / 2, Y);
    const taken = [], numbers = O.big && drawBigs(g, xAt, Y, t0, t1, foot, taken, pw); drawSplits(g, ms => { const i = Math.floor(barAt(ms)); return i < from || i > to ? null : X(i) + (foot ? 6 : z.w / 2); }, Y, t0, pw, taken);
    if (O.absorb) held = drawAbsorbed(g, e => { const i = Math.floor(barAt(e.t)), b = bars[i]; return !b || i < from || i > to || !shown(e.t) ? null : [X(i) + (foot ? 6 : z.w / 2), e.side > 0 ? Math.max(Y(e.p), Y(b.l)) : Math.min(Y(e.p), Y(b.h)), i]; }, Y, t0, t1, pw, ph, taken, ms => X(barAt(ms))); if (numbers) numbers();
    for (const x of S.inds) if (x.on && x.out) { if (x.out.pane === 'chart') { plotSeries(g, x, from, to, X, z.w, v => Y(v / S.tick)); spot(x, 1, (px, py) => { const i = Math.floor((px - X(0)) / z.w); return px <= pw && x.out?.series.some(s => { const a = s.data[i - x.out.from], b = s.data[i + 1 - x.out.from]; return Number.isFinite(a) && py > Math.min(Y(a / S.tick), Y((b ?? a) / S.tick)) - 5 && py < Math.max(Y(a / S.tick), Y((b ?? a) / S.tick)) + 5; }); }); } drawMarks(g, x.out, from, to, i => X(i) + z.w / 2, Y); }
    if (levelNames) levelNames(taken);
    hit = drawNews(g, xAt, pw, ph);
    S.geo = {pw, ph, X:ms => X(barAt(ms)), T:x => momentAt((x - X(0)) / z.w), Y, P:y => S.mid + (ph / 2 - y) / z.h, h:z.h, w:z.w};
    drawDrawings(g); drawShared(g); const left = timed && S.frame.n > 1000 ? bars[lastI].t + S.frame.n - nowMs() : 0; indicatorTags(Y); priceMarks(g, Y, pw, ph, high, low, O.countdown && left > 0 ? [timeLeft(left)] : []);
  });
  { let y = ph; panes.forEach((p, k) => { const y0 = y, h = unit * sizes[k]; y += h; S.panes.push({id:p, y:y0, h}); drawPane(g, p, y0, h, from, to, X, z.w, pw, W); spot(p, 6, (px, py) => py >= y0 && py < y0 + h); }); }
  priceScale(g, Y, lo, hi, z.h, pw, ph, H - TIME); timeLine(g, W, H); font(g, O.axisNum); for (const m of marks) text(g, m.s, m.x, H - TIME / 2, m.day ? C.text : C.dim, 'center');
  const m = S.mouse;
  if (m && m.x < pw && m.y < H - TIME) {
    const mx = heldX(m.x); crossLines(g, mx, m.y < ph ? m.y : null, pw, H - TIME);
    const i = Math.floor((mx - X(0)) / z.w), b = bars[i]; crossLabels(g, mx < 0 || mx > pw ? null : mx, m.y < ph ? m.y : null, W, H, pw, Math.round(S.mid + (ph / 2 - m.y) / z.h), b ? b.t : timed ? momentAt(i) : null, !timed || S.frame.n < 6e4);
    barLegend(g, b ? i : lastI, pw, hit ? newsLine(hit) : held);
  } else barLegend(g, lastI, pw);
}
/* Fits the prices from low to high between the two margins. With a locked ratio only the middle moves. */
function fitPrices(z, low, high, ph) {
  const top = O.padTop / 100, room = Math.max(.1, 1 - top - O.padBottom / 100); if (O.view === 'bars' && O.lockRatio) { S.mid = (high - low + 1) * z.h > ph ? S.last[1] : (high + low) / 2; return; }
  z.h = clamp(ph * room / (high - low + 1), .002, 40); S.mid = high + .5 - ph * (.5 - top) / z.h;
}
const timeLeft = ms => { const s = Math.ceil(ms / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; };
/* Where the times stand on the scale. A new day shows its date instead. */
function timeMarks(from, to, X, w, sec) {
  const out = [], k = O.axisNum / 11 * G.theme.scale, step = Math.max(1, Math.ceil(76 * k / w)); let was = null, lx = -99;
  for (let i = Math.ceil(from / step) * step; i <= to; i += step) { const x = X(i) + w / 2; if (x < 24 || x - lx < 60 * k) continue; const t = S.bars[i].t, d = dayName(t), day = was !== null && d !== was; out.push({x, s:day ? d : clock(t, sec), day}); was = d; lx = x; } return out;
}
function drawCandle(g, b, cx, cw, Y, prev) {
  if (O.style === 'line') return;
  const up = O.colorBy === 'delta' && b.known ? b.d >= 0 : O.byPrev && prev ? b.c >= prev.c : b.c >= b.o, k = up ? 'up' : 'down', top = Math.min(Y(b.o), Y(b.c)), h = Math.max(1.5, Math.abs(Y(b.o) - Y(b.c))), hollow = O.style === 'hollow' && b.c >= b.o && cw >= 3, open = hollow || !O.bodyOn;
  g.fillStyle = C[k + 'Wick'];
  if (O.style === 'bars') { const t = Math.max(1, Math.min(2, cw / 5)); g.fillRect(cx - t / 2, Y(b.h), t, Math.max(1, Y(b.l) - Y(b.h))); g.fillRect(cx - cw / 2, Y(b.o) - t / 2, cw / 2, t); g.fillRect(cx, Y(b.c) - t / 2, cw / 2, t); return; }
  if (O.wickOn) { if (open) { g.fillRect(cx - .5, Y(b.h), 1, Math.max(0, top - Y(b.h))); g.fillRect(cx - .5, top + h, 1, Math.max(0, Y(b.l) - top - h)); } else g.fillRect(cx - .5, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h))); }
  if (!open) { g.fillStyle = C[k + 'Body']; g.fillRect(cx - cw / 2, top, cw, h); }
  const edge = hollow || O.edgeOn && (open || C[k + 'Edge'] !== C[k + 'Body']); if (!edge) return;
  if (cw >= 3) { g.strokeStyle = C[k + 'Edge']; g.strokeRect(cx - cw / 2 + .5, top + .5, Math.max(1, cw - 1), Math.max(1, h - 1)); } else if (open) { g.fillStyle = C[k + 'Edge']; g.fillRect(cx - cw / 2, top, cw, h); }
}
/* The heatmap colors from least to most, for a share between 0 and 1. */
const warm = k => { const at = clamp(k, 0, 1) * 2.999, i = at | 0; return mix(C['heat' + i], C['heat' + (i + 1)], at - i); };
function drawFoot(g, b, f, x, w, Y, rowPx, lo, hi, grp) {
  const mx = x + w / 2 + 4, hw = w / 2 - 9, px = Math.min(O.footSize, rowPx - 2), split = O.footStyle === 'split', shade = O.footColor; let most = 1;
  for (const r of f.rows.values()) most = Math.max(most, Math.abs(r[1] - r[0]));
  for (const [q, r] of f.rows) {
    const y0 = Y((q + 1) * grp - .5), y = y0 + rowPx / 2; if ((q + 1) * grp < lo || q * grp > hi) continue;
    const d = r[1] - r[0], total = r[0] + r[1] + r[2], fill = O.imbLook === 'fill', dim = Math.min(1, O.footAlpha), bi = O.imbalance && f.buys.has(q), si = O.imbalance && f.sells.has(q), v = O.footStyle === 'delta' ? d : total;
    rect(g, C.footRow, .74, mx - hw, y0, hw * 2, rowPx - 1);
    if (shade === 'volume') rect(g, warm(total / f.max), .75 * dim, mx - hw, y0, hw * 2, rowPx - 1);
    else if (shade === 'delta') rect(g, tint(d, 'footBuy', 'footSell'), Math.min(1, (.08 + .55 * Math.abs(d) / most) * O.footAlpha), mx - hw, y0, hw * 2, rowPx - 1);
    else if (shade === 'bars' && split) { rect(g, C.footSell, Math.min(1, .28 * O.footAlpha), mx - hw * r[0] / f.max, y0, hw * r[0] / f.max, rowPx - 1); rect(g, C.footBuy, Math.min(1, .28 * O.footAlpha), mx, y0, hw * r[1] / f.max, rowPx - 1); }
    else if (shade === 'bars') rect(g, tint(d, 'footBuy', 'footSell'), Math.min(1, .34 * O.footAlpha), mx - hw, y0, hw * 2 * Math.abs(v) / (O.footStyle === 'delta' ? most : f.max), rowPx - 1);
    if (split) {
      if (si && fill) rect(g, C.footSellImb, .5, mx - hw, y0, hw, rowPx - 1); if (bi && fill) rect(g, C.footBuyImb, .5, mx, y0, hw, rowPx - 1);
      font(g, px, si ? 700 : 400); if (r[0] || O.footZero) text(g, r[0], mx - 4, y, si && !fill ? C.footSellImb : C.footText, 'right'); font(g, px, bi ? 700 : 400); if (r[1] || O.footZero) text(g, r[1], mx + 4, y, bi && !fill ? C.footBuyImb : C.footText);
    } else {
      font(g, px, bi || si ? 700 : 400); text(g, O.footStyle === 'delta' ? signed(v) : short(v), mx, y, C.footText, 'center');
      if (bi) rect(g, C.footBuyImb, 1, mx + hw - 3, y0, 3, rowPx - 1); if (si) rect(g, C.footSellImb, 1, mx - hw, y0, 3, rowPx - 1);
    }
    if (q === f.poc && O.footBox) { g.strokeStyle = C.footPoc; g.strokeRect(mx - hw + .5, y0 + .5, hw * 2 - 1, rowPx - 2); }
  }
  if (O.footValue && f.rows.size) { const keys = [...f.rows.keys()], va = valueArea(new Map([...f.rows].map(([q, r]) => [q, r[0] + r[1] + r[2]])), Math.min(...keys), Math.max(...keys)); rect(g, C.footPoc, .9, mx + hw + 2, Y((va.vah + 1) * grp - .5), 2, (va.vah - va.val + 1) * rowPx); }
  if (O.footSum !== 'none') { let y = Y((Math.floor(b.l / grp)) * grp - .5) + 10; font(g, Math.min(12, px + 1), 600); if (O.footSum !== 'volume') { text(g, signed(b.d), mx, y, tint(b.d, 'deltaUp', 'deltaDown'), 'center'); y += 14; } if (O.footSum !== 'delta') text(g, short(b.v), mx, y, C.text, 'center'); }
}
const dayStart = to => { let i = to; while (i > 0 && S.bars[i - 1].day === S.bars[to].day) i--; return i; };
/* For every price row: contracts, bought minus sold, and how many of the contracts have a known side. */
function barInto(prof, b, grp) {
  const put = (q, v, d, k) => { const r = prof.get(q); r ? (r[0] += v, r[1] += d, r[2] += k) : prof.set(q, [v, d, k]); };
  if (b.mins) for (const r of b.mins) { const a = Math.floor(r[3] / grp), z = Math.floor(r[2] / grp), n = z - a + 1; for (let q = a; q <= z; q++) put(q, r[5] / n, (r[6] - r[7]) / n, (r[6] + r[7]) / n); }
  for (const [p, c] of b.cells) put(Math.floor(p / grp), c[0] + c[1] + c[2], c[1] - c[0], c[0] + c[1]);
}
/* A stretch that is over never changes, so its rows are kept. */
const keptRows = new Map();
function profileRows(from, to, grp) {
  const over = to < S.bars.length - 1, key = [S.gen, O.frame, O.hours, D.contract, S.bars[from].t, S.bars[to].t, grp].join(); if (over && keptRows.has(key)) return keptRows.get(key);
  const prof = new Map(); for (let i = from; i <= to; i++) barInto(prof, S.bars[i], grp); if (over) { if (keptRows.size > 60) keptRows.clear(); keptRows.set(key, prof); } return prof;
}
/* The same, counting only trades of at least this size. Fills of one order count together. It goes through every single trade,
   so the result is kept and only what is new is added. Minute history has no single trades and is left out. */
const largeRows = new Map();
function largeOnly(from, to, grp, least, most) {
  const t = D.trades, live = to === S.bars.length - 1, a = seek(t, S.bars[from].t), b = live ? t.length : seek(t, S.bars[to + 1].t), key = [a, live ? '' : b, grp, least, most, O.hours, O.combine && O.joinMs].join();
  let r = largeRows.get(key); if (!r || r.first !== t[0] || r.at > b) { if (largeRows.size > 11) largeRows.clear(); largeRows.set(key, r = {first:t[0], at:a, i0:a, sum:0, rows:new Map()}); }
  const close = z => { if (r.sum >= least && (!most || r.sum <= most)) for (let k = r.i0; k < z; k++) { const [ms, p, n, side] = t[k]; if (!shown(ms)) continue; const q = Math.floor(p / grp), o = r.rows.get(q), d = n * side, kn = side ? n : 0; o ? (o[0] += n, o[1] += d, o[2] += kn) : r.rows.set(q, [n, d, kn]); } r.i0 = z; r.sum = 0; };
  for (; r.at < b; r.at++) { const [ms, , n, side] = t[r.at], w = t[r.at - 1]; if (r.at > r.i0 && !(O.combine && side && w[3] === side && ms - w[0] <= O.joinMs)) close(r.at); r.sum += n; }
  if (!live && r.i0 < b) close(b); return r.rows;
}
/* Busy prices (hills) and thin prices (valleys between two hills), from the bars smoothed a little. */
function profileNodes(prof, lo, hi) {
  const n = hi - lo + 1; if (n < 12 || n > 4000) return [[], []]; const raw = Array.from({length:n}, (_, i) => prof.get(lo + i)?.[0] || 0), soft = Math.max(1, Math.round(n / 60)), near = Math.max(3, Math.round(n / 16));
  const v = raw.map((_, i) => { let a = 0, k = 0; for (let j = Math.max(0, i - soft); j <= Math.min(n - 1, i + soft); j++) { a += raw[j]; k++; } return a / k; }), top = Math.max(...v), high = [], low = [];
  for (let i = 1; i < n - 1; i++) {
    let max = true, min = true; for (let j = Math.max(0, i - near); j <= Math.min(n - 1, i + near); j++) { if (v[j] > v[i] || v[j] === v[i] && j < i) max = false; if (v[j] < v[i] || v[j] === v[i] && j < i) min = false; }
    if (max && v[i] > top * .25) high.push(lo + i); if (min && i >= near && i < n - near) low.push(lo + i);
  }
  return [high, low.filter(q => { const at = q - lo, a = Math.max(...v.slice(0, at)), b = Math.max(...v.slice(at + 1)); return v[at] < Math.min(a, b) * .5; })];
}
/* Ticks in one row: as many as the zoom needs, as many as you want, or so many that there are about the rows you asked for. */
function rowSize(from, to, h, o) {
  if (o.profBy === 'ticks' && o.profRow >= 1) return Math.round(o.profRow); if (o.profBy !== 'rows') return Math.max(1, nice(3 / h));
  let lo = Infinity, hi = -Infinity; for (let i = from; i <= to; i++) { const b = S.bars[i]; if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h; } return Math.max(1, Math.ceil((hi - lo + 1) / Math.max(1, o.profCount)));
}
/* How the busiest price and the value area moved while the profile was being built. Finished bars are counted once. */
const growing = new Map();
function profilePath(from, to, grp, share) {
  const last = S.bars.length - 1, key = [S.gen, O.frame, O.hours, D.contract, S.bars[from].t, grp, share].join(), step = Math.max(1, Math.ceil((to - from) / 300)); let r = growing.get(key);
  if (!r || r.step < step) { if (growing.size > 40) growing.clear(); growing.set(key, r = {at:from, step, rows:new Map(), list:[]}); }
  const now = rows => { let lo = Infinity, hi = -Infinity; const n = new Map(); for (const [q, v] of rows) { n.set(q, v[0]); if (q < lo) lo = q; if (q > hi) hi = q; } return valueArea(n, lo, hi, share); };
  for (; r.at <= to && r.at < last; r.at++) { barInto(r.rows, S.bars[r.at], grp); if ((r.at - from) % r.step === 0 && r.rows.size) r.list.push([r.at, now(r.rows)]); }
  const out = r.list.filter(p => p[0] <= to); if (to === last && r.at === last) { const rows = new Map([...r.rows].map(([q, v]) => [q, [...v]])); barInto(rows, S.bars[last], grp); if (rows.size) out.push([last, now(rows)]); } return out;
}
/* The rows a little evened out, for the eye only: POC and value area are always counted from the real numbers. */
function evened(prof, lo, hi, n) { const out = new Map(); for (let q = lo; q <= hi; q++) { let v = 0, d = 0, k = 0, m = 0; for (let j = Math.max(lo, q - n); j <= Math.min(hi, q + n); j++) { const r = prof.get(j); m++; if (r) { v += r[0]; d += r[1]; k += r[2]; } } if (v) out.set(q, [v / m, d / m, k / m]); } return out; }
/* Volume at each price, and how much more was bought or sold there. Everything starts at one upright line at ax:
   the volume on one side of it, the delta on the other side, or on top of the volume.
   way     1 when the volume grows to the right, -1 to the left
   vol del the longest bar of each, in pixels
   x0      where lines that are carried start; end(price, which) says where they stop
   at      the middle of bar i on the screen, for the lines that show how it was built
   Returns the outline of what was drawn, so that it can be clicked, and the prices of POC, VAH and VAL. */
function drawProfile(g, from, to, Y, h, o, {ax, way = 1, vol, del, x0 = ax, end, at, col = k => C[k]}) {
  const grp = rowSize(from, to, h, o), some = o.profMin > 1 || o.profMax > 0, real = some ? largeOnly(from, to, grp, o.profMin, o.profMax) : profileRows(from, to, grp); if (!real.size) return null;
  let lo = Infinity, hi = -Infinity, total = 0, net = 0; for (const [q, r] of real) { lo = Math.min(lo, q); hi = Math.max(hi, q); total += r[0]; net += r[1]; } const prof = o.profSoft >= 1 ? evened(real, lo, hi, Math.round(o.profSoft)) : real; let max = 1e-9, most = 1e-9; for (const r of prof.values()) { max = Math.max(max, r[0]); most = Math.max(most, Math.abs(r[1])); }
  const va = valueArea(new Map([...real].map(([q, r]) => [q, r[0]])), lo, hi, o.profVa / 100), rh = h * grp, apart = o.profGap && rh > 2.5 ? 1 : 0, bh = Math.max(1, rh - (rh > 4 ? 1 : 0)), vh = apart ? rh - 1 : rh + .3, y = q => Y((q + 1) * grp - .5), mid = q => y(q) + rh / 2, y0 = y(hi), y1 = y(lo) + rh, soft = o.profAlpha;
  const look = o.profLook, bars = look !== 'delta', over = look === 'delta' || o.profSide === 'over', back = look === 'both' && !over ? del : 0, side = d => col(d >= 0 ? 'profBuy' : 'profSell'), list = [...prof].filter(([q]) => y(q) < 1e4 && y(q) > -200).sort((a, b) => b[0] - a[0]), tip = ax + way * vol;
  const bar = (c, a, from, w, y, h) => rect(g, c, a * soft, way > 0 ? ax + from : ax - from - w, y, w, h), edge = r => bars ? r[0] / max * vol : Math.abs(r[1]) / most * vol;
  const poc = (va.poc + .5) * grp - .5, prices = {poc:Math.round(poc), vah:(va.vah + 1) * grp - 1, val:va.val * grp}, lines = [['profPoc', 'POC', poc, mid(va.poc), o.profPocW, o.profDash, prices.poc], ['profVah', 'VAH', prices.vah, y(va.vah), o.profVahW, o.profVahD, prices.vah], ['profVal', 'VAL', prices.val, y(va.val) + rh, o.profValW, o.profValD, prices.val]].map(l => [...l, Math.max(end(l[2], l[0]), ax, tip)]);
  if (o.profBox) rect(g, col('profValue'), .08, x0, y(va.vah), Math.max(lines[1][7], lines[2][7]) - x0, (va.vah - va.val + 1) * rh);
  if (bars) for (const [q, r] of list) {
    const part = r[0] / max, inside = q >= va.val && q <= va.vah, w = part * vol;
    if (look === 'split') { const s = (r[2] - r[1]) / 2 / max * vol, b = (r[2] + r[1]) / 2 / max * vol, a = inside ? .75 : .36; bar(col('profSell'), a, 0, s, y(q), vh); bar(col('profBuy'), a, s, b, y(q), vh); if (w - s - b > .5) bar(C.dim, .4, s + b, w - s - b, y(q), vh); }
    else if (look === 'side' || o.sideColor) bar(side(r[1]), inside ? .55 : .24, 0, w, y(q), vh);
    else { const k = clamp((part - .35) * 2.4, 0, 1), c = col('profValue'); bar(inside ? mix(mix(c, C.text, .35), c, k) : col('profOut'), inside ? .5 + .32 * k : .42, 0, w, y(q), vh); }
  }
  if (bars && o.profLine) { const at = w => ax + way * w; g.strokeStyle = mix(C.bg, C.text, .75); g.globalAlpha = .7 * soft; g.beginPath(); g.moveTo(ax, y0); let was = null; for (const [q, r] of list) { const x = at(r[0] / max * vol); if (was !== null && was - q > 1) { g.lineTo(ax, y(was) + rh); g.lineTo(ax, y(q)); } g.lineTo(x, y(q)); g.lineTo(x, y(q) + rh); was = q; } g.lineTo(ax, y1); g.stroke(); g.globalAlpha = 1; }
  if (look === 'delta') for (const [q, r] of list) bar(side(r[1]), .75, 0, Math.abs(r[1]) / most * vol, y(q), bh);
  if (look === 'both') for (const [q, r] of list) { const w = Math.abs(r[1]) / most * del; if (over) bar(side(r[1]), .9, 0, w, y(q), bh); else bar(side(r[1]), .85, -w, w, y(q), bh); }
  if (list.length) seg(g, C.dim, [[Math.round(ax) + .5, y0], [Math.round(ax) + .5, y1]]);
  const [high, low] = o.profNodes && bars ? profileNodes(prof, lo, hi) : [[], []], name = (s, x, y, c, right) => { font(g, 11, 600); const w = g.measureText(s).width + 6; rect(g, C.bg, .8, right ? x - w : x, y - 7, w, 14); text(g, s, (right ? x - w : x) + 3, y + .5, c); };
  for (const [nodes, s, c] of [[high, 'HVN', col('profValue')], [low, 'LVN', C.dim]]) for (const q of nodes) { if (Math.abs(q - va.poc) < 2 && s === 'HVN') continue; seg(g, c, [[ax, mid(q)], [tip, mid(q)]], 1.2, s === 'LVN' ? [2, 3] : []); name(s, tip, mid(q), c, way > 0); }
  // how it was built: only when every trade counts, otherwise it would show something else than the bars
  if (at && !some && bars && (o.profDevPoc || o.profDevVa)) { const path = profilePath(from, to, grp, o.profVa / 100), step = (f, c, w) => { const pts = []; path.forEach(([i, v], n) => { const x = at(i), yy = f(v); if (n) pts.push([x, pts[pts.length - 1][1]]); pts.push([x, yy]); }); if (pts.length > 1) seg(g, c, pts, w); }; if (o.profDevVa) { step(v => y(v.vah), col('profVah'), 1.1); step(v => y(v.val) + rh, col('profVal'), 1.1); } if (o.profDevPoc) step(v => mid(v.poc), col('profPoc'), 1.6); }
  const drawn = bars ? lines.filter(l => o[l[0]]) : [];
  for (const [k, , , yy, w, d, , stop] of drawn) { const c = col(k), a = way > 0 ? ax : Math.min(x0, tip); if (k === 'profPoc') { seg(g, c, [[ax, yy], [tip, yy]], w); const thin = Math.max(1, w * .6); if (way > 0) { if (stop > tip) styled(g, c, [[tip, yy], [stop, yy]], thin, d); } else { if (a < tip) styled(g, c, [[a, yy], [tip, yy]], thin, d); if (stop > ax) styled(g, c, [[ax, yy], [stop, yy]], thin, d); } } else styled(g, c, [[a, yy], [stop, yy]], w, d); }
  if (o.profNums && rh >= 11) { font(g, Math.min(12, rh - 2)); const as = o.profNumOf === 'share' ? v => (Math.abs(v) / total * 100).toFixed(1) + '%' : null; for (const [q] of list) { const r = real.get(q), at = mid(q) + .5, n = d => as ? (d < 0 ? '−' : '+') + as(d) : signed(Math.round(d)); if (!r) continue; if (bars) text(g, as ? as(r[0]) : short(Math.round(r[0])), ax + way * 4, at, C.text, way > 0 ? 'left' : 'right'); if (back) text(g, n(r[1]), ax - way * 4, at, C.text, way > 0 ? 'right' : 'left'); else if (!bars) text(g, n(r[1]), ax + way * 4, at, C.text, way > 0 ? 'left' : 'right'); } }
  if (bars) for (const [k, s, , yy, , , p, stop] of lines) { if (o.profTag) name(`${s} ${shownAs(p)}`, stop, yy, col(k), true); if (o.profAxis) putTag({y:yy, text:shownAs(p), bg:col(k), name:s}); }
  if (o.profSum) { font(g, 11.5, 600); const s = `Volume ${short(Math.round(total))}`, d = `Delta ${signed(Math.round(net))}`, w = g.measureText(s).width, wd = g.measureText(d).width, x = way > 0 ? ax : ax - w - wd - 18; rect(g, C.bg, .8, x, y1 + 5, w + wd + 18, 17); text(g, s, x + 4, y1 + 14, C.text); text(g, d, x + w + 14, y1 + 14, side(net)); }
  const shape = [[ax, y0]]; let was = null; for (const [q, r] of list) { const x = ax + way * Math.max(4, edge(r)); if (was !== null && was - q > 1) shape.push([ax, y(was) + rh], [ax, y(q)]); shape.push([x, y(q)], [x, y(q) + rh]); was = q; }
  for (const [q, r] of list.reverse()) { const x = ax - way * (back ? Math.max(4, Math.abs(r[1]) / most * del) : 0); shape.push([x, y(q) + rh], [x, y(q)]); } return {shape, ...prices};
}
/* When the price was back at p after bar i: the number of that bar, or null while it has not been. */
function backAfter(i, p) { for (let m = i + 1; m < S.bars.length; m++) if (S.bars[m].l <= p + .5 && S.bars[m].h >= p - .5) return m; return null; }
const weekOf = b => Math.floor((b.day + 3) / 7);
/* The stretches of bars that get a profile of their own: one, or every day, week or group of bars that is on screen. */
function profileSpans(from, to) {
  const b = S.bars, last = b.length - 1, kind = O.profFrom, day = i => [dayStart(i), i];
  if (kind === 'screen') return [[from, to]]; if (kind === 'day') return [day(to)]; if (kind === 'prior') { const a = dayStart(to); return a ? [day(a - 1)] : []; }
  if (kind === 'last') { let a = dayStart(to); for (let n = 1; n < O.profDays && a; n++) a = dayStart(a - 1); return [[a, to]]; }
  const n = Math.max(2, Math.round(O.profEvery)), same = kind === 'bars' ? (i, j) => Math.floor(i / n) === Math.floor(j / n) : kind === 'weeks' ? (i, j) => weekOf(b[i]) === weekOf(b[j]) : (i, j) => b[i].day === b[j].day, out = [];
  for (let e = to; e >= from && out.length < 80;) { let a = e, z = e; while (a && same(a - 1, e)) a--; while (z < last && same(z + 1, e)) z++; out.push([a, z]); e = a - 1; } return out.reverse();
}
const inParts = () => ['days', 'weeks', 'bars'].includes(O.profFrom);
/* The profile that belongs to the chart itself. */
function chartProfile(g, from, to, X, Y, h, pw) {
  const w = S.z.bars.w, both = O.profLook === 'both', parts = inParts(), way = O.profPlace === 'right' ? -1 : 1; S.profNow = null;
  for (const [a, b] of profileSpans(from, to)) {
    const x1 = X(a), x2 = X(b) + w, wide = Math.min(pw * O.profWidth / 100, parts ? (x2 - x1) * .94 : Infinity), share = both && O.profSide === 'left' ? O.profDelta / (100 + O.profDelta) : 0, del = both ? share ? wide * share : wide * O.profDelta / 100 : 0, vol = share ? wide - del : wide, room = share ? del : 0;
    const ax = parts ? way < 0 ? Math.min(x2, pw) - room - 1 : Math.max(x1, 0) + room : way < 0 ? pw - room - 1 : O.profPlace === 'start' && O.profFrom !== 'screen' ? Math.max(x1, room) : room, own = parts ? x2 : way < 0 ? pw : ax + vol;
    const end = p => { if (O.profCarry === 'own') return own; if (O.profCarry === 'all') return pw; const m = backAfter(b, p); return m === null ? pw : Math.max(own, X(m) + w / 2); };
    const r = drawProfile(g, a, b, Y, h, O, {ax, way, vol, del, x0:way < 0 ? parts ? Math.max(0, x1) : O.profCarry === 'own' ? ax - vol : 0 : ax, end, at:i => X(i) + w / 2}); if (!r) continue; S.profNow = r; spot('profile', 2, (x, y) => inside(r.shape, x, y));
  }
}
function drawVwap(g, from, to, X, Y) {
  let day = null, pv = 0, v = 0, pvv = 0, parts = []; const lines = []; S.vwapNow = null; S.vwapVals = {from, list:[]};
  const flush = () => {
    if (parts.length > 1) {
      const at = k => parts.map(([x, m, s]) => [x, Y(m + k * O.bandDev * s)]);
      if (O.bands) { if (O.bandFill) for (let k = O.bandN; k > 0; k--) { g.globalAlpha = .06; g.fillStyle = C.vwap; g.beginPath(); [...at(k), ...at(-k).reverse()].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); } for (let k = 1; k <= O.bandN; k++) for (const q of [k, -k]) { g.globalAlpha = [0, .55, .35, .25][k]; const l = at(q); seg(g, C.vwap, l, 1); lines.push(l); } }
      g.globalAlpha = 1; const l = at(0); seg(g, C.vwap, l, O.vwapWidth, DASH[O.vwapDash]); lines.push(l);
    }
    g.globalAlpha = 1; parts = [];
  };
  let i = from; const first = vwapDay(S.bars[from].t); while (i > 0 && vwapDay(S.bars[i - 1].t) === first) i--;
  for (; i <= to; i++) {
    const b = S.bars[i], d = vwapDay(b.t);
    if (d !== day) { flush(); day = d; [pv, v, pvv] = S.seed.get(day) || [0, 0, 0]; }
    pv += b.pv; v += b.v; pvv += b.pvv;
    if (i >= from && v) { const m = pv / v; S.vwapVals.list[i - from] = m; parts.push([X(i), m, Math.sqrt(Math.max(0, pvv / v - m * m))]); if (i === S.bars.length - 1) S.vwapNow = m; }
  }
  flush(); spot('vwap', 1, (x, y) => lines.some(l => onPath(l, x, y)));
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
/* The rows of the table under the bars: name, value, and whether it takes the color of the delta. */
const statRows = () => {
  const on = b => b.known, one = b => b.known && !b.mins;
  return [['stVol', 'Volume', b => short(b.v)], ['stBuy', 'Bought', b => on(b) ? short(b.buy) : '–'], ['stSell', 'Sold', b => on(b) ? short(b.sell) : '–'], ['stDelta', 'Delta', b => on(b) ? signed(b.d) : '–', true], ['stPct', 'Delta %', b => on(b) && b.v ? Math.round(b.d / b.v * 100) + '%' : '–', true], ['stMax', 'Max delta', b => one(b) ? signed(b.dMax) : '–'], ['stMin', 'Min delta', b => one(b) ? signed(b.dMin) : '–'],
    ['stCvd', 'CVD', (b, i) => { const e = (i < S.bars.length - 1 ? S.bars[i + 1].t : nowMs() + 1); return signed(deltaTo(e) - deltaTo(countFrom(e - 1, S.bars[0].t))); }], ['stTrades', 'Trades', b => b.mins ? '–' : short(b.n)]].filter(r => O[r[0]]).map(r => r.slice(1));
};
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
      const wide = Math.max(1, w * O.barWide / 100), pad = (w - wide) / 2, k = (h - (O.volNums && w >= 34 ? 18 : 8)) / max;
      for (let i = from; i <= to; i++) {
        const b = bars[i], n = b.v * k, x = X(i) + pad; if (O.volBy === 'split' && b.known) { const s = b.sell * k, u = b.buy * k; rect(g, C.volDown, .75, x, y0 + h - s, wide, s); rect(g, C.volUp, .75, x, y0 + h - s - u, wide, u); if (n - s - u > .5) rect(g, C.dim, .5, x, y0 + h - n, wide, n - s - u); }
        else rect(g, (O.volBy === 'delta' && b.known ? b.d >= 0 : b.c >= b.o) ? C.volUp : C.volDown, .6, x, y0 + h - n, wide, n); if (O.volNums && w >= 34) { font(g, 11); text(g, short(b.v), X(i) + w / 2, y0 + h - n - 7, C.text, 'center'); }
      }
      if (O.volAvg > 1) { const n = Math.round(O.volAvg), first = Math.max(0, from - n + 1), pts = []; let sum = 0; for (let i = first; i <= to; i++) { sum += bars[i].v; if (i - n >= first) sum -= bars[i - n].v; if (i >= from) pts.push([X(i) + w / 2, y0 + h - sum / Math.min(n, i + 1) * k]); } seg(g, C.vwap, pts, 1.5); }
    } else if (p === 'delta') {
      const part = O.deltaOf === 'share', of = (b, v) => part ? b.v ? v / b.v * 100 : 0 : v, range = O.deltaLook === 'range'; title = part ? 'Delta %' : 'Delta'; let max = 1; for (let i = from; i <= to; i++) if (bars[i].known) max = Math.max(max, Math.abs(of(bars[i], bars[i].d)), range ? Math.max(of(bars[i], bars[i].dMax), -of(bars[i], bars[i].dMin)) : 0); scale = '±' + (part ? Math.round(max) + '%' : short(max));
      const mid = y0 + h / 2, label = w >= 40 && O.deltaNums, wide = Math.max(1, w * O.barWide / 100), pad = (w - wide) / 2, k = (h / 2 - (label ? 15 : 4)) / max; seg(g, C.line, [[0, mid], [pw, mid]]); font(g, 11);
      for (let i = from; i <= to; i++) {
        const b = bars[i]; if (!b.known) continue; const v = of(b, b.d), n = Math.abs(v) * k, col = tint(b.d || 1, 'deltaUp', 'deltaDown'); if (range) rect(g, col, .75, X(i) + w / 2 - .5, mid - of(b, b.dMax) * k, 1, of(b, b.dMax - b.dMin) * k);
        rect(g, col, .75, X(i) + pad, b.d >= 0 ? mid - n : mid, wide, n); if (label) { const far = range ? b.d >= 0 ? of(b, b.dMax) * k : -of(b, b.dMin) * k : n; text(g, part ? Math.round(v) + '%' : signed(b.d), X(i) + w / 2, b.d >= 0 ? mid - far - 7 : mid + far + 8, C.text, 'center'); }
      }
    } else if (p === 'stats') {
      const rows = statRows(), row = h / Math.max(1, rows.length); title = w < 46 ? 'Zoom in' : ''; if (w < 46 || !rows.length) return;
      for (let i = from; i <= to; i++) { const b = bars[i]; font(g, Math.min(O.statNum, row - 3)); rows.forEach(([, f, color], k) => { const v = f(b, i); if (O.stColor && color && b.known) rect(g, tint(b.d, 'deltaUp', 'deltaDown'), .22, X(i) + 1, y0 + row * k, w - 2, row); text(g, v, X(i) + w / 2, y0 + row * (k + .5) + 1, C.text, 'center'); }); }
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
  if (p === 'stats' && w >= 46) { const rows = statRows(), row = h / Math.max(1, rows.length); font(g, Math.min(O.statNum, 12, row - 3)); rows.forEach(([s], k) => text(g, s, pw + 8, y0 + row * (k + .5) + 1, C.dim)); return; }
  clip(g, pw, y0, AXIS, h, () => { font(g, 11); text(g, title, pw + 8, y0 + 13, C.dim); text(g, scale, pw + 8, y0 + 28, C.text); });
}

/* ---- TPO ---- */
function drawTpo() {
  const [g, W, H] = fit(S.cv), z = S.z.tpo, list = S.tpo[O.tpoDay], pw = W - AXIS, ph = H - TIME - 20;
  S.spots = []; S.tags = []; S.panes = []; if (!list.length) return note(g, 'No session data yet. TPO needs past 1-minute bars or trades from the day session.', W, H);
  const grp = tpoGroup(), profs = list.map(s => tpoProfile(s, grp));
  const wide = profs.map((p, i) => O.tpoSplit ? list[i].periods.length : Math.max(...[...p.rows.values()].map(r => r.length)));
  S.pw = pw; if (S.refit) { S.refit = false; const s = list.slice(-3), n = Math.max(...wide.slice(-3)); z.w = clamp((pw - 120) / s.length / (n + 3), 3, 13); S.tx = 0; }
  const place = () => { const xs = []; let x = pw - 34 + S.tx; for (let i = list.length - 1; i >= 0; i--) { x -= Math.max(56, wide[i] * z.w); xs[i] = x; x -= 26; } return xs; }; let xs = place(); if (xs[0] > pw - 120) { S.tx -= xs[0] - pw + 120; xs = place(); }
  const seen = list.filter((_, i) => xs[i] < pw && xs[i] + Math.max(56, wide[i] * z.w) > 0), t = seen.length ? seen : list.slice(-1), low = Math.min(...t.map(x => x.lo)), high = Math.max(...t.map(x => x.hi)); if (S.auto || S.mid === null) fitPrices(z, low, high, ph);
  S.plotMid = ph / 2; const Y = p => ph / 2 - (p - S.mid) * z.h, half = ph / 2 / z.h, lo = Math.floor(S.mid - half) - 1, hi = Math.ceil(S.mid + half) + 1, rowPx = z.h * grp, letters = O.tpoLook === 'letters' ? rowPx >= 5 && z.w >= 4 : O.tpoLook === 'auto' && rowPx >= 8 && z.w >= 7, px = Math.min(13, rowPx, z.w * 1.35);
  const yOf = q => Y((q + 1) * grp - .5);
  clip(g, 0, 0, pw, ph, () => {
    watermark(g, pw, ph); if (O.gridV) upright(g, xs, ph, C.gridV, O.gridVW, O.gridVD); gridLines(g, Y, lo, hi, z.h, pw); if (O.breaks) upright(g, xs.slice(1).map(x => x - 16), ph, C.breaks, O.breaksW, O.breaksD);
    if (O.tpoExtend) for (const s of openSingles(grp)) {
      let n = s.end ? list.findIndex(q => q.end >= s.end) : -1; const a = xs[s.n] + wide[s.n] * z.w, b = n < 0 ? pw : xs[n];
      if (b > a) rect(g, C.tpoSingle, .13, a, Y(s.hi + .5), b - a, (s.hi - s.lo + 1) * z.h);
    }
    list.forEach((s, i) => {
      const p = profs[i], x0 = xs[i]; if (x0 > pw || x0 + Math.max(56, wide[i] * z.w) < 0) return;
      const single = new Set(p.singles.flatMap(([a, b]) => Array.from({length:b - a + 1}, (_, k) => a + k))), tail = new Set(p.tails.flatMap(([a, b]) => Array.from({length:b - a + 1}, (_, k) => a + k)));
      const full = {x:x0 - 12, y:yOf(p.hi), w:wide[i] * z.w + 16, h:(p.hi - p.lo + 1) * rowPx}; spot('tpo', 4, (x, y) => boxed(full, x, y)); if (O.tpoLine) { const y = yOf(p.poc) + rowPx / 2, at = p.poc * grp + (grp - 1) / 2, n = list.findIndex((q, k) => k > i && q.lo <= at && q.hi >= at); seg(g, C.tpoPoc, [[x0 + wide[i] * z.w + 4, y], [n < 0 ? pw : xs[n], y]], 1.2, [5, 4]); }
      if (O.tpoBox) rect(g, C.tpoValue, .07, x0 - 4, yOf(p.vah), wide[i] * z.w + 8, (p.vah - p.val + 1) * rowPx);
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
      const ib = s.periods.slice(0, 2).filter(Boolean); if (O.tpoHour && ib.length && s.periods[0]) { const a = Math.max(...ib.map(v => v.hi)), b = Math.min(...ib.map(v => v.lo)); rect(g, C.tpoHour, .9, x0 - 9, Y(a + .5), 3, (a - b + 1) * z.h); }
      if (O.tpoEnds) for (const [v, col] of [[s.open, C.text], [s.close, i === list.length - 1 ? tint(S.last[3] || 1, 'tagUp', 'tagDown') : C.tagDown]]) { g.fillStyle = col; const y = Y(v); g.beginPath(); g.moveTo(x0 - 12, y - 4); g.lineTo(x0 - 5, y); g.lineTo(x0 - 12, y + 4); g.fill(); }
    });
    S.geo = {pw, ph, X:null, T:null, Y, P:y => S.mid + (ph / 2 - y) / z.h, h:z.h, w:0};
    drawDrawings(g); drawShared(g); priceMarks(g, Y, pw, ph, high, low);
  });
  font(g, 11);
  clip(g, 0, ph, pw, H - ph, () => list.forEach((s, i) => { const at = new Date(s.day * DAY), d = (G.time.day ? at.toLocaleDateString([], {timeZone:'UTC', weekday:'short'}) + ' ' : '') + DATES[G.time.date][1](at.getUTCDate(), at.getUTCMonth() + 1, at.toLocaleDateString([], {timeZone:'UTC', month:'short'})); text(g, d, xs[i], ph + 12, C.text); text(g, `POC ${shownAs(profs[i].poc * grp)}`, xs[i], ph + 28, C.dim); }));
  seg(g, C.scaleLine, [[0, ph + .5], [W, ph + .5]]); priceScale(g, Y, lo, hi, z.h, pw, ph, ph);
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
const DRAW = {bars:drawBars, flow:() => drawFlow(), tpo:drawTpo}, drawView = () => { const was = S.geo; DRAW[O.view](); if (onLeft() && S.geo !== was) moveScale(S.cv, scaleAt()); };
