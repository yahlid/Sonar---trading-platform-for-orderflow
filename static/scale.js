'use strict';
/* What stands around the prices: the status line at the top left, grid, crosshair, watermark, and the price and time scales with their labels. */
const MARKETS = {NQ:'E-mini Nasdaq-100', MNQ:'Micro E-mini Nasdaq-100', ES:'E-mini S&P 500', MES:'Micro E-mini S&P 500', CL:'Crude Oil', GC:'Gold'};
/* A price the way this chart shows it. fmt() in draw.js always gives the exact price, for everything you can copy or type. */
const shownAs = p => O.digits === 'auto' ? fmt(p) : (p * S.tick).toFixed(+O.digits);
/* Lines you can choose the look of: solid, dashed or dotted, in any thickness. */
const PATTERN = [[], [5, 4], [1.5, 3.5]], styled = (g, color, pts, w = 1, d = 0) => seg(g, color, pts, w, PATTERN[d].map(n => n * Math.max(1, w * .7)));
const onLeft = () => O.side === 'left';

/* ---- dates and times, the same for the whole program ---- */
const cleanTime = t => ({h12:!!t?.h12, day:t?.day !== false, date:Object.hasOwn(DATES, t?.date) ? t.date : 'dMy'});
const monthOf = ms => dateText(ms, {month:'short'}), dayParts = ms => { const d = inZone(ms); return [d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()]; };
/* name: [whole date, without the year] */
const DATES = {
  dMy:[(d, m, y, mon) => `${d} ${mon} '${two(y % 100)}`, (d, m, mon) => `${d} ${mon}`], dMY:[(d, m, y, mon) => `${d} ${mon} ${y}`, (d, m, mon) => `${d} ${mon}`], Mdy:[(d, m, y, mon) => `${mon} ${d}, ${y}`, (d, m, mon) => `${mon} ${d}`],
  ymd:[(d, m, y) => `${y}-${two(m)}-${two(d)}`, (d, m) => `${two(m)}-${two(d)}`], dmy:[(d, m, y) => `${two(d)}/${two(m)}/${two(y % 100)}`, (d, m) => `${two(d)}/${two(m)}`], mdy:[(d, m, y) => `${two(m)}/${two(d)}/${two(y % 100)}`, (d, m) => `${two(m)}/${two(d)}`]
};
const fullDate = (ms, kind = G.time.date) => { const [d, m, y] = dayParts(ms); return (G.time.day ? dateText(ms, {weekday:'short'}) + ' ' : '') + DATES[kind][0](d, m, y, monthOf(ms)); };
const dayName = ms => { const [d, m] = dayParts(ms); return DATES[G.time.date][1](d, m, monthOf(ms)); };

/* ---- the status line ----
   Which market and bars this is, and the numbers under the pointer. Each part is a text or [text, color]. Details are dropped from the end when the chart is narrow.
   rows: the indicators, one below the other: {id, name, inputs, values}. more: an extra line, for a mark you point at. */
function titleHere() { const c = D.contract || D.root, n = MARKETS[D.root] || D.root; return `${{contract:c, root:D.root, name:n, both:`${c}, ${n}`}[O.slName]}  ${O.view === 'bars' ? O.frame : VIEWS[O.view]}`; }
function legend(g, parts, w, more, rows = []) {
  const gap = 12, room = w - 60, back = O.slBack ? O.slBackA : 0; let x = 12, y = 16.5; parts = parts.map(p => [p].flat());
  font(g, 13, 600); const name = O.slTitle ? titleHere() : '', wide = name ? g.measureText(name).width + gap : 0; font(g, 12.5); const ws = parts.map(([s]) => g.measureText(s).width); while (parts.length && wide + ws.reduce((a, b) => a + b + gap, 0) > room) { parts.pop(); ws.pop(); }
  const long = wide + ws.reduce((a, b) => a + b + gap, 0); if (long) { rect(g, C.bg, back, 6, 5, long, 22); font(g, 13, 600); text(g, name, x, y); x += wide; font(g, 12.5); parts.forEach(([s, col], i) => { text(g, s, x, y, col || C.dim); x += ws[i] + gap; }); } else y -= 21;
  for (const r of rows) {
    const say = [...(O.slInds ? [[r.name, C.text], ...(O.slInputs && r.inputs ? [[r.inputs, C.dim]] : [])] : []), ...(O.slValues ? r.values : [])]; if (!say.length) continue;
    font(g, 11.5); const wide = say.map(([s]) => g.measureText(s).width); while (say.length > 1 && wide.reduce((a, b) => a + b + 8, 0) > room) { say.pop(); wide.pop(); }
    y += 20; const box = {x:6, y:y - 10, w:wide.reduce((a, b) => a + b + 8, 4), h:20}; rect(g, C.bg, back, box.x, box.y, box.w, box.h); let at = 12; say.forEach(([s, c], i) => { text(g, s, at, y, c); at += wide[i] + 8; }); S.spots.push({id:r.id, rank:-1, hit:(a, b) => boxed(box, a, b)});
  }
  if (more) { const s = more.join('   '); font(g, 12.5); y += 24; rect(g, C.bg, .92, 6, y - 11, g.measureText(s).width + 14, 22); text(g, s, 12, y); }
}
/* The indicators on the chart that have a value to show at bar i. */
function statusRows(i) {
  if (!O.slInds && !O.slValues || S.pw < 420) return []; const rows = [], b = S.bars[i];
  if (O.vwap && S.vwapVals && b) { const v = S.vwapVals.list[i - S.vwapVals.from]; if (v) rows.push({id:'vwap', name:'VWAP', inputs:{full:'session', day:'day', week:'week'}[O.vwapFrom], values:[[shownAs(v), C.vwap]]}); }
  if (O.profile && O.profLook !== 'delta' && S.profNow) { const p = S.profNow; rows.push({id:'profile', name:'Volume profile', inputs:O.profVa + '%', values:[['POC ' + shownAs(p.poc), C.profPoc], ['VAH ' + shownAs(p.vah), C.profVah], ['VAL ' + shownAs(p.val), C.profVal]]}); }
  for (const x of S.inds) if (x.on && x.out?.pane === 'chart') rows.push({id:x, name:x.name, inputs:(x.out.inputs || []).map(q => q.value).join(' '), values:x.out.series.map(s => { const v = s.data[i - x.out.from]; return Number.isFinite(v) && [O.digits === 'auto' ? v.toFixed(2) : v.toFixed(+O.digits), hueOf(x, s)]; }).filter(Boolean)});
  return rows;
}
const hueOf = (ind, s) => ind.colors[s.name] || s.color || C.accent;
function barLegend(g, i, w, more) {
  const b = S.bars[i], up = b.c >= b.o, col = up ? C.upWick : C.downWick, v = (k, p) => [`${k} ${shownAs(p)}`, col], was = S.bars[i - 1], d = was ? b.c - was.c : null;
  legend(g, [...(O.slOhlc ? [v('O', b.o), v('H', b.h), v('L', b.l), v('C', b.c)] : []), ...(O.slChange && d !== null ? [[`${d > 0 ? '+' : ''}${shownAs(d)} (${d > 0 ? '+' : ''}${(d / was.c * 100).toFixed(2)}%)`, d >= 0 ? C.upWick : C.downWick]] : []), ...(O.slVol ? [[`Vol ${short(b.v)}`, C.text]] : []), ...(O.slDelta ? [b.known ? [`Delta ${signed(b.d)}`, tint(b.d, 'deltaUp', 'deltaDown')] : ['Delta not available']] : [])], w, more, statusRows(i));
}

/* ---- grid, session breaks, watermark, crosshair ---- */
function gridLines(g, Y, lo, hi, h, w, show = O.grid) { if (!show) return; const every = nice(44 / h); for (let p = Math.ceil(lo / every) * every; p <= hi; p += every) styled(g, C.line, [[0, Y(p)], [w, Y(p)]], O.gridW, O.gridD); }
const upright = (g, xs, h, color, w, d) => { for (const x of xs) styled(g, color, [[Math.round(x) + .5, 0], [Math.round(x) + .5, h]], w, d); };
function watermark(g, w, h) { if (!O.water) return; const px = clamp(w / 14, 18, 74); g.save(); font(g, px, 600); text(g, `${D.contract || D.root}, ${O.view === 'bars' ? O.frame : VIEWS[O.view]}`, w / 2, h / 2 - px * .3, C.water, 'center'); font(g, px * .36); text(g, MARKETS[D.root] || '', w / 2, h / 2 + px * .55, C.water, 'center'); g.restore(); }
const crossLines = (g, x, y, w, h) => { if (x !== null) styled(g, C.cross, [[Math.round(x) + .5, 0], [Math.round(x) + .5, h]], O.crossW, O.crossD); if (y !== null) styled(g, C.cross, [[0, Math.round(y) + .5], [w, Math.round(y) + .5]], O.crossW, O.crossD); };
/* The vertical line of the crosshair can be locked to a moment, from the right-click menu. */
let heldAt = null; const heldX = x => heldAt === null || !S.geo.X ? x : S.geo.X(heldAt);
/* The pointer's price and time, each centered on its line, on the scales. Beside the price stands the plus button. */
const plusX = ax => onLeft() ? 2 : ax - 20;
function crossLabels(g, x, y, W, H, ax, p, ms, extra) {
  if (y !== null) {
    rect(g, C.crossTag, 1, ax, y - 9, AXIS, 18); font(g, 12, 600); text(g, shownAs(p), ax + 8, y + .5, ink(C.crossTag));
    if (O.plus) { const l = plusX(ax), m = l + 9; g.fillStyle = C.crossTag; g.beginPath(); g.roundRect(l, y - 9, 18, 18, 3); g.fill(); seg(g, ink(C.crossTag), [[m - 4, y], [m + 4, y]], 1.6); seg(g, ink(C.crossTag), [[m, y - 4], [m, y + 4]], 1.6); }
  }
  if (ms === null || x === null) return; const s = `${fullDate(ms)}  ${clock(ms, extra)}`; font(g, 12, 600); const w = g.measureText(s).width + 16, l = clamp(x - w / 2, 0, W - w); rect(g, C.crossTag, 1, l, H - TIME + 2, w, TIME - 4); text(g, s, l + w / 2, H - TIME / 2 + .5, ink(C.crossTag), 'center');
}

/* ---- the price scale ----
   Everything that wants a label on it calls putTag while it is drawn. They are laid out together at the end, so that none covers another.
   y, text, bg; name: stands on the chart in front of it; more: smaller lines under it; first: stays where it is, the others make room */
const putTag = t => S.tags.push(t);
function layTags(H0) {
  const high = t => 18 + 15 * (t.more?.length || 0), list = S.tags.filter(t => t.y > 0 && t.y < H0).map(t => ({...t, top:t.y - 9})); S.tags = []; if (!O.noOverlap || list.length < 2) return list;
  const base = list.find(t => t.first) || list.reduce((a, b) => Math.abs(a.y - H0 / 2) < Math.abs(b.y - H0 / 2) ? a : b), rest = list.filter(t => t !== base).sort((a, b) => a.y - b.y); let up = base.top, down = base.top + high(base);
  for (const t of rest.filter(t => t.y < base.y).reverse()) { t.top = Math.min(t.top, up - high(t)); up = t.top; } for (const t of rest.filter(t => t.y >= base.y)) { t.top = Math.max(t.top, down); down = t.top + high(t); } return list;
}
function priceScale(g, Y, lo, hi, h, ax, H0, H) {
  const tags = layTags(H0), every = nice(44 / h), line = onLeft() ? ax + AXIS - .5 : ax + .5; seg(g, C.scaleLine, [[line, 0], [line, H]]); font(g, O.axisNum); const half = O.axisNum * .55;
  for (let p = Math.ceil(lo / every) * every; p <= hi; p += every) { const y = Y(p); if (y > 8 && y < H0 - 6 && !tags.some(t => y + half > t.top && y - half < t.top + 18 + 15 * (t.more?.length || 0))) text(g, shownAs(p), ax + 8, y, C.dim); }
  for (const t of tags) {
    if (t.text) { rect(g, t.bg, 1, ax, t.top, AXIS, 18); font(g, 12, 600); text(g, t.text, ax + 8, t.top + 9.5, ink(t.bg)); }
    if (t.more?.length) { rect(g, C.bg, 1, ax, t.top + (t.text ? 18 : 2), AXIS, 15 * t.more.length); font(g, 11); t.more.forEach((s, i) => text(g, s, ax + 8, t.top + (t.text ? 26 : 10) + 15 * i, C.dim)); }
    if (t.name) { font(g, 12, 600); const w = g.measureText(t.name).width + 12, x = onLeft() ? 1 : ax - w - 1; rect(g, t.bg, 1, x, t.top, w, 18); text(g, t.name, x + w / 2, t.top + 9.5, ink(t.bg), 'center'); }
  }
}
const timeLine = (g, W, H) => seg(g, C.scaleLine, [[0, H - TIME + .5], [W, H - TIME + .5]]);
/* The lines and labels everybody can switch on: last price, the close of the day before, high and low on screen, best bid and ask. */
const lastClose = () => dayLevels().find(l => l[1] === 'Prior close')?.[2];
function priceMarks(g, Y, pw, ph, high, low, more = []) {
  const p = S.last[1], y = Y(p), col = S.last[3] >= 0 ? C.tagUp : C.tagDown, was = (O.prevTag || O.prevLine || O.lastShow === 'both') ? lastClose() : undefined, mark = (v, on, tagOn, color, w, d, name) => { const q = Y(v); if (!(q > 0 && q < ph)) return; if (on) styled(g, color, [[0, q], [pw, q]], w, d); if (tagOn) putTag({y:q, text:shownAs(v), bg:color, name}); };
  if (was !== undefined) mark(was, O.prevLine, O.prevTag, C.prevClose, O.prevW, O.prevD, 'Prev close');
  if ((O.hlTag || O.hlLine) && high !== undefined && high >= low) { mark(high, O.hlLine, O.hlTag, C.highLow, O.hlW, O.hlD, 'High'); mark(low, O.hlLine, O.hlTag, C.highLow, O.hlW, O.hlD, 'Low'); }
  if (O.baTag || O.baLine) for (const [q, c, n] of [[D.bids[0]?.[0], C.bidLine, 'Bid'], [D.asks[0]?.[0], C.askLine, 'Ask']]) if (q !== undefined) mark(q, O.baLine, O.baTag, c, O.baW, O.baD, n);
  if (!(y > 0 && y < ph)) return; if (O.view === 'bars' ? O.lastLine : O.lastLineF) styled(g, C.priceLine, [[0, y], [pw, y]], O.lastW, O.lastD);
  if (O.lastShow === 'both' && was) more = [`${p >= was ? '+' : ''}${((p - was) / was * 100).toFixed(2)}%`, ...more]; if (O.lastTag || O.nameTag || more.length) putTag({y, text:O.lastTag ? shownAs(p) : '', bg:col, name:O.nameTag ? D.root : '', more, first:true});
}
/* Values of the indicators on the scale. */
function indicatorTags(Y) {
  if (O.vwap && (O.vwapTag || O.indTag !== 'none') && S.vwapNow) putTag({y:Y(S.vwapNow), text:shownAs(Math.round(S.vwapNow)), bg:C.vwap, name:O.indTag === 'both' ? 'VWAP' : ''}); if (O.indTag === 'none') return;
  for (const x of S.inds) if (x.on && x.out?.pane === 'chart') for (const s of x.out.series) { const v = s.data[s.data.length - 1]; if (Number.isFinite(v)) putTag({y:Y(v / S.tick), text:v.toFixed(O.digits === 'auto' ? 2 : +O.digits), bg:hueOf(x, s), name:O.indTag === 'both' ? x.name : ''}); }
}
/* With the prices on the left the finished picture is turned: the strip with the prices goes in front, the chart moves to the right.
   Everything else keeps counting as if the prices were on the right, and seat() turns the place of the pointer the same way. */
let turned = null;
function moveScale(cv, ax) {
  const d = devicePixelRatio || 1, a = Math.round(ax * d), n = Math.round(AXIS * d), H = cv.height, g = cv.getContext('2d'); turned ||= document.createElement('canvas'); if (turned.width < a + n || turned.height < H) { turned.width = Math.max(turned.width, a + n); turned.height = Math.max(turned.height, H); }
  const t = turned.getContext('2d'); t.clearRect(0, 0, a + n, H); t.drawImage(cv, 0, 0, a + n, H, 0, 0, a + n, H); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, a + n, H); g.drawImage(turned, a, 0, n, H, 0, 0, n, H); g.drawImage(turned, 0, 0, a, H, n, 0, a, H); g.restore();
}
const scaleAt = () => S.geo?.ax ?? S.geo?.pw ?? S.pw, seat = x => { const ax = scaleAt(); return !onLeft() || ax === undefined ? x : x < AXIS ? ax + x : x < ax + AXIS ? x - AXIS : x; };
