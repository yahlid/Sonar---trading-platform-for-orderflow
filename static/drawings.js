'use strict';
/* The drawing engine: placing, moving, choosing, changing and saving drawings. The tools themselves are in tools.js.
   Every point is a time and a price, so a drawing stays put on every timeframe and is shared by all charts of the same market. */
const HAND = new Set(['cross', 'arrowhead', 'eraser']), DASH = [[], [7, 5], [1.5, 4]];
let tool = null, sign = '👍', draft = null, picked = null, moving = null, hover = null, over = null, measured = null, clipBoard = null;
const drawingList = () => G.drawings[D.root] ||= [];

/* ---- what can be changed ---- */
const FIELD = {
  color:['Color', 'color'], fill:['Fill color', 'color'], ink:['Text color', 'color'], width:['Thickness', 'range', 1, 24, 1], dash:['Line', 'choice', [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']]], alpha:['Fill strength', 'range', 0, .6, .02],
  left:['Extend to the left', 'check'], right:['Extend to the right', 'check'], arrow:['Arrow at the end', 'check'], label:['Show the value', 'check'], prices:['Show prices', 'check'], flip:['Turn around', 'check'], middle:['Middle line', 'check'], grid:['Grid', 'check'], fan:['Fan', 'check'], arcs:['Arcs', 'check'], closed:['Close the shape', 'check'], bold:['Bold', 'check'], back:['Background', 'check'],
  bands:['Bands', 'check'], money:['Show the money', 'check'], profPoc:['POC', 'check'], profVah:['Value area high', 'check'], profVal:['Value area low', 'check'], profLine:['Outline', 'check'], text:['Text', 'text'], table:['Rows, with a comma between columns', 'text'],
  size:['Text size', 'number', 8, 60, 1], lots:['Contracts', 'number', 1, 1000, 1], dev:['Deviations', 'number', .1, 10, .1], share:['Width in %', 'range', 5, 100, 1], soft:['Strength', 'range', .1, 1, .05], swing:['Swing in ticks', 'number', 0, 1000, 1], levels:['Levels', 'levels'],
  profLook:['Show', 'choice', [['both', 'Volume and delta'], ['volume', 'Volume'], ['delta', 'Delta'], ['split', 'Bought and sold'], ['side', 'Volume by stronger side']]],
  profFace:['Starts at', 'choice', [['start', 'The first line'], ['end', 'The second line']]], profSide:['Delta goes', 'choice', [['left', 'Beside the volume'], ['over', 'On top of the volume']]], profDelta:['Delta width in %', 'range', 5, 200, 5], profVa:['Value area in %', 'number', 10, 99, 1], profBy:['Rows', 'choice', [['auto', 'Automatic'], ['rows', 'Number of rows'], ['ticks', 'Ticks per row']]], profCount:['Number of rows', 'number', 4, 1000, 1], profRow:['Ticks per row', 'number', 0, 1000, 1], profMin:['Trades from (contracts, 0 = all)', 'number', 0, 100000, 1], profMax:['Trades up to (0 = no limit)', 'number', 0, 100000, 1], profAlpha:['Strength', 'range', .1, 1, .05],
  profPocW:['POC thickness', 'range', 1, 8, 1], profDash:['Carried POC', 'choice', [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']]], profVahW:['Thickness', 'range', 1, 8, 1], profVahD:['Line', 'choice', [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']]], profValW:['Thickness', 'range', 1, 8, 1], profValD:['Line', 'choice', [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']]], profAxis:['Prices on the price scale', 'check'], profDevPoc:['How the POC moved', 'check'], profDevVa:['How the value area moved', 'check'], profGap:['Space between the rows', 'check'], profSoft:['Smooth the shape', 'range', 0, 8, 1], profNumOf:['Numbers as', 'choice', [['contracts', 'Contracts'], ['share', '% of all volume']]], profTouch:['Carry the POC until the price comes back', 'check'], profBox:['Shade the value area', 'check'], profNodes:['Mark busy and thin prices (HVN, LVN)', 'check'], profNums:['Numbers in the rows', 'check'], profTag:['Prices at POC, VAH and VAL', 'check'], profSum:['Total volume and delta', 'check'], profEdge:['Lines at the start and end', 'check'], profLive:['Keep the end at the last bar', 'check'], sideColor:['Color the volume by the stronger side', 'check'],
  cValue:['Value area', 'color', 'profValue'], cOut:['Outside it', 'color', 'profOut'], cPoc:['POC', 'color', 'profPoc'], cVah:['Value area high', 'color', 'profVah'], cVal:['Value area low', 'color', 'profVal'], cBuy:['Delta, bought', 'color', 'profBuy'], cSell:['Delta, sold', 'color', 'profSell'], bandN:['How many bands', 'number', 1, 3, 1]
};
const ZERO = {color:'', range:.14, check:false, choice:0, number:12, text:'', levels:[]};
const fieldsOf = type => [...(TOOL[type].plain ? [] : ['color']), ...TOOL[type].set];
function plainStyle(type) { const t = TOOL[type], out = {color:C.draw || '#8fb4e0'}; for (const k of t.set) out[k === 'table' ? 'text' : k] = ZERO[FIELD[k][1]]; return Object.assign(out, JSON.parse(JSON.stringify(t.def))); }
function cleanStyle(type, s) {
  const out = plainStyle(type); if (!s || typeof s !== 'object') return out; if (type === 'range') s = newProfile(s);
  for (const k of [...fieldsOf(type), ...Object.keys(out)]) {
    const v = s[k], f = FIELD[k]; if (v === undefined || !f && k !== 'text') continue; const [, kind, a, b] = f || ['', 'text'];
    if (kind === 'color') { if (COLOUR.test(v) || (k === 'fill' || a) && v === '') out[k] = v; } else if (kind === 'check') out[k] = !!v; else if (kind === 'range' || kind === 'number') { if (Number.isFinite(v)) out[k] = clamp(v, a, b); }
    else if (kind === 'choice') { if (a.some(q => q[0] === v)) out[k] = v; } else if (kind === 'text') out.text = String(v).slice(0, 600);
    else if (kind === 'levels' && Array.isArray(v)) out[k] = v.slice(0, 30).filter(l => Number.isFinite(l?.[0]) && COLOUR.test(l[1])).map(l => [l[0], l[1], !!l[2]]);
  }
  return out;
}
const OLD = {hline:'hline', ray:'hray', vline:'vline', trend:'trend', box:'rect', retrace:'fib', range:'range', note:'note'};
function cleanDrawing(d) {
  const old = d?.a && !d.pts, type = old ? OLD[d.type] : d?.type, t = Object.hasOwn(TOOL, type) && type !== 'ruler' && TOOL[type]; if (!t) return null;
  const pts = (old ? t.n === 1 ? [d.a] : [d.a, d.b] : Array.isArray(d.pts) ? d.pts : []).slice(0, 600).filter(p => Number.isFinite(p?.t) && Number.isFinite(p?.p)).map(p => ({t:p.t, p:p.p})); if (!pts.length || t.n > 0 && pts.length < t.n) return null;
  const out = {type, pts, ...cleanStyle(type, d)}; if (d.locked) out.locked = true; if (d.hidden) out.hidden = true;
  if (type === 'long' || type === 'short') { if (pts.length < 3) return null; } if (type === 'barspattern') { if (!Array.isArray(d.data)) return null; out.data = d.data.slice(0, 301).filter(r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite)); }
  return out;
}
function cleanDrawings(all) { const out = {}; for (const [root, list] of Object.entries(all || {})) if (/^[A-Z0-9]{1,6}$/.test(root) && Array.isArray(list)) out[root] = list.slice(0, 500).map(cleanDrawing).filter(Boolean); return out; }
const STARRED = ['trend', 'hline', 'hray', 'long', 'short', 'range', 'prices', 'dates', 'rect', 'path'];
/* What is remembered about the tools: the last look of each, templates, stars, and the switches at the bottom of the bar. */
function cleanTools(t) {
  const ok = k => Object.hasOwn(TOOL, k) && k !== 'ruler', by = (o, f) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ok(k)).map(([k, v]) => [k, f(k, v)]));
  return {look:by(t?.look, cleanStyle), sets:by(t?.sets, (k, v) => Object.fromEntries(Object.entries(v || {}).slice(0, 40).map(([n, s]) => [n.slice(0, 30), cleanStyle(k, s)]))), stars:Array.isArray(t?.stars) ? [...new Set(t.stars.filter(ok))] : [...STARRED],
    last:Object.fromEntries(TOOL_GROUPS.map(([g, , rows]) => { const all = rows.flatMap(r => r[1]); return [g, all.includes(t?.last?.[g]) ? t.last[g] : all[0]]; })), hand:HAND.has(t?.hand) ? t.hand : 'cross', magnet:t?.magnet !== false, keep:!!t?.keep, lock:!!t?.lock, hide:false,
    bar:{on:t?.bar?.on !== false, x:+t?.bar?.x || 0, y:+t?.bar?.y || 0}};
}

/* ---- the pen ---- */
function pen(g, d, on, near) {
  const v = S.geo, hit = {d, segs:[], solids:[], areas:[], p:[]}, k = {g, d, on, over:near, v, W:v.pw, H:v.ph, hit, p:d.pts.map(q => [v.X ? v.X(q.t) : v.pw / 2, v.Y(q.p)])}; hit.p = k.p;
  const real = pts => pts.length && pts.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1])), trace = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
  k.line = (pts, o = {}) => { if (!real(pts)) return; const w = o.width || d.width || 1; g.globalAlpha = o.soft === true ? .45 : o.soft || 1; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = o.color || d.color; g.lineWidth = w; g.setLineDash(DASH[o.dash ?? d.dash ?? 0].map(n => n * Math.max(1, w * .6))); trace(pts); g.stroke(); g.setLineDash([]); g.lineWidth = 1; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.globalAlpha = 1; hit.segs.push([pts, w]); };
  k.area = (pts, a = d.alpha ?? .14, color = d.fill || d.color, free) => { if (!a || !real(pts)) return; g.globalAlpha = a; g.fillStyle = color; trace(pts); g.closePath(); g.fill(); g.globalAlpha = 1; if (a > .9) hit.solids.push(pts); else if (!free) hit.areas.push(pts); };
  k.solid = (x, y, w, h) => hit.solids.push(box2([x, y], [x + w, y + h]));
  k.head = (a, b, col = d.color, n = 11) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), w = Math.max(d.width || 1, 1.5); k.line([[b[0] - Math.cos(t - .5) * n, b[1] - Math.sin(t - .5) * n], b, [b[0] - Math.cos(t + .5) * n, b[1] - Math.sin(t + .5) * n]], {color:col, width:w, dash:0}); };
  k.quiet = pairs => { if (on) for (const p of pairs) k.line(p, {width:1, dash:2, soft:true}); };
  k.say = (s, x, y, o = {}) => {
    const size = o.size || d.size || 12; font(g, size, o.weight || 400); let rows = String(s).split('\n'); if (o.wrap) rows = rows.flatMap(r => { const out = ['']; for (const w of r.split(' ')) { const t = out[out.length - 1]; if (t && g.measureText(t + ' ' + w).width > o.wrap) out.push(w); else out[out.length - 1] = t ? t + ' ' + w : w; } return out; });
    const lh = size * G.theme.scale * 1.36, pad = o.pad ?? (o.bg ? 5 : 2), w = Math.max(...rows.map(r => g.measureText(r).width)) + pad * 2, h = rows.length * lh + (o.bg ? pad : 0), align = o.align || 'center', bx = (align === 'left' ? x : align === 'right' ? x - w : x - w / 2) + (o.shift || 0), by = o.base === 'above' ? y - h : o.base === 'below' ? y : y - h / 2, r = {x:bx, y:by, w, h};
    if (o.measure) return r; if (o.bg) { g.globalAlpha = o.bg === C.bg ? .92 : 1; g.fillStyle = o.bg; g.beginPath(); g.roundRect(bx, by, w, h, o.round || 4); g.fill(); g.globalAlpha = 1; }
    rows.forEach((q, i) => text(g, q, align === 'center' ? bx + w / 2 : bx + pad, by + (h - rows.length * lh) / 2 + (i + .5) * lh, o.color || (o.bg ? o.bg === C.bg ? C.text : ink(o.bg) : d.color), align === 'center' ? 'center' : 'left')); if (!o.flat) hit.solids.push(box2([bx, by], [bx + w, by + h])); return r;
  };
  k.words = (at, a, b) => { if (!d.text) return; const t = a && Math.abs(b[0] - a[0]) > 1 ? (b[1] - a[1]) / (b[0] - a[0]) : 0; k.say(d.text, at[0], at[1] - 9 - Math.min(30, Math.abs(t) * 12), {weight:600}); };
  return k;
}
function drawDrawings(g) {
  drawPrices(g); drawTrades(g); S.hits = []; const v = S.geo, own = draft?.c.s === S && draft.d, list = [...(G.tools.hide ? [] : drawingList()), ...(measured && measured.c.s === S ? [measured.d] : [])]; if (own) list.push(own);
  for (const d of list) {
    const t = TOOL[d.type]; if (d.hidden || !v.X && !t.only) continue; const on = d === picked || d === own, near = d === over, k = pen(g, d, on, near); g.save(); try { t.draw(k); } catch (e) { console.warn(d.type, e); } g.restore(); S.hits.push(k.hit);
    if ((on || near) && d !== measured?.d && (t.n >= 0 || !own)) for (const [i, [x, y]] of handles(k.hit).entries()) { const col = d.locked || G.tools.lock ? C.dim : '#4a90e2'; if (i === t.on) { const b = k.hit.solids.at(-1); if (b) seg(g, col, [...b, b[0]], 1, [3, 3]); continue; } g.fillStyle = C.bg; g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, on ? 5 : 4, 0, 7); g.fill(); g.stroke(); g.lineWidth = 1; }
  }
  if (draft?.zoom && draft.c.s === S) { const [a, b] = draft.zoom; g.fillStyle = g.strokeStyle = '#4a90e2'; g.globalAlpha = .18; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.globalAlpha = 1; g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
}
const handles = h => TOOL[h.d.type].n < 0 ? [] : h.d.type === 'hline' ? [[S.geo.pw / 2, h.p[0][1]]] : h.d.type === 'vline' ? [[h.p[0][0], S.geo.ph / 2]] : h.d.data ? h.p.slice(0, 1) : h.p;
/* The same moment and price, shown on the other charts while you point at one. */
function drawShared(g) {
  if (heldAt !== null && !S.mouse && S.geo.X) styled(g, C.cross, [[S.geo.X(heldAt), 0], [S.geo.X(heldAt), S.geo.ph]], O.crossW, O.crossD);
  if (!hover || !G.sync || hover.s === S) return; const v = S.geo, y = v.Y(hover.p), x = v.X && hover.t !== null ? v.X(hover.t) : null;
  g.globalAlpha = .6; seg(g, C.cross, [[0, y], [v.pw, y]], 1, [3, 3]); if (x !== null && x >= 0 && x <= v.pw) seg(g, C.cross, [[x, 0], [x, v.ph]], 1, [3, 3]); g.globalAlpha = 1;
}

/* ---- what is under the pointer ---- */
const inside = (pts, x, y) => { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [c, d] = pts[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) r = !r; } return r; };
const offLine = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy, t = n ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / n, 0, 1) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
function touch(x, y) {
  const all = [...(S.hits || [])].filter(h => h.d !== measured?.d).reverse(), first = all.find(h => h.d === picked), near = (h, r) => handles(h).findIndex(p => Math.hypot(p[0] - x, p[1] - y) < r);
  if (first) { const i = near(first, 10); if (i >= 0) return {d:first.d, i, part:'point'}; }
  for (const h of all) { const i = near(h, 8); if (i >= 0 && TOOL[h.d.type].n !== 1) return {d:h.d, i, part:'point'}; if (h.solids.some(p => inside(p, x, y)) || h.segs.some(([p, w]) => p.some((q, n) => n && offLine(p[n - 1], q, x, y) < w / 2 + 5))) return {d:h.d, part:'body'}; }
  for (const h of all) if (h.areas.some(p => inside(p, x, y))) return {d:h.d, part:'inside'};
  return null;
}
/* A point on the chart. On bars it sits in the middle of a bar, and with the magnet on it catches the high, low, open or close nearby. */
function pointAt(x, y, e, free) {
  const v = S.geo; let t = v.T ? v.T(x) : nowMs(), p = Math.round(v.P(y)); if (O.view !== 'bars' || free) return {t, p};
  const i = Math.floor(barAt(t)), b = S.bars[i]; t = momentAt(i + .5); if (G.tools.magnet !== !!e?.ctrlKey && b) { let best = 26; for (const q of [b.h, b.l, b.o, b.c]) { const d = Math.abs(v.Y(q) - y); if (d < best) { best = d; p = q; } } } return {t, p};
}
/* With Shift a line stays level, upright or at 45 degrees. */
function straighten(a, x, y) { const [ax, ay] = [S.geo.X(a.t), S.geo.Y(a.p)], dx = x - ax, dy = y - ay; if (Math.abs(dy) < Math.abs(dx) * .4) return [x, ay]; if (Math.abs(dx) < Math.abs(dy) * .4) return [ax, y]; const n = Math.max(Math.abs(dx), Math.abs(dy)); return [ax + Math.sign(dx) * n, ay + Math.sign(dy) * n]; }

/* ---- the pointer. Each returns true when it belongs to a drawing rather than to moving the chart ---- */
function drawingDown(c, x, y, e) {
  const v = S.geo; if (!v || x > v.pw || y > v.ph) return false; if (!tool && e?.shiftKey && v.X && !touch(x, y)) setTool('ruler');
  if (tool === 'zoom') { draft = {c, zoom:[[x, y], [x, y]]}; return true; }
  if (tool === 'eraser') { const h = touch(x, y); if (h) removeDrawing(h.d); return !!h; }
  if (tool) {
    const t = TOOL[tool]; if (!v.X && !t.only) { toast(false, 'Not on the TPO chart', 'Only horizontal lines fit there.'); setTool(null); return false; }
    if (draft && draft.c !== c) draft = null; const a = pointAt(x, y, e, t.n < 0); if (e?.shiftKey && draft?.d.pts.length > 1 && t.n !== 1) Object.assign(a, pointAt(...straighten(draft.d.pts[draft.d.pts.length - 2], x, y), {ctrlKey:G.tools.magnet}));
    if (!draft) { const d = {type:tool, pts:[a], ...cleanStyle(tool, G.tools.look[tool])}; if (tool === 'sign') d.text = sign; else if ('text' in d && tool !== 'table') d.text = ''; draft = {c, d, at:[x, y], placed:1}; if (t.n === 1) finishDraft(); else if (t.n >= 0) d.pts.push({...a}); }
    else { const p = draft.d.pts, last = p[p.length - 2]; if (t.n === 0 && last && Math.hypot(v.X(last.t) - x, v.Y(last.p) - y) < 6) { p.pop(); finishDraft(); return true; } p[p.length - 1] = a; draft.placed++; draft.at = [x, y]; if (t.n > 0 && draft.placed >= t.n) finishDraft(); else p.push({...a}); }
    redraw(); return true;
  }
  const h = touch(x, y), d = h?.d; if (!h || h.part === 'inside' && d !== picked) { if (picked) pickDrawing(null); return false; }
  if (d !== picked) pickDrawing(d, c); if (d.locked || G.tools.lock) return false;
  if (e?.ctrlKey && h.part !== 'point') { const twin = JSON.parse(JSON.stringify(d)); drawingList().splice(drawingList().indexOf(d), 0, twin); }
  moving = {d, i:h.part === 'point' ? h.i : -1, x, y, pts:d.pts.map(p => ({...p})), at:d.pts.map(p => [v.X ? v.X(p.t) : 0, v.Y(p.p)]), moved:false}; return true;
}
function drawingMove(x, y, e) {
  if (draft) {
    if (draft.zoom) draft.zoom[1] = [x, y]; else { const p = draft.d.pts, t = TOOL[draft.d.type]; if (t.n < 0) { const l = p[p.length - 1]; if (p.length < 600 && Math.hypot(S.geo.X(l.t) - x, S.geo.Y(l.p) - y) > 3) p.push({t:S.geo.T(x), p:S.geo.P(y)}); } else { if (e?.shiftKey && p.length > 1) [x, y] = straighten(p[p.length - 2], x, y); p[p.length - 1] = pointAt(x, y, e); } }
    S.dirty = true; return true;
  }
  if (!moving) { const v = S.geo, h = v && !tool && x < v.pw && y < v.ph ? touch(x, y) : null, d = h && (h.part !== 'inside' || h.d === picked) ? h.d : null; if (d !== over) { over = d; redraw(); } if (d && active.s === S && (S.cv.dataset.at === 'chart')) S.cv.dataset.at = 'pick'; return false; }
  const m = moving, d = m.d, dx = x - m.x, dy = y - m.y; if (!m.moved && Math.hypot(dx, dy) < 3) return true; m.moved = true; const v = S.geo;
  if (m.i >= 0) {
    if (e?.shiftKey && m.pts.length === 2 && v.X) [x, y] = straighten(m.pts[1 - m.i], x, y); const p = pointAt(x, y, e, TOOL[d.type].n < 0); d.pts[m.i] = d.type === 'hline' ? {t:m.pts[0].t, p:p.p} : d.type === 'vline' ? {t:p.t, p:m.pts[0].p} : p;
    if (d.type === 'long' || d.type === 'short') { const s = d.type === 'long' ? 1 : -1, q = d.pts; if (m.i === 0) q[2] = {t:p.t, p:q[2].p}; if (m.i === 2) q[0] = {t:p.t, p:q[0].p}; if (m.i === 1) q[1].p = s * Math.max(s * q[1].p, s * q[0].p + 1); if (m.i === 2) q[2].p = s * Math.min(s * q[2].p, s * q[0].p - 1); if (m.i === 0) q[0].p = s * clamp(s * p.p, s * q[2].p + 1, s * q[1].p - 1); }
  } else { const dp = Math.round(-dy / v.h), snap = O.view === 'bars' && v.w ? Math.round(dx / v.w) * v.w : dx; d.pts = m.pts.map((p, i) => ({t:v.T ? v.T(m.at[i][0] + snap) : p.t, p:p.p + dp})); }
  redraw(); return true;
}
function drawingUp(x, y) {
  if (draft?.zoom) { const [a, b] = draft.zoom; draft = null; setTool(null); if (Math.abs(a[0] - b[0]) > 12) zoomTo(a, b); redraw(); return; }
  if (draft) { const t = TOOL[draft.d.type]; if (t.n < 0) finishDraft(); else if (Math.hypot(x - draft.at[0], y - draft.at[1]) > 8) { const p = draft.d.pts; draft.placed++; draft.at = [x, y]; if (t.n > 0 && draft.placed >= t.n) finishDraft(); else p.push({...p[p.length - 1]}); } }
  if (moving) { const m = moving; moving = null; if (m.moved) changed(); else S.dirty = true; }
}
/* A click that did not move the chart: chooses a filled drawing you clicked inside. */
function drawingClick(c, x, y) { const h = touch(x, y); if (h) pickDrawing(h.d, c); }
function drawingTwice(c, x, y) {
  if (draft) { const p = draft.d?.pts; if (p && TOOL[draft.d.type].n === 0) { p.pop(); finishDraft(); } return true; }
  if (tool) return true; const h = S.geo && x <= S.geo.pw && y <= S.geo.ph ? touch(x, y) : null, s = spotAt(x, y);        // a drawing first, but a small mark inside a large drawing wins
  if (h && (h.part !== 'inside' || !s || s.rank > 1)) { pickDrawing(h.d, c); openDrawing(h.d); return true; }
  if (!s) return false; if (picked) pickDrawing(null); openTool(s.id); return true;
}
function finishDraft() {
  const {c, d} = draft, t = TOOL[d.type]; draft = null;
  if (t.n === 0) d.pts = d.pts.filter((p, i) => !i || p.t !== d.pts[i - 1].t || p.p !== d.pts[i - 1].p); if (t.n < 0) d.pts = d.pts.map(p => ({t:Math.round(p.t), p:+p.p.toFixed(2)}));
  const same = t.n !== 1 && (d.pts.length < 2 || d.pts.every(p => p.t === d.pts[0].t && p.p === d.pts[0].p));
  if (same) { if (!G.tools.keep) setTool(null); redraw(); return; }
  if (d.type === 'ruler') { setTool(null); measured = {c, d}; redraw(); return; }           // stays until the next click
  use(c); t.make?.(d); if (d.type === 'barspattern' && !d.data) { setTool(null); return; } if (!G.tools.keep) setTool(null); drawingList().push(d); changed(); pickDrawing(d, c); if (t.ask) askText(c);
}
function clearMeasure() { if (!measured) return; measured = null; redraw(); }
/* Zoom to a box drawn on the chart. */
function zoomTo(a, b) {
  const v = S.geo, z = S.z[O.view], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), k = v.pw / (x1 - x0), w0 = z.w; if (!v.X) return;
  z.w = clamp(w0 * k, ...WIDTHS[O.view]); if (O.view === 'bars') S.off += (v.pw - x1) / w0 * -1; else setEnd(v.T(x1) - (v.pw - S.edge) / z.w * 1000);
  if (y1 - y0 > 24) { S.mid = v.P((y0 + y1) / 2); z.h = clamp(v.h * v.ph / (y1 - y0), .002, 60); S.auto = false; } S.dirty = true;
}

/* ---- changes, undo and redo ---- */
let before = {}, undone = [], doneList = [];
const keepNow = () => { before[D.root] = JSON.stringify(drawingList()); };
function changed() { const now = JSON.stringify(drawingList()); if (now !== before[D.root]) { doneList.push([D.root, before[D.root] || '[]']); if (doneList.length > 60) doneList.shift(); undone = []; before[D.root] = now; } persist(); redraw(); syncTools(); }
function rewind(from, to) { const s = from.pop(); if (!s) return; to.push([s[0], JSON.stringify(G.drawings[s[0]] || [])]); G.drawings[s[0]] = JSON.parse(s[1]); before[s[0]] = s[1]; pickDrawing(null); persist(); redraw(); syncTools(); syncCard(); }
const undo = () => rewind(doneList, undone), redo = () => rewind(undone, doneList);
function removeDrawing(d) { if (card?.of === d) closeCard(); const l = drawingList(), i = l.indexOf(d); if (i >= 0) l.splice(i, 1); if (picked === d) pickDrawing(null); if (over === d) over = null; changed(); }
/* Takes every drawing off this market. The message has a button that puts them back. */
function dropDrawings() {
  const root = D.root, was = JSON.stringify(drawingList()), n = drawingList().length; if (!n) return; if (card && typeof card.of !== 'string' && card.of.type) closeCard(); G.drawings[root] = []; pickDrawing(null); over = null; changed();
  const back = button('Put them back', () => { if (D.root !== root) return toast(false, `Those drawings are on ${root}`, 'Open that market first.'); G.drawings[root] = [...JSON.parse(was).map(cleanDrawing).filter(Boolean), ...drawingList()]; changed(); back.closest('.toast').remove(); }); toast(true, `${n} ${n === 1 ? 'drawing' : 'drawings'} removed`); $('toasts').firstChild.append(back); back.className = 'back';
}
function addDrawing(type, pts, more) { const d = {type, pts, ...cleanStyle(type, G.tools.look[type]), ...more}; if ('text' in d && !more?.text && type !== 'table') d.text = ''; drawingList().push(d); changed(); return d; }
function twin(d) { const q = JSON.parse(JSON.stringify(d)), v = S.geo; q.pts = q.pts.map(p => ({t:v?.X ? v.T(v.X(p.t) + Math.max(24, v.w || 0)) : p.t, p:Math.round(p.p - 18 / (v?.h || 1))})); delete q.locked; drawingList().push(q); changed(); pickDrawing(q, active); }
function setTool(t) { if (draft) draft = null; tool = t; for (const c of charts) c.s.cv.classList.toggle('drawing', !!t && t !== 'eraser'), c.s.cv.classList.toggle('erasing', t === 'eraser'); if (t && picked) pickDrawing(null); syncTools(); redraw(); }
function pickDrawing(d, c = active) { picked = d; showMini(d ? c : null); redraw(); }

/* ---- changing one drawing ---- */
function setField(d, k, v) { d[k] = v; if (k !== 'text') { const s = G.tools.look[d.type] = cleanStyle(d.type, d); if ('text' in s) s.text = TOOL[d.type].def.text || ''; } changed(); }
/* The color of a drawing for the color window. For its line the thickness and the kind of line come with it. */
function drawingHue(d, k, label, line, after = () => {}) {
  const has = q => line && TOOL[d.type].set.includes(q), of = q => ({get:() => d[q], set(v) { setField(d, q, v); after(); }}), theme = FIELD[k][2];
  return {label, clear:theme ? seeThrough(theme) : true, get:() => d[k] || (theme ? C[theme] : d.color), set(v) { setField(d, k, v); after(); }, width:has('width') ? of('width') : null, dash:has('dash') ? of('dash') : null, own:() => !!theme && !!d[k], undo() { setField(d, k, ''); after(); }};
}
function fieldRow(d, key, after = () => {}) {
  const [label, kind, a, b, c] = FIELD[key], k = key === 'table' ? 'text' : key, set = v => { setField(d, k, v); after(); };
  if (kind === 'check') return make('label', {className:'row'}, make('input', {type:'checkbox', checked:!!d[k], onchange(e) { set(e.target.checked); }}), label);
  if (kind === 'color') return make('div', {className:'row field'}, label, hueButton(drawingHue(d, k, label, key === 'color', after)));
  if (kind === 'range') return make('label', {className:'row field'}, label, make('input', {type:'range', min:a, max:b, step:c, value:d[k], oninput(e) { set(+e.target.value); }}));
  if (kind === 'number') return make('label', {className:'row field'}, label, make('input', {type:'number', min:a, max:b, step:c, value:d[k], onchange(e) { const v = +e.target.value; if (v >= a && v <= b) set(v); e.target.value = d[k]; }}));
  if (kind === 'choice') { const s = make('select', {onchange() { set(a.find(o => String(o[0]) === s.value)[0]); }}, ...a.map(([v, t]) => make('option', {value:v, textContent:t}))); s.value = d[k]; return make('label', {className:'row field'}, label, s); }
  if (kind === 'text') return make('label', {className:'words'}, label, make('textarea', {value:d.text || '', rows:key === 'table' ? 5 : 2, maxLength:600, spellcheck:false, oninput(e) { set(e.target.value); }}));
  const list = make('div', {className:'levels'}), fill = () => list.replaceChildren(...d.levels.map((l, i) => make('div', {}, make('input', {type:'checkbox', checked:l[2], ariaLabel:`Show ${l[0]}`, onchange(e) { l[2] = e.target.checked; set(d.levels); }}), make('input', {type:'number', step:'any', value:l[0], ariaLabel:'Level', onchange(e) { const v = parseFloat(e.target.value); if (Number.isFinite(v)) { l[0] = v; l[2] = true; set(d.levels); } fill(); }}), hueButton({label:`Color of ${l[0]}`, clear:true, get:() => l[1], set(v) { l[1] = v; set(d.levels); }}), button('×', () => { d.levels.splice(i, 1); set(d.levels); fill(); }, {ariaLabel:`Remove ${l[0]}`}))), button('Add a level', () => { d.levels.push([1, d.color, true]); set(d.levels); fill(); })); fill(); return list;
}
/* One heading you press to open what is under it. It stays open the next time. */
const unfolded = new Set();
function part(id, name, ...rows) { const key = `${id}/${name}`; return make('details', {open:unfolded.has(key), className:'fold', ontoggle(e) { e.target.open ? unfolded.add(key) : unfolded.delete(key); }}, make('summary', {textContent:name}), make('div', {}, ...rows)); }
function openDrawing(d) { openCard({of:d, icon:icon('i', {i:TOOL[d.type].ic}), name:TOOL[d.type].name, rows:() => drawingRows(d), drop:() => removeDrawing(d), clear:TOOL[d.type].clear && S.geo?.X && d.pts.map(p => S.geo.X(p.t)).sort((a, b) => a - b)}); }
function drawingRows(d) {
  const t = TOOL[d.type], fields = fieldsOf(d.type).filter(k => !(k === 'dash' && !t.plain)), show = [], plain = k => FIELD[k][1] === 'color' && FIELD[k][2], after = () => showMini(active), colors = l => make('div', {className:'paints'}, ...l.map(k => make('div', {className:'swatch'}, hueButton(drawingHue(d, k, FIELD[k][0])), FIELD[k][0])));
  /* a line that can be switched off, with its color, thickness and kind behind one square */
  const row = k => { if (!Array.isArray(k)) return k === 'profCount' && d.profBy !== 'rows' || k === 'profRow' && d.profBy !== 'ticks' ? null : fieldRow(d, k, k === 'profBy' ? () => { if (d.profBy === 'ticks' && !d.profRow) d.profRow = 4; fillCard(); } : after); const [on, name, hue, w, dash] = k, of = q => ({get:() => d[q], set:v => setField(d, q, v)}); return make('div', {className:'row field'}, make('label', {className:'tick'}, make('input', {type:'checkbox', checked:!!d[on], onchange(e) { setField(d, on, e.target.checked); }}), name), hueButton({...drawingHue(d, hue, name), width:of(w), dash:of(dash)})); };
  if (t.parts) for (const [name, list] of t.parts) { const rows = list.map(k => !Array.isArray(k) && plain(k) ? null : row(k)).filter(Boolean), paints = list.filter(k => !Array.isArray(k) && plain(k)); if (paints.length) rows.push(colors(paints)); show.push(...(name ? [part(d.type, name, ...rows)] : rows)); }
  else show.push(...fields.filter(k => k !== 'levels').map(row)); if (d.levels && t.set.includes('levels')) show.push(part(d.type, 'Levels', fieldRow(d, 'levels')));
  if (d.pts.length < 8 && !d.data) show.push(part(d.type, 'Points', ...d.pts.map((p, i) => { const when = make('input', {type:'datetime-local', step:1, value:inZone(p.t).toISOString().slice(0, 19), ariaLabel:`Time of point ${i + 1}`, onchange() { const at = Date.parse(when.value + 'Z'); if (at) { p.t = at - zoneShift(at); changed(); } }}), price = make('input', {type:'number', step:S.tick, value:fmt(p.p), ariaLabel:`Price of point ${i + 1}`, onchange() { const v = Math.round(parseFloat(price.value) / S.tick); if (Number.isFinite(v)) { p.p = v; changed(); } price.value = fmt(p.p); }}); return make('div', {className:'point'}, price, when); })));
  show.push(part(d.type, 'Templates', ...templateRows(d, fillCard))); return show;
}
function templateRows(d, again) {
  const sets = G.tools.sets[d.type] ||= {}, wear = s => { const keep = d.text; Object.assign(d, cleanStyle(d.type, s)); d.text = keep; G.tools.look[d.type] = cleanStyle(d.type, s); changed(); showMini(active); };
  return [...Object.keys(sets).map(n => make('div', {className:'pair'}, button(n, () => { wear(sets[n]); again?.(); }), button('Delete', () => { delete sets[n]; persist(); again?.(); }))), nameForm('Save this look as…', '', v => { sets[v] = {...cleanStyle(d.type, d)}; if (!['table', 'sign'].includes(d.type) && 'text' in sets[v]) sets[v].text = ''; persist(); toast(true, 'Template saved', v); again?.(); }), button('Back to the standard look', () => { wear(plainStyle(d.type)); delete G.tools.look[d.type]; persist(); again?.(); }, {className:'wide'})];
}
/* The small bar above the chart for the drawing you chose. */
const small = (name, label, f, props) => { const b = button('', f, {title:label, ariaLabel:label, ...props}); b.append(icon(name)); return b; };
function showMini(c) {
  for (const q of charts) q.el.mini.replaceChildren(); if (!picked || !c) return; const d = picked, t = TOOL[d.type], box = [], set = k => t.set.includes(k), color = (k, label) => hueButton(drawingHue(d, k, label, k === 'color'));
  box.push(small('bookmark', 'Templates', e => openPop(e.currentTarget, [title('Templates'), ...templateRows(d, closePop)]))); if (!t.plain) box.push(color('color', 'Color')); if (set('fill')) box.push(color('fill', 'Fill color')); if (set('ink')) box.push(color('ink', 'Text color'));
  if (set('width') && d.type !== 'marker') { const s = make('select', {title:'Thickness', ariaLabel:'Thickness', onchange() { setField(d, 'width', +s.value); }}, ...[1, 2, 3, 4, 6, 8].concat([1, 2, 3, 4, 6, 8].includes(d.width) ? [] : d.width).map(n => make('option', {value:n, textContent:n + ' px'}))); s.value = d.width; box.push(s); }
  if (set('dash')) { const s = make('select', {title:'Line', ariaLabel:'Line', onchange() { setField(d, 'dash', +s.value); }}, ...FIELD.dash[2].map(([v, n]) => make('option', {value:v, textContent:n}))); s.value = d.dash; box.push(s); }
  if (set('lots')) box.push(make('input', {type:'number', min:1, max:1000, value:d.lots, title:'Contracts', ariaLabel:'Contracts', onchange(e) { const v = Math.round(+e.target.value); if (v >= 1 && v <= 1000) setField(d, 'lots', v); e.target.value = d.lots; }}));
  if (set('text') && t.ask) box.push(make('input', {className:'say', value:d.text.replace(/\n/g, ' '), placeholder:'Write here', ariaLabel:'Text', maxLength:300, oninput(e) { setField(d, 'text', e.target.value); }, onkeydown(e) { if (e.key === 'Enter') { pickDrawing(null); } }}));
  box.push(small('gear', 'Settings', () => openDrawing(d)), small(d.locked ? 'lock' : 'unlock', d.locked ? 'Unlock' : 'Lock', () => { d.locked = !d.locked; changed(); showMini(c); }, {ariaPressed:!!d.locked}), small('trash', 'Remove (Delete)', () => removeDrawing(d)), small('dots', 'More', e => openPop(e.currentTarget, drawingMenu(d)))); c.el.mini.replaceChildren(...box);
}
const askText = c => setTimeout(() => (c.el.mini.querySelector('.say') || c.el.mini.querySelector('[title=Settings]'))?.focus());
/* A menu line: an icon, words, and the keys that do the same. */
const line = (name, label, f, keys = '', props) => { const b = item('', f, props); b.append(name ? icon(name) : make('i', {className:'noicon'}), make('span', {textContent:label}), make('kbd', {textContent:keys})); return b; };
function drawingMenu(d) {
  const l = drawingList(), to = i => { l.splice(l.indexOf(d), 1); l.splice(i < 0 ? l.length : i, 0, d); changed(); };
  return [line('gear', `${TOOL[d.type].name} settings…`, () => openDrawing(d)), line('copy', 'Make a copy', () => twin(d), 'Ctrl+drag'), line('', 'Copy', () => { clipBoard = JSON.stringify(d); }, 'Ctrl+C'), rule(), line('front', 'Bring to the front', () => to(-1)), line('back', 'Send to the back', () => to(0)),
    line(d.locked ? 'unlock' : 'lock', d.locked ? 'Unlock' : 'Lock', () => { d.locked = !d.locked; changed(); showMini(active); }), line('hide', 'Hide', () => { d.hidden = true; pickDrawing(null); changed(); }), rule(), line('trash', 'Remove', () => removeDrawing(d), 'Del')];
}
/* Everything on the chart in one list. */
function openTree(at) {
  const l = drawingList(), again = () => openTree(at), row = (ic, name, ...b) => make('li', {}, ic, name, ...b);
  const list = [...l].reverse().map(d => row(icon('i', {i:TOOL[d.type].ic}), button(TOOL[d.type].name + (d.text && d.type !== 'table' ? `: ${d.text.slice(0, 24)}` : ''), () => { pickDrawing(d); }, {ariaPressed:d === picked}), small(d.hidden ? 'hide' : 'eye', d.hidden ? 'Show' : 'Hide', () => { d.hidden = !d.hidden; changed(); again(); }), small(d.locked ? 'lock' : 'unlock', d.locked ? 'Unlock' : 'Lock', () => { d.locked = !d.locked; changed(); again(); }), small('trash', 'Remove', () => { removeDrawing(d); again(); })));
  const inds = S.inds.map(x => row(icon('indicators'), button(x.name, () => { closePop(); chosen = x; openIndicators(); }), small(x.on ? 'eye' : 'hide', x.on ? 'Hide' : 'Show', () => { x.on = !x.on; persist(); if (x.on) runIndicator(x); S.dirty = true; again(); }), small('trash', 'Remove', () => { S.inds = S.inds.filter(q => q !== x); persist(); S.dirty = true; again(); })));
  closePop(); openPop(at, [title('Drawings'), list.length ? make('ul', {className:'tree'}, ...list) : make('small', {textContent:'No drawings on this market yet.'}), rule(), title('Indicators'), inds.length ? make('ul', {className:'tree'}, ...inds) : make('small', {textContent:'No added indicators.'})], 'sheet tool');
}

/* ---- the bar of tools on the left, and the floating bar with your starred tools ---- */
const toolIcon = k => icon('i', {i:TOOL[k].ic}), keysOf = t => t.key ? `Alt+${t.key.replace('shift ', 'Shift+')}` : '';
function useTool(k, group) { if (group) { G.tools.last[group] = k; persist(); } setTool(tool === k ? null : k); renderTools(); }
function toolMenu([group, , rows]) {
  const star = k => { const s = G.tools.stars; G.tools.stars = s.includes(k) ? s.filter(q => q !== k) : [...s, k]; persist(); renderFavs(); };
  return rows.flatMap(([name, list]) => [title(name), ...list.map(k => { const t = TOOL[k], b = line('', t.name, () => useTool(k, group), keysOf(t), {ariaPressed:tool === k}); b.firstChild.replaceWith(toolIcon(k)); const s = starButton(G.tools.stars.includes(k), () => { star(k); s.ariaPressed = G.tools.stars.includes(k); }, 'Keep in the floating bar'); return make('div', {className:'pair'}, b, s); })]);
}
function renderTools() {
  const T = G.tools, more = (b, open, name) => { const m = small('next', `${name}: all`, e => openPop(e.currentTarget, open(), 'menu tools'), {className:'open', ariaHasPopup:'true'}); b.oncontextmenu = e => { e.preventDefault(); m.click(); }; return make('div', {className:'tool'}, b, m); }, flip = (k, name, on, off) => iconButton(name, T[k] ? off : on, () => { T[k] = !T[k]; if (k === 'hide') pickDrawing(null); persist(); redraw(); renderTools(); }, {ariaPressed:T[k]});
  const hands = {cross:['cross', 'Cross'], arrowhead:['arrowhead', 'Arrow'], eraser:['eraser', 'Eraser']}, hand = more(iconButton(hands[T.hand][0], hands[T.hand][1], () => setTool(T.hand === 'eraser' ? 'eraser' : null), {ariaPressed:!tool || tool === 'eraser'}), () => Object.entries(hands).map(([k, [ic, n]]) => line(ic, n, () => { T.hand = k; persist(); setTool(k === 'eraser' ? k : null); renderTools(); }, '', {ariaPressed:T.hand === k})), 'Pointer');
  const groups = TOOL_GROUPS.map(g => { const k = T.last[g[0]], b = button('', () => useTool(k, g[0]), {title:`${TOOL[k].name}${keysOf(TOOL[k]) ? `  ${keysOf(TOOL[k])}` : ''}`, ariaLabel:TOOL[k].name, ariaPressed:tool === k}); b.append(toolIcon(k)); b.dataset.tool = k; return more(b, () => toolMenu(g), g[1]); });
  const signs = more(iconButton('smile', 'Signs', e => openPop(e.currentTarget, signMenu(), 'signs'), {ariaPressed:tool === 'sign'}), signMenu, 'Signs'); signs.lastChild.remove();
  const bin = iconButton('trash', 'Remove', e => openPop(e.currentTarget, binMenu()));
  $('tools').replaceChildren(hand, ...groups, signs, make('hr'), iconButton('ruler', 'Measure (Shift and drag)', () => useTool('ruler'), {ariaPressed:tool === 'ruler'}), iconButton('zoom', 'Zoom to a box', () => useTool('zoom'), {ariaPressed:tool === 'zoom'}), make('hr'), flip('magnet', 'magnet', 'Magnet: catch the highs and lows', 'Magnet is on'), flip('keep', 'keep', 'Stay in drawing mode', 'Staying in drawing mode'), flip('lock', T.lock ? 'lock' : 'unlock', 'Lock all drawings', 'Unlock all drawings'), flip('hide', T.hide ? 'hide' : 'eye', 'Hide all drawings', 'Show all drawings'), make('hr'), bin, make('span', {className:'gap'}), iconButton('star', T.bar.on ? 'Hide the floating bar' : 'Show the floating bar', () => { T.bar.on = !T.bar.on; persist(); renderTools(); }, {ariaPressed:T.bar.on, className:'favor'})); renderFavs();
}
const syncTools = () => { if (G) renderTools(); };
const signMenu = () => SIGNS.map(c => item(c, () => { sign = c; setTool('sign'); renderTools(); }));
function binMenu() {
  const n = drawingList().length, m = S.inds.length, no = (f, s) => `${f} ${s}${f === 1 ? '' : 's'}`, draws = dropDrawings, inds = () => { S.inds = []; persist(); S.dirty = true; };
  return [line('trash', `Remove ${no(n, 'drawing')}`, draws, '', {disabled:!n}), line('', `Remove ${no(m, 'indicator')}`, inds, '', {disabled:!m}), line('', `Remove ${no(n, 'drawing')} and ${no(m, 'indicator')}`, () => { draws(); inds(); }, '', {disabled:!n || !m}), rule(), line('undo', 'Undo', undo, 'Ctrl+Z', {disabled:!doneList.length}), line('redo', 'Redo', redo, 'Ctrl+Y', {disabled:!undone.length})];
}
function renderFavs() {
  const box = $('favs'), B = G.tools.bar; box.hidden = !B.on || !G.tools.stars.length; if (box.hidden) return; const grip = make('span', {className:'hold', title:'Drag to move'}); grip.append(icon('grip'));
  box.replaceChildren(grip, ...G.tools.stars.map(k => { const b = button('', () => { useTool(k); }, {title:TOOL[k].name, ariaLabel:TOOL[k].name, ariaPressed:tool === k}); b.append(toolIcon(k)); return b; }));
  const place = () => { const c = $('charts'), w = c.clientWidth - box.offsetWidth, h = c.clientHeight - box.offsetHeight; box.style.left = c.offsetLeft + clamp(B.x || w * .5, 4, Math.max(4, w - 4)) + 'px'; box.style.top = clamp(B.y || 34, 4, Math.max(4, h - 4)) + 'px'; }; place();
  box.place = place;
  grip.onpointerdown = e => { grip.setPointerCapture(e.pointerId); const x = box.offsetLeft - $('charts').offsetLeft - e.clientX, y = box.offsetTop - e.clientY; grip.onpointermove = m => { B.x = Math.max(1, x + m.clientX); B.y = Math.max(1, y + m.clientY); place(); }; grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = null; persist(); }; };
}
new ResizeObserver(() => $('favs').place?.()).observe($('charts'));

/* ---- keys ---- */
const byKey = Object.fromEntries(Object.entries(TOOL).filter(([, t]) => t.key).map(([k, t]) => [t.key.toLowerCase(), k]));
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select,dialog') || !G) return; const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (e.altKey && !mod) { const c = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : k, t = byKey[(e.shiftKey ? 'shift ' : '') + c]; if (t) { e.preventDefault(); useTool(t, TOOL_GROUPS.find(g => g[2].some(r => r[1].includes(t)))[0]); } else if (c === 'r' && !e.shiftKey) { e.preventDefault(); resetView(); } else if (c === 'a' && S.mouse && S.geo && !replay) { e.preventDefault(); addPrice(Math.round(S.geo.P(S.mouse.y))); } return; }
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (mod && (k === 'y' || k === 'z')) { e.preventDefault(); redo(); } else if (mod && k === 'c' && picked) { clipBoard = JSON.stringify(picked); } else if (mod && k === 'v' && clipBoard) { e.preventDefault(); pasteDrawing(); }
  else if ((k === 'delete' || k === 'backspace') && picked) { e.preventDefault(); removeDrawing(picked); } else if (k === 'enter' && draft?.d && TOOL[draft.d.type].n === 0) { draft.d.pts.pop(); finishDraft(); }
});
function pasteDrawing() { const d = cleanDrawing(JSON.parse(clipBoard)); if (d) { const l = picked; twin(d); if (l) redraw(); } }
