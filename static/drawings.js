'use strict';
/* Lines, boxes and notes. Anchored to a time and a price, shared by every chart of the same market. */
const TOOLS = {hline:'Horizontal line', ray:'Horizontal line from a point', vline:'Vertical line', trend:'Trend line', box:'Box', retrace:'Retracement levels', range:'Volume profile of a range', note:'Note', measure:'Measure'};
const ONE = new Set(['hline', 'ray', 'vline', 'note']), RETRACE = [0, .236, .382, .5, .618, .786, 1];
let tool = null, draft = null, picked = null, moving = null, hover = null;
const drawingList = () => G.drawings[D.root] ||= [];
function cleanDrawings(all) {
  const out = {}, pt = p => Number.isFinite(p?.t) && Number.isFinite(p?.p) ? {t:p.t, p:Math.round(p.p)} : null;
  for (const [root, list] of Object.entries(all || {})) if (/^[A-Z0-9]{1,6}$/.test(root) && Array.isArray(list)) out[root] = list.slice(0, 500).map(d => ({type:d?.type, a:pt(d?.a), b:pt(d?.b), color:COLOUR.test(d?.color) ? d.color : '#8fb4e0', text:String(d?.text || '').slice(0, 80)})).filter(d => TOOLS[d.type] && d.type !== 'measure' && d.a && d.b);
  return out;
}
function drawDrawings(g) {
  drawPrices(g); drawTrades(g);
  const v = S.geo, list = draft && draft.c.s === S ? [...drawingList(), draft.d] : drawingList();
  for (const d of list) {
    const y = v.Y(d.a.p), y2 = v.Y(d.b.p), col = d.color, on = d === picked; font(g, 11, 600);
    if (d.type === 'hline') { seg(g, col, [[0, y], [v.pw, y]], on ? 2.5 : 1.5); text(g, fmt(d.a.p), v.pw - 6, y - 8, col, 'right'); continue; }
    if (!v.X) continue;                                       // TPO columns are sessions, so only price lines fit
    const x = v.X(d.a.t), x2 = v.X(d.b.t), l = Math.min(x, x2), w = Math.abs(x2 - x), t = Math.min(y, y2), h = Math.abs(y2 - y);
    if (d.type === 'ray') { seg(g, col, [[x, y], [v.pw, y]], on ? 2.5 : 1.5); text(g, fmt(d.a.p), v.pw - 6, y - 8, col, 'right'); }
    else if (d.type === 'vline') seg(g, col, [[x, 0], [x, v.ph]], on ? 2.5 : 1.5);
    else if (d.type === 'trend') seg(g, col, [[x, y], [x2, y2]], on ? 2.5 : 1.5);
    else if (d.type === 'box') { rect(g, col, .16, l, t, w, h); g.strokeStyle = col; g.lineWidth = on ? 2 : 1; g.strokeRect(l, t, w, h); g.lineWidth = 1; }
    else if (d.type === 'note') { font(g, 13, 600); const s = d.text || 'Note'; rect(g, C.bg, .8, x - 4, y - 10, g.measureText(s).width + 8, 20); text(g, s, x, y, col); }
    else if (d.type === 'retrace') for (const k of RETRACE) { const p = d.b.p + (d.a.p - d.b.p) * k, yy = v.Y(p); seg(g, col, [[l, yy], [l + w, yy]], k === .5 || k === .618 ? 1.8 : 1); text(g, `${(k * 100).toFixed(k && k < 1 ? 1 : 0)}%  ${fmt(p)}`, l + 4, yy - 7, col); }
    else if (d.type === 'range' && S.bars.length) {
      const a = Math.max(0, Math.floor(barAt(Math.min(d.a.t, d.b.t)))), b = Math.min(S.bars.length - 1, Math.floor(barAt(Math.max(d.a.t, d.b.t))));
      seg(g, col, [[l, 0], [l, v.ph]], on ? 2 : 1, [4, 4]); seg(g, col, [[l + w, 0], [l + w, v.ph]], on ? 2 : 1, [4, 4]); if (b >= a) drawProfile(g, a, b, v.Y, v.h, v.pw, l, Math.max(20, w * .7));
    } else if (d.type === 'measure') {
      rect(g, C.draw, .14, l, t, w, h); const a = Math.min(d.a.t, d.b.t), b = Math.max(d.a.t, d.b.t), move = d.b.p - d.a.p; let vol = 0, del = 0;
      for (const q of S.bars) if (q.t >= a && q.t <= b) { vol += q.v; del += q.d; }
      const s = [`${move > 0 ? '+' : ''}${fmt(move)}  (${move} ticks)`, `${countdown(b - a)}   Vol ${short(vol)}   Delta ${signed(del)}`], wide = 230;
      font(g, 12); const bx = Math.min(Math.max(4, l), v.pw - wide - 4), by = t > 50 ? t - 44 : t + h + 6; rect(g, C.bg, .92, bx, by, wide, 38); s.forEach((q, i) => text(g, q, bx + 8, by + 11 + i * 17));
    }
    if (on && !ONE.has(d.type)) for (const [px, py] of [[x, y], [x2, y2]]) { g.fillStyle = C.bg; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); g.stroke(); g.lineWidth = 1; }
  }
}
/* The same moment and price, shown on the other charts while you point at one. */
function drawShared(g) {
  if (!hover || !G.sync || hover.s === S) return; const v = S.geo, y = v.Y(hover.p), x = v.X && hover.t !== null ? v.X(hover.t) : null;
  g.globalAlpha = .6; seg(g, C.cross, [[0, y], [v.pw, y]], 1, [3, 3]); if (x !== null && x >= 0 && x <= v.pw) seg(g, C.cross, [[x, 0], [x, v.ph]], 1, [3, 3]); g.globalAlpha = 1;
}
function touching(d, x, y) {
  const v = S.geo, ya = v.Y(d.a.p); if (d.type === 'hline') return Math.abs(y - ya) < 6; if (!v.X) return false;
  const xa = v.X(d.a.t), xb = v.X(d.b.t), yb = v.Y(d.b.p), l = Math.min(xa, xb), r = Math.max(xa, xb), t = Math.min(ya, yb), b = Math.max(ya, yb);
  if (d.type === 'ray') return x > xa - 6 && Math.abs(y - ya) < 6;
  if (d.type === 'vline') return Math.abs(x - xa) < 6;
  if (d.type === 'note') return x > xa - 6 && x < xa + 12 + (d.text || 'Note').length * 8 && Math.abs(y - ya) < 11;
  if (d.type === 'range') return Math.abs(x - xa) < 6 || Math.abs(x - xb) < 6;
  if (d.type === 'trend') { const n = (xb - xa) ** 2 + (yb - ya) ** 2 || 1, k = Math.max(0, Math.min(1, ((x - xa) * (xb - xa) + (y - ya) * (yb - ya)) / n)); return Math.hypot(x - xa - k * (xb - xa), y - ya - k * (yb - ya)) < 6; }
  if (d.type === 'retrace') return x > l - 6 && x < r + 6 && RETRACE.some(k => Math.abs(y - v.Y(d.b.p + (d.a.p - d.b.p) * k)) < 5);
  return x > l - 6 && x < r + 6 && y > t - 6 && y < b + 6 && (x < l + 6 || x > r - 6 || y < t + 6 || y > b - 6);
}
const pointAt = (x, y) => ({t:S.geo.T ? S.geo.T(x) : nowMs(), p:Math.round(S.geo.P(y))});
/* Each returns true when the pointer belongs to a drawing rather than to panning the chart. */
function drawingDown(c, x, y) {
  const v = S.geo; if (!v || x > v.pw || y > v.ph) return false;
  if (tool) {
    if (!v.X && tool !== 'hline') { setTool(null); return false; }
    const a = pointAt(x, y); draft = {c, d:{type:tool, a, b:{...a}, color:C.draw, text:''}};
    if (ONE.has(tool)) finishDraft();
    return true;
  }
  const d = [...drawingList()].reverse().find(q => q === picked && !ONE.has(q.type) && v.X && [q.a, q.b].some(e => Math.hypot(v.X(e.t) - x, v.Y(e.p) - y) < 9) || touching(q, x, y));
  if (d !== picked) { picked = d || null; showMini(c); redraw(); }
  if (!d) return false;
  const near = e => v.X && !ONE.has(d.type) && Math.hypot(v.X(e.t) - x, v.Y(e.p) - y) < 9;
  moving = {d, from:pointAt(x, y), a:{...d.a}, b:{...d.b}, end:near(d.b) ? 'b' : near(d.a) ? 'a' : null}; return true;
}
function drawingMove(x, y) {
  if (draft) { draft.d.b = pointAt(x, y); S.dirty = true; return true; }
  if (!moving) return false;
  const p = pointAt(x, y), m = moving, dt = S.geo.T ? p.t - m.from.t : 0, dp = p.p - m.from.p;
  if (m.end) m.d[m.end] = p; else { m.d.a = {t:m.a.t + dt, p:m.a.p + dp}; m.d.b = {t:m.b.t + dt, p:m.b.p + dp}; }
  redraw(); return true;
}
function drawingUp() { if (draft) finishDraft(); if (moving) { moving = null; persist(); } }
function finishDraft() {
  const {c, d} = draft; draft = null; setTool(null);
  if (d.type === 'measure') { measured = d; draft = {c, d}; c.s.dirty = true; return; }      // stays until the next click
  if (!ONE.has(d.type) && d.a.p === d.b.p && Math.abs(d.a.t - d.b.t) < 1) { redraw(); return; }
  drawingList().push(d); picked = d; persist(); showMini(c); redraw();
}
let measured = null;
function clearMeasure() { if (!measured) return; measured = null; draft = null; redraw(); }
function setTool(t) { tool = t; for (const c of charts) { c.s.cv.classList.toggle('drawing', !!t); c.el.draw.setAttribute('aria-pressed', !!t && c === active); c.el.draw.textContent = t && c === active ? TOOLS[t] : 'Draw'; } }
function removeDrawing(d) { const l = drawingList(), i = l.indexOf(d); if (i >= 0) l.splice(i, 1); picked = null; showMini(); persist(); redraw(); }
function showMini(c) {
  for (const q of charts) q.el.mini.replaceChildren();
  if (!picked || !c) return; const d = picked, box = [];
  if (d.type === 'note') box.push(make('input', {value:d.text, placeholder:'Note', ariaLabel:'Note text', maxLength:80, oninput(e) { d.text = e.target.value; redraw(); persist(); }, onkeydown(e) { if (e.key === 'Enter') { picked = null; showMini(); redraw(); } }}));
  box.push(make('input', {type:'color', value:d.color, ariaLabel:'Drawing color', oninput(e) { d.color = e.target.value; redraw(); persist(); }}), make('button', {textContent:'Delete', onclick() { removeDrawing(d); }}));
  c.el.mini.replaceChildren(...box); if (d.type === 'note' && !d.text) setTimeout(() => box[0].focus());
}
