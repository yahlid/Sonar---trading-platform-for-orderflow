'use strict';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const button = (label, onclick, props = {}) => make('button', {type:'button', textContent:label, onclick, ...props});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const VIEWS = {bars:'Chart', flow:'Heatmap', tpo:'TPO'}, FRAMES = ['1s', '5s', '15s', '30s', '1m', '5m', '15m', '30m', '1h', '4h'];
/* cells: row / column / row end / column end */
const LAYOUTS = {
  one:{name:'One chart', cols:1, rows:1, cells:['1/1/2/2']}, cols:{name:'Side by side', cols:2, rows:1, cells:['1/1/2/2', '1/2/2/3']}, rows:{name:'One above the other', cols:1, rows:2, cells:['1/1/2/2', '2/1/3/2']},
  left:{name:'One large, two small', cols:2, rows:2, cells:['1/1/3/2', '1/2/2/3', '2/2/3/3']}, three:{name:'Three across', cols:3, rows:1, cells:['1/1/2/2', '1/2/2/3', '1/3/2/4']}, four:{name:'Four charts', cols:2, rows:2, cells:['1/1/2/2', '1/2/2/3', '2/1/3/2', '2/2/3/3']}
};
const STARTERS = {
  'One chart':['one', {}], 'Order flow':['cols', {frame:'1m'}, {view:'flow'}], 'Day overview':['left', {frame:'5m', levels:true}, {view:'tpo'}, {frame:'1h', big:false, stacked:false, cvd:false, absorb:false}],
  'Fast trading':['left', {frame:'15s', stats:true, delta:false}, {view:'flow'}, {frame:'1m', delta:false}], 'Four charts':['four', {frame:'1m', delta:false}, {view:'flow'}, {frame:'15m', delta:false}, {view:'tpo'}],
  'Heatmap styles':['three', ...['bookmap', 'atas', 'deep'].map(look => ({view:'flow', look, ...LOOKS[look].set}))]
};
const NEXT = [{}, {view:'flow'}, {view:'tpo'}, {frame:'5m'}], PANELS = {dom:270, news:280, tape:168, events:250, journal:300};

/* ---- saved state ---- */
const goodZone = z => { try { return !!new Intl.DateTimeFormat('en', {timeZone:z}); } catch { return false; } };
function cleanTab(t) {
  const layout = LAYOUTS[t?.layout] ? t.layout : 'one', L = LAYOUTS[layout], size = (a, n) => Array.isArray(a) && a.length === n && a.every(v => v > .05 && v < 20) ? a : Array(n).fill(1);
  const row = ['charts', 'dom', 'news', 'tape', 'events', 'journal'], saved = Array.isArray(t?.row) ? t.row.filter((v, i, a) => row.includes(v) && a.indexOf(v) === i) : [];
  const list = (Array.isArray(t?.charts) ? t.charts : []).slice(0, 4).map(c => ({o:cleanOptions(c?.o), inds:strip(cleanInds(c?.inds))}));
  while (list.length < L.cells.length) list.push({o:cleanOptions(G?.templates?.[G.usual]?.o || NEXT[list.length]), inds:strip(cleanInds(G?.templates?.[G?.usual]?.inds))});
  return {name:String(t?.name || 'Workspace').slice(0, 30), layout, cols:size(t?.cols, L.cols), rows:size(t?.rows, L.rows), max:null, charts:list, row:[...saved, ...row.filter(v => !saved.includes(v))],
    panels:Object.fromEntries(Object.entries(PANELS).map(([k, w]) => [k, {on:t?.panels?.[k]?.on ?? !['news', 'events', 'journal'].includes(k), w:clamp(+t?.panels?.[k]?.w || w, 130, 560)}]))};
}
const strip = list => list.map(({name, code, on, values, colors}) => ({name, code, on, values, colors}));
const starter = name => { const [layout, ...o] = STARTERS[name]; return cleanTab({name, layout, charts:o.map(o => ({o})), panels:{'Heatmap styles':{dom:{on:false}, tape:{on:false}}, 'Order flow':{tape:{on:false}, events:{on:true}}}[name] || {}}); };
function loadState() {
  const raw = store.get('state', null), g = {tab:0, bigBy:{}, impact:'Medium', country:'USD', sync:true, zone:'local', frames:['15s', '1m', '5m', '15m', '1h'], usual:'', depth:20, ...(raw || {})}; g.alerts = cleanAlerts(g.alerts); g.prices = cleanPrices(g.prices); if (![10, 20, 40, 60].includes(g.depth)) g.depth = 20;
  g.events = {kind:['all', 'main', ...Object.keys(KINDS)].includes(g.events?.kind) ? g.events.kind : 'main', least:Math.max(0, +g.events?.least || 0)};
  if (typeof g.zone !== 'string' || g.zone !== 'local' && !goodZone(g.zone)) g.zone = 'local'; g.frames = (Array.isArray(g.frames) ? g.frames : []).filter(f => FRAMES.includes(f)); g.study = cleanStudy(g.study); g.limits = cleanLimits(g.limits); g.book = cleanBook(g.book); G = g; g.templates = Object.fromEntries(Object.entries(g.templates || {}).slice(0, 60).map(([k, v]) => [k, {o:cleanOptions(v?.o), inds:strip(cleanInds(v?.inds))}]));
  g.theme = raw?.theme ? cleanTheme(g.design >= 2 ? g.theme : newDesign(g.theme)) : deskTheme(); if (g.design !== 3) g.theme = newLook(g.theme); g.design = 3; delete g.style; g.themes = Object.fromEntries(Object.entries(g.themes || {}).slice(0, 60).map(([k, v]) => [k, cleanTheme(v)])); g.drawings = cleanDrawings(g.drawings); g.tools = cleanTools(g.tools);
  if (raw?.tabs?.length) g.tabs = raw.tabs.map(cleanTab);
  else {                                                       // first start, or an upgrade from the single-chart version
    const o = store.get('options', {}), main = cleanTab({name:'Main', charts:[{o, inds:store.get('indicators', [])}], panels:{dom:{on:o.dom ?? true}, tape:{on:o.tape ?? true}, news:{on:o.newsPanel ?? false}}});
    g.bigBy = o.bigBy || {}; g.tabs = [main, starter('Order flow'), starter('Heatmap styles'), starter('Day overview')];
  }
  g.tab = clamp(g.tab | 0, 0, g.tabs.length - 1);
}
const tab = () => G.tabs[G.tab];
let saving = null;
function flush() { clearTimeout(saving); saving = null; charts.forEach((c, i) => tab().charts[i] = {o:c.o, inds:strip(c.s.inds)}); store.set('state', G); }
function persist() { clearTimeout(saving); saving = setTimeout(flush, 250); }
addEventListener('pagehide', () => saving && flush());

/* ---- pop-up menus ---- */
let popFrom = null;
function closePop(refocus) { if ($('pop').hidden) return; $('pop').hidden = true; $('pop').replaceChildren(); popFrom?.setAttribute?.('aria-expanded', false); if (refocus) popFrom?.focus?.(); popFrom = null; }
function openPop(from, content, cls = 'menu') {
  if (popFrom === from && from.nodeType) return closePop(); closePop(); popFrom = from;
  const p = $('pop'); p.className = cls; p.replaceChildren(...content); p.hidden = false; const r = from.nodeType ? from.getBoundingClientRect() : {left:from.x, bottom:from.y - 4}, w = p.offsetWidth, h = p.offsetHeight, beside = from.closest?.('.rail'); if (beside) { const b = beside.getBoundingClientRect(), right = b.left > innerWidth / 2; p.style.left = clamp(right ? b.left - w - 6 : b.right + 4, 8, Math.max(8, innerWidth - w - 8)) + 'px'; p.style.top = clamp(r.top - 4, 8, Math.max(8, innerHeight - h - 8)) + 'px'; }
  else p.style.left = clamp(r.left, 8, Math.max(8, innerWidth - w - 8)) + 'px'; if (!beside) p.style.top = clamp(r.bottom + 4, 8, Math.max(8, innerHeight - h - 8)) + 'px'; from.setAttribute?.('aria-expanded', true); p.querySelector('button,input,select')?.focus({preventScroll:true});
}
addEventListener('pointerdown', e => { if (!e.target.closest('#pop') && !popFrom?.contains?.(e.target)) closePop(); }, true);
const item = (label, f, props) => button(label, () => { closePop(); f(); }, props), rule = () => make('hr');
const title = s => make('strong', {textContent:s});
function nameForm(label, value, done) { const box = make('input', {value, maxLength:30, required:true, ariaLabel:label, placeholder:label}); return make('form', {className:'name', onsubmit(e) { e.preventDefault(); const v = box.value.trim(); if (v) { closePop(); done(v); } }}, box, make('button', {textContent:'Save'})); }

/* ---- workspaces ---- */
function renderTabs() {
  $('tabs').replaceChildren(...G.tabs.map((t, i) => button(t.name, e => i === G.tab ? openPop(e.currentTarget, tabMenu()) : openTab(i), {ariaPressed:i === G.tab, title:i === G.tab ? 'Rename, copy or delete' : ''})), button('+', e => openPop(e.currentTarget, addMenu()), {ariaLabel:'New workspace', title:'New workspace'}));
}
function tabMenu() {
  const t = tab(), i = G.tab, shift = d => { const [x] = G.tabs.splice(i, 1); G.tabs.splice(i + d, 0, x); G.tab = i + d; persist(); renderTabs(); };
  return [title('Workspace'), nameForm('Workspace name', t.name, v => { t.name = v; persist(); renderTabs(); }), item('Make a copy', () => { flush(); G.tabs.splice(i + 1, 0, cleanTab({...JSON.parse(JSON.stringify(t)), name:t.name + ' copy'})); openTab(i + 1); }),
    item('Move left', () => shift(-1), {disabled:!i}), item('Move right', () => shift(1), {disabled:i === G.tabs.length - 1}), item('Save to a file', () => { flush(); download(`${t.name}.tidemark.json`, new Blob([JSON.stringify({tidemark:1, workspace:t, theme:G.theme})], {type:'application/json'})); }),
    rule(), item('Delete workspace', () => { flush(); G.tabs.splice(i, 1); charts = []; openTab(Math.max(0, i - 1)); }, {disabled:G.tabs.length < 2})];
}
const addMenu = () => [title('New workspace'), ...Object.keys(STARTERS).map(n => item(n, () => { flush(); G.tabs.push(starter(n)); openTab(G.tabs.length - 1); })), rule(), item('Open a file…', () => $('file').click())];
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const m = JSON.parse(await f.text()); if (!m.tidemark || !m.workspace) throw 0; flush(); G.tabs.push(cleanTab(m.workspace)); if (m.theme) { const t = cleanTheme(m.theme), n = `From ${f.name.replace(/\.tidemark\.json$|\.json$/, '')}`.slice(0, 40); G.themes[n] = {...t, name:n}; } openTab(G.tabs.length - 1); }
  catch { setStatus('offline', 'That file is not a Tidemark workspace'); }
};
const DESK = 'desktop' in document.documentElement.dataset;        // inside the installed program, not in a browser
const askDesk = (what, body) => fetch(`/desktop/${what}`, {method:'POST', body}).then(async r => { const a = await r.json(); if (!r.ok) throw Error(a.error); return a; });
function download(name, blob) {
  if (DESK) return askDesk(`save?name=${encodeURIComponent(name)}`, blob).then(a => toast(true, 'Saved', `${a.name}, in your Downloads folder`), e => toast(false, 'Not saved', e.message || 'The app is not running.'));
  const a = make('a', {href:URL.createObjectURL(blob), download:name}); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function openTab(i) {
  if (charts.length) flush(); G.tab = i; const t = tab(); picked = draft = measured = hover = over = moving = null; tool = null; queue = [];
  charts = LAYOUTS[t.layout].cells.map((_, k) => newChart(t.charts[k].o, t.charts[k].inds)); active = charts[0]; use(active);
  $('charts').replaceChildren(...charts.map(makeCell)); syncBar(active); each(() => { if (D.trades.length || D.minutes.length) rebuild(); }); renderTabs(); arrange(); persist();
}
function setLayout(k) { flush(); const t = tab(); t.layout = k; Object.assign(t, cleanTab(t)); charts = []; openTab(G.tab); }
$('layoutButton').onclick = e => openPop(e.currentTarget, [title('Charts on screen'), ...Object.entries(LAYOUTS).map(([k, l]) => { const pic = make('span', {className:'pic'}, ...l.cells.map(c => { const i = make('i'); i.style.gridArea = c; return i; })); const b = item('', () => setLayout(k), {ariaPressed:tab().layout === k}); b.append(pic, l.name); return b; }),
  rule(), toggle('Show my pointer on every chart', () => G.sync, v => G.sync = v), item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())]);
const toggle = (label, get, set) => { const b = make('input', {type:'checkbox', checked:get(), onchange() { set(b.checked); persist(); redraw(); }}); return make('label', {className:'row'}, b, label); };

/* ---- one chart cell ---- */
function makeCell(c) {
  const el = c.el = {}, act = f => e => { activate(c); f(e); };
  el.big = button('', act(() => enlarge(c)), {className:'corner', title:'Enlarge'}); el.big.append(icon('enlarge')); el.latest = button('', act(resetView), {className:'latest', hidden:true, title:'Back to the latest price'}); el.latest.append(icon('latest')); el.auto = button('Auto', act(() => { S.auto = S.dirty = true; S.fitPrice = O.view === 'flow'; }), {className:'auto', hidden:true, title:'Fit the price scale to the chart again'}); el.mini = make('div', {className:'mini'});
  const cv = c.s.cv = make('canvas', {tabIndex:0, ariaLabel:'Price chart'}); el.cell = make('div', {className:'cell'}, el.filter = makeFilter(c), make('div', {className:'plot'}, cv, el.mini, el.big, el.latest, el.auto));
  el.cell.addEventListener('pointerdown', () => activate(c), true); new ResizeObserver(() => { c.s.dirty = c.s.resized = true; }).observe(cv); pointers(c, cv); syncBar(c); return el.cell;
}
function activate(c) { if (active === c) return; active = c; use(c); arrange(); syncBar(c); }
/* The bars around the charts always show and change the chart you used last. */
function syncBar(c) {
  c.el.filter.hidden = c.o.view !== 'flow'; skin(c); c.s.dirty = true; if (c !== active) return; const o = c.o;
  $('views').replaceChildren(...Object.entries(VIEWS).map(([k, n]) => iconButton({bars:'chart', flow:'heat', tpo:'tpo'}[k], n, () => setView(k), {ariaPressed:o.view === k})));
  const pinned = G.frames.includes(o.frame), own = button('', e => openPop(e.currentTarget, frameMenu()), {ariaHasPopup:'true', title:'Timeframe', className:'now', ariaPressed:!pinned}); own.append(make('span', {textContent:o.frame, className:pinned ? 'known' : ''}), icon('more'));
  $('frames').hidden = o.view !== 'bars'; $('frames').replaceChildren(...G.frames.map(f => button(f, () => setFrame(f), {ariaPressed:o.frame === f})), own); syncTime(); renderSettings();
}
function resetView() { Object.assign(S, {off:8, end:null, ahead:0, tx:0, auto:true, refit:true, dirty:true}); }
function setView(v) { O.view = v; persist(); syncBar(active); resetView(); }
function setFrame(text) { const f = parseFrame(text); if (!f) return false; S.frame = f; O.frame = f.id; persist(); syncBar(active); rebuild(); resetView(); return true; }
function frameMenu() {
  const box = make('input', {placeholder:'10s, 3m, 500t', ariaLabel:'Your own timeframe', value:FRAMES.includes(O.frame) ? '' : O.frame}), say = make('small', {textContent:'s, m, h = time   t = trades   v = volume   r = range in ticks'}), pin = f => { G.frames = G.frames.includes(f) ? G.frames.filter(q => q !== f) : [...G.frames, f].sort((a, b) => FRAMES.indexOf(a) - FRAMES.indexOf(b)); persist(); syncBar(active); const from = $('frames').lastChild; closePop(); openPop(from, frameMenu()); };
  return [title('Timeframe'), ...FRAMES.map(f => make('div', {className:'pair'}, item(f, () => setFrame(f), {ariaPressed:f === O.frame}), starButton(G.frames.includes(f), () => pin(f), 'Keep in the bar'))), make('form', {className:'name', onsubmit(e) { e.preventDefault(); if (setFrame(box.value)) closePop(); else { box.setAttribute('aria-invalid', true); say.textContent = 'Use a number and one letter, like 10s or 500t. Time goes up to 12h.'; } }}, box, make('button', {textContent:'Use'})), say];
}
const starButton = (on, f, label) => { const b = button('', f, {className:'star', ariaPressed:on, title:label, ariaLabel:label}); b.append(icon('star')); return b; };
function enlarge(c) { const t = tab(), i = charts.indexOf(c); t.max = t.max === i ? null : i; arrange(); }
function savePicture() { const p = make('canvas', {width:S.cv.width, height:S.cv.height}), g = p.getContext('2d'); g.fillStyle = C.bg; g.fillRect(0, 0, p.width, p.height); g.drawImage(S.cv, 0, 0); p.toBlob(b => download(`${D.root}-${O.view === 'bars' ? O.frame : O.view}.png`, b)); }
$('pictureButton').onclick = savePicture; $('indButton').onclick = () => openIndicators();

/* ---- arranging charts and side panels ---- */
let asked = '';          // the panel opened last: it gets its place first when the window is too narrow for all of them
function arrange() {
  const t = tab(), L = LAYOUTS[t.layout], box = $('charts'), one = t.max !== null && charts[t.max];
  box.style.gridTemplateColumns = one ? 'minmax(0,1fr)' : t.cols.map(f => `minmax(0,${f}fr)`).join(' '); box.style.gridTemplateRows = one ? 'minmax(0,1fr)' : t.rows.map(f => `minmax(0,${f}fr)`).join(' ');
  charts.forEach((c, i) => { c.el.cell.hidden = !!one && one !== c; c.el.cell.style.gridArea = one ? '1/1/2/2' : L.cells[i]; c.el.cell.classList.toggle('active', c === active && charts.length > 1 && !one); c.el.big.title = one ? 'Show all charts' : 'Enlarge'; c.el.big.ariaPressed = !!one; c.el.big.hidden = charts.length < 2; c.s.dirty = true; });
  let room = $('charts').parentElement.clientWidth - 90 - 340 * (one ? 1 : L.cols) - ($('look').hidden && $('sets').hidden ? 0 : 310); const spare = room + 44 + 190 * (one ? 1 : L.cols), at = t.row.indexOf('charts'); $('charts').style.order = at;      // spare: when the charts make themselves small for a panel you just opened
  for (const k of [...t.row].sort((a, b) => (b === asked) - (a === asked))) if (k !== 'charts') { const p = t.panels[k], e = $(k), i = t.row.indexOf(k), must = p.on && k === asked && spare >= 200, on = must || p.on && room >= p.w, wide = must ? Math.min(p.w, spare) : p.w; if (on) room -= wide; e.hidden = !on; e.style.order = i; e.style.width = wide + 'px'; e.classList.toggle('leftSide', i < at); $(k + 'Button').setAttribute('aria-pressed', on); }
  D.dirty = true; requestAnimationFrame(gutters);
}
function gutters() {
  $('charts').querySelectorAll('.gutter').forEach(g => g.remove()); const t = tab(), L = LAYOUTS[t.layout]; if (t.max !== null || charts.length < 2) return;
  const box = $('charts').getBoundingClientRect(), add = (list, k, across) => {
    const total = list.reduce((a, b) => a + b), span = across ? box.width : box.height, pos = list.slice(0, k).reduce((a, b) => a + b) / total * span, g = make('div', {className:'gutter ' + (across ? 'v' : 'h')}); g.style[across ? 'left' : 'top'] = pos - 4 + 'px';
    if (!across && t.layout === 'left') g.style.left = t.cols[0] / (t.cols[0] + t.cols[1]) * box.width + 'px';
    g.onpointerdown = e => { g.setPointerCapture(e.pointerId); const from = across ? e.clientX : e.clientY, a = list[k - 1], b = list[k]; g.onpointermove = m => { const d = ((across ? m.clientX : m.clientY) - from) / span * total, v = clamp(a + d, (a + b) * .15, (a + b) * .85); list[k - 1] = v; list[k] = a + b - v; const f = list.map(q => `minmax(0,${q}fr)`).join(' '); $('charts').style[across ? 'gridTemplateColumns' : 'gridTemplateRows'] = f; g.style[across ? 'left' : 'top'] = pos - 4 + (v - a) / total * span + 'px'; }; g.onpointerup = g.onpointercancel = () => { g.onpointermove = null; persist(); arrange(); }; };
    $('charts').append(g);
  };
  for (let k = 1; k < L.cols; k++) add(t.cols, k, true); for (let k = 1; k < L.rows; k++) add(t.rows, k, false);
}
addEventListener('resize', arrange);
for (const k of Object.keys(PANELS)) {
  const e = $(k), name = e.getAttribute('aria-label'), shift = d => { const r = tab().row, i = r.indexOf(k), j = clamp(i + d, 0, r.length - 1); r.splice(i, 1); r.splice(j, 0, k); persist(); arrange(); };
  $(k + 'Button').onclick = () => {
    const p = tab().panels[k]; p.on = e.hidden; if (p.on) asked = k; arrange(); if (p.on && e.hidden && !($('sets').hidden && $('look').hidden)) { closeSettings(); $('look').hidden = true; $('lookButton').setAttribute('aria-pressed', false); arrange(); }
    if (p.on && e.hidden) { p.on = false; toast(false, `No room for ${name}`, 'Make the window wider, or show fewer charts.'); }
    persist();
  };
  const head = make('div', {className:'head', title:'Drag to move this panel'}, make('span', {textContent:name}), button('‹', () => shift(-1), {ariaLabel:`Move ${name} left`}), button('›', () => shift(1), {ariaLabel:`Move ${name} right`}), button('×', () => $(k + 'Button').click(), {ariaLabel:`Hide ${name}`, title:'Hide'})), grip = make('div', {className:'grip'}); e.prepend(head, grip);
  head.onpointerdown = d => {
    if (d.target.closest('button,select')) return; head.setPointerCapture(d.pointerId); let to = null;
    head.onpointermove = m => { if (Math.abs(m.clientX - d.clientX) < 12) return; document.querySelectorAll('.drop').forEach(q => q.classList.remove('drop', 'after')); const r = tab().row.filter(q => q !== k && !$(q).hidden); to = null; for (const q of r) { const b = $(q).getBoundingClientRect(); if (m.clientX >= b.left && m.clientX <= b.right) { const after = m.clientX > b.left + b.width / 2; to = [q, after]; $(q).classList.add('drop'); $(q).classList.toggle('after', after); } } };
    head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; document.querySelectorAll('.drop').forEach(q => q.classList.remove('drop', 'after')); if (!to) return; const r = tab().row; r.splice(r.indexOf(k), 1); r.splice(r.indexOf(to[0]) + (to[1] ? 1 : 0), 0, k); to = null; persist(); arrange(); };
  };
  grip.onpointerdown = d => { grip.setPointerCapture(d.pointerId); const p = tab().panels[k], w = p.w, dir = e.classList.contains('leftSide') ? 1 : -1; grip.onpointermove = m => { p.w = clamp(w + (m.clientX - d.clientX) * dir, 130, Math.min(560, innerWidth - 340)); e.style.width = p.w + 'px'; D.dirty = true; }; grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = null; persist(); arrange(); }; };
}
new ResizeObserver(() => D.dirty = true).observe($('ladder')); new ResizeObserver(() => D.dirty = true).observe($('prints')); new ResizeObserver(() => eventsDue = D.dirty = true).observe($('eventsList'));

/* ---- appearance ---- */
/* A new theme keeps the changes made to the heatmap styles, which have colors of their own. */
function setTheme(n) {
  const t = G.theme, kept = Object.fromEntries(Object.entries(t.own).filter(([k]) => /^(bk|at|dc)_/.test(k)));
  G.theme = G.themes[n] ? cleanTheme(G.themes[n]) : cleanTheme({name:n, base:n, main:THEMES[n], own:kept, scale:t.scale}); applyTheme(); persist(); if (!$('look').hidden) renderLook();
}
$('startButton').hidden = !DESK; $('startButton').onclick = () => { flush(); askDesk('start').then(a => { location.href = a.url; }, e => toast(false, 'That did not work', e.message)); };
function openLook() { $('sets').hidden = true; $('setButton').setAttribute('aria-pressed', false); $('look').hidden = false; $('lookButton').setAttribute('aria-pressed', true); arrange(); renderLook(); }
$('lookButton').onclick = () => { if ($('look').hidden) return openLook(); $('look').hidden = true; $('lookButton').setAttribute('aria-pressed', false); arrange(); };
$('lookClose').onclick = () => $('lookButton').click();
function renderLook(open = [...document.querySelectorAll('#lookBody details[open]')].map(d => d.dataset.k)) {
  const t = G.theme, all = {...THEMES}, names = [...Object.keys(THEMES), ...Object.keys(G.themes)], theme = make('select', {ariaLabel:'Theme', onchange() { setTheme(theme.value); }}, ...names.map(n => make('option', {textContent:n, value:n}))); theme.value = t.name;
  const swatch = (label, get, set, undo) => { const b = make('input', {type:'color', value:get(), oninput() { set(b.value); applyTheme(); persist(); if (!undo) refresh(); else reset.hidden = false; }}), reset = undo && button('Reset', () => { undo(); applyTheme(); persist(); b.value = get(); reset.hidden = true; }); if (reset) reset.hidden = !undo.changed(); const l = make('label', {className:'swatch'}, b, label), row = make('div', {className:'sw'}, l, reset || ''); row.update = () => { b.value = get(); }; return row; };
  const rows = [], refresh = () => rows.forEach(r => r.update()), scale = make('input', {type:'range', min:.9, max:1.25, step:.05, value:t.scale, oninput() { t.scale = +scale.value; redraw(); persist(); }});
  const groups = Object.entries(PARTS).map(([name, list]) => { const d = make('details', {open:open.includes(name)}, make('summary', {textContent:name})); d.dataset.k = name; for (const [k, label] of list) { const undo = () => { delete t.own[k]; }; undo.changed = () => k in t.own; const r = swatch(label, () => C[k], v => t.own[k] = v, undo); rows.push(r); d.append(r); } return d; });
  const mine = !!G.themes[t.name];
  $('lookBody').replaceChildren(make('label', {className:'row field'}, 'Theme', theme), make('h3', {textContent:'Main colors'}), make('p', {textContent:'Change one and everything that uses it follows.'}), ...Object.entries(MAIN).map(([k, label]) => swatch(label, () => t.main[k], v => t.main[k] = v)),
    make('h3', {textContent:'Every single color'}), ...groups, make('label', {className:'row field'}, 'Chart text size', scale), make('h3', {textContent:'Keep it'}), nameForm('Theme name', mine ? t.name : '', v => { const n = THEMES[v] ? v + ' (mine)' : v; t.name = n; G.themes[n] = JSON.parse(JSON.stringify(t)); persist(); renderLook(); }),
    make('div', {className:'group'}, button('Undo all changes', () => { G.theme = mine ? cleanTheme(G.themes[t.name]) : cleanTheme({name:t.name, base:t.name, main:THEMES[t.name]}); applyTheme(); persist(); renderLook(); }), mine ? button('Delete theme', () => { delete G.themes[t.name]; G.theme = cleanTheme({name:'Tidemark'}); applyTheme(); persist(); renderLook(); }) : ''));
}

/* ---- news ---- */
let calendar = [], mine = store.get('events', []), newsSeen = false;
const mergeNews = () => { D.news = [...calendar, ...mine.map(e => ({...e, country:'Mine', impact:'High', mine:true}))].sort((a, b) => a.t - b.t); redraw(); renderNews(); };
function countdown(ms) { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${two(Math.floor(s / 60) % 60)}m` : `${Math.floor(s / 60)}m ${two(s % 60)}s`; }
function renderNews() {
  const list = $('newsList'), now = Date.now(), shown = newsShown(), upcoming = shown.find(e => e.t > now), out = []; let day = '';
  for (const e of shown) {
    const d = dateText(e.t, {weekday:'long', day:'numeric', month:'short'}); if (d !== day) out.push(make('li', {className:'day', textContent:day = d}));
    const facts = [e.actual && 'Actual ' + e.actual, e.forecast && 'forecast ' + e.forecast, e.previous && 'previous ' + e.previous].filter(Boolean).join(', ');
    const li = make('li', {className:`${e.t < now ? 'past ' : ''}${e.impact === 'High' ? 'high' : ''}`}, make('time', {textContent:clock(e.t)}), make('div', {}, make('b', {textContent:e.title}), facts ? make('small', {textContent:facts}) : ''));
    if (e.mine) li.append(button('Remove', () => { mine = mine.filter(m => m.t !== e.t || m.title !== e.title); store.set('events', mine); mergeNews(); })); if (e === upcoming) li.classList.add('next'); out.push(li);
  }
  if (!out.length) out.push(make('li', {className:'day', textContent:'Nothing to show. Try a lower importance, or add your own event.'}));
  const y = list.scrollTop; list.replaceChildren(...out); list.scrollTop = y; $('newsNote').textContent = D.newsNote; tickNews();
  if (!newsSeen && list.clientHeight && shown.length) { newsSeen = true; list.scrollTop = upcoming ? Math.max(0, list.querySelector('.next').offsetTop - list.offsetTop - 60) : list.scrollHeight; }
}
function tickNews() { const e = newsShown().find(x => x.t > Date.now()), soon = e && e.t - Date.now() < 36e5; $('next').textContent = e ? `${e.title} in ${countdown(e.t - Date.now())}` : ''; $('next').hidden = !e || !soon && !tab().panels.news.on; }
$('newsForm').onsubmit = e => { e.preventDefault(); const at = Date.parse($('newsWhen').value + 'Z'), t = at - zoneShift(at), name = $('newsTitle').value.trim(); if (!t || !name) return; mine = [...mine, {t, title:name}]; store.set('events', mine); e.target.reset(); mergeNews(); };

/* ---- events and alerts ---- */
$('alertButton').onclick = e => openPop(e.currentTarget, alertMenu(), 'sheet half');

/* ---- data ---- */
let ws;
function setStatus(s, n) {
  const was = D.status; D.status = s; $('status').dataset.s = s; $('status').textContent = {live:'Live', demo:'Demo', offline:'Offline', connecting:'Connecting…', stale:'Old data', replay:'Replay'}[s] + (n ? ': ' + n.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : '');
  const bad = s === 'stale' || s === 'offline', why = n || 'no connection'; $('flag').hidden = !bad || !D.trades.length; $('flag').textContent = `Not live: ${why[0].toLowerCase() + why.slice(1)}`; $('last').classList.toggle('old', bad);
  if (bad && was !== s && (was === 'live' || was === 'demo')) announce('lost', '', false, s === 'stale' ? 'No new data' : 'Connection lost', why);
}
/* The best orders on each side, read from the book on screen. Used for replay, where nobody sends them. */
function bestOf(side) { const out = []; for (const [p, s] of D.depth) if (s * side > 0) out.push([p, Math.abs(s)]); return out.sort((a, b) => (a[0] - b[0]) * side).slice(0, 60); }
/* Everything new on screen comes through here, live or replayed. */
function receive(m) {
  if (m.type === 'init') {
    const same = D.contract === m.contract; if (!same) setTimeout(renderJournal); Object.assign(D, {tick:m.tick, root:m.root, contract:m.contract, day:m.day, bigDefault:m.big, minutes:m.minutes, trades:m.trades}); loadBook(m.book); loadEvents(m.events);
    if (m.symbols) $('symbol').replaceChildren(...m.symbols.map(s => make('option', {textContent:s}))); $('symbol').value = m.root; document.title = `${replay ? 'Replay ' : ''}${m.contract} Tidemark`;
    if (!same) { domMid = null; draft = moving = null; clearMeasure(); pickDrawing(null); keepNow(); heard.clear(); syncTools(); } each(() => { rebuild(); if (!same) resetView(); else if (replay) S.end = null; });
  } else {
    for (const t of m.trades) D.trades.push(t); if (m.trades.length) each(() => { for (const t of m.trades) add(t); S.indsDue = true; });
    if (D.trades.length > 420000) D.trades.splice(0, 20000); for (const r of m.rows || (m.book ? [m.book] : [])) addBook(r); for (const e of m.events) D.log.push(e);
  }
  D.ms = m.ms; D.at = performance.now(); const old = m.status === 'stale' || m.status === 'offline'; if (!replay) D.pace = 1;
  D.bids = old ? [] : m.bids || bestOf(-1); D.asks = old ? [] : m.asks || bestOf(1); setStatus(m.status, m.note);
  if (m.type === 'update') checkAlerts(m.trades, m.events.map(putEvent)); redraw();
}
$('symbol').onchange = e => { setStatus('connecting'); ws.send(JSON.stringify({symbol:e.target.value})); };
function connect() {
  ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'news') { calendar = m.events; D.newsNote = m.note; return mergeNews(); }
    if (!replay) receive(m);
  };
  ws.onclose = () => { if (!replay) { D.bids = []; D.asks = []; redraw(); setStatus('offline', 'App stopped, retrying…'); } setTimeout(connect, 2000); };
}
setInterval(() => {                                // the page itself also notices when nothing arrives any more
  if (!replay && ws?.readyState === 1 && (D.status === 'live' || D.status === 'demo') && performance.now() - D.at > 3000) { D.bids = []; D.asks = []; setStatus('stale', 'The app stopped sending'); redraw(); }
}, 1000);
let eventsAt = 0;
let acted = 0; for (const k of ['pointerdown', 'pointerup', 'keydown', 'input', 'change', 'click']) addEventListener(k, () => { acted = performance.now(); }, true);    // what you do yourself shows at once
function frame() {
  requestAnimationFrame(frame);                            // first, so one failed drawing cannot freeze the app
  each(c => {
    const here = S.geo && S.last ? Math.abs(S.last[1] - S.mid) * S.z[O.view].h < S.geo.ph / 2 : true, live = here && (O.view === 'bars' ? S.off > -1 : O.view === 'flow' ? S.end === null : S.tx < 60); if (c.el.latest.hidden !== live) c.el.latest.hidden = live; if (c.el.auto.hidden !== S.auto) c.el.auto.hidden = S.auto;
    // a picture that is slow to draw (many hours on screen) is drawn less often, but quickly while you move it
    const t0 = performance.now(), busy = t0 - Math.max(S.moved || 0, acted) < 600; if (!S.dirty || c.el.cell.hidden || S.cost > 12 && !S.resized && t0 - S.drawn < Math.min(1000, S.cost * (busy ? .5 : 6))) return;
    S.dirty = false; if (S.tpo && S.cv.clientWidth > 160 && S.cv.clientHeight > 90) DRAW[O.view](); S.drawn = performance.now(); const took = S.drawn - t0; S.cost = Math.min(took, S.took ?? took); S.took = took; S.resized = false;    // one slow drawing alone does not count
  });
  if (D.dirty) { D.dirty = false; drawLadder(); drawTape(); tickJournal(); if (eventsDue && performance.now() - eventsAt > 400) { eventsAt = performance.now(); renderEvents(); } if (S.last) $('last').textContent = fmt(S.last[1]); }
}

/* ---- moving a chart ----
   Wheel: stretch time, the right edge stays. With Ctrl: around the pointer. With Shift, or sideways: scroll through time.
   Drag the chart: move it any way. Drag or wheel on the prices: stretch prices around the middle. Drag or wheel on the times: stretch time.
   Double-click the prices: fit them again. Double-click the chart: back to the start view. */
const WIDTHS = {bars:[1.2, 420], flow:[.03, 80], tpo:[1, 40]}, setEnd = e => { const now = nowMs(); if (e >= now) { S.end = null; S.ahead = Math.min(e - now, S.edge * .8 / S.z.flow.w * 1000); } else { S.end = e; S.ahead = 0; } };
function zoomTime(k, at = null) {
  const v = O.view, z = S.z[v], w0 = z.w, pw = S.pw; if (!pw) return; const w = z.w = clamp(w0 * k, ...WIDTHS[v]);
  if (v === 'bars') { const was = S.off; S.off += (pw - (at ?? pw)) * (1 / w - 1 / w0); if (at === null && was > 0) S.off = Math.min(was, Math.max(pw * .22, was * w0) / w); }       // empty space at the right never takes over the picture
  else if (v === 'flow') { if (S.end !== null || at !== null) { const x = (at ?? pw) - S.edge, end = S.end ?? nowMs() + S.ahead; setEnd(end + x * 1000 * (1 / w0 - 1 / w)); } else S.ahead = Math.min(S.ahead, Math.max(S.edge * .2, S.ahead / 1000 * w0) / w * 1000); if (S.auto) S.fitPrice = true; }
  else if (at !== null) S.tx = at - pw + 34 - (at - pw + 34 - S.tx) * w / w0; else if (S.tx > 0) S.tx *= w / w0;
  S.dirty = true;
}
function moveTime(px) { const z = S.z[O.view]; if (O.view === 'flow') { if (S.edge) setEnd((S.end ?? nowMs() + S.ahead) - px / z.w * 1000); } else if (O.view === 'tpo') S.tx = Math.max(S.tx + px, -S.pw * .8); else S.off -= px / z.w; S.dirty = true; }
function zoomPrice(k) { const z = S.z[O.view]; if (S.mid === null) return; z.h = clamp(z.h * k, .002, 60); S.auto = false; S.dirty = true; }
/* Which part of the canvas is under the pointer: the chart, the prices, or the times. */
function partAt(x, y) { const v = S.geo, W = S.cv.clientWidth, H = S.cv.clientHeight, ax = v?.ax ?? W - AXIS; return y > (O.view === 'tpo' ? v?.ph ?? H : H - TIME) ? 'time' : x >= ax && x < ax + AXIS ? 'price' : 'chart'; }
function pointers(c, cv) {
  let drag = null; const s = c.s, inside = e => { activate(c); return [e.offsetX, e.offsetY]; }, cursor = k => { if (cv.dataset.at !== k) cv.dataset.at = k; };
  cv.onpointerdown = e => {
    if (e.button) return; const [x, y] = inside(e), had = measured, part = partAt(x, y); clearMeasure(); cv.setPointerCapture(e.pointerId); if (had && !tool && !e.shiftKey) return; if (part === 'chart' && drawingDown(c, x, y, e)) return;
    drag = {part, x:e.clientX, y:e.clientY, lx:e.clientX, ly:e.clientY, h:S.z[O.view].h, from:x, y0:y, free:!S.auto, moved:false};
  };
  cv.onpointerup = cv.onpointercancel = e => { const was = drag; drag = null; cursor(partAt(e.offsetX, e.offsetY)); if (!was) drawingUp(e.offsetX, e.offsetY); else if (!was.moved && was.part === 'chart') drawingClick(c, e.offsetX, e.offsetY); };
  cv.onpointermove = e => {
    s.mouse = {x:e.offsetX, y:e.offsetY}; s.dirty = true; s.moved = performance.now(); const v = s.geo;
    if (v && G.sync && charts.length > 1) { use(c); hover = e.offsetX < v.pw && e.offsetY < v.ph ? {s, p:Math.round(v.P(e.offsetY)), t:v.T ? v.T(e.offsetX) : null} : null; use(active); for (const q of charts) q.s.dirty = true; }
    if (!drag) { use(c); const part = partAt(e.offsetX, e.offsetY); cursor(part); use(active); if (active === c) drawingMove(e.offsetX, e.offsetY, e); return; }
    const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly, far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y); if (!drag.moved && far <= 3) return;
    if (!drag.moved) { drag.moved = true; drag.lx = drag.x; drag.ly = drag.y; return cv.onpointermove(e); } drag.lx = e.clientX; drag.ly = e.clientY; if (S.mid === null) return;
    if (drag.part === 'price') { const H = S.geo.ph, at = y => H - y + H * .2, k = at(Math.min(H, drag.y0 + e.clientY - drag.y)) / at(drag.y0); S.z[O.view].h = clamp(drag.h * k, .002, 60); S.auto = false; }
    else if (drag.part === 'time') { const pw = S.pw, left = x => clamp(pw - x, 8, pw * 3); zoomTime(left(e.offsetX) / left(e.offsetX - dx)); }
    else { cursor('hand'); moveTime(dx); if (drag.free) S.mid += dy / S.z[O.view].h; else if (Math.abs(e.clientY - drag.y) > 10) { drag.free = true; S.auto = false; S.mid += (e.clientY - drag.y) / S.z[O.view].h; } }
  };
  cv.onpointerleave = () => { s.mouse = null; hover = null; redraw(); };
  cv.ondblclick = e => { const [x, y] = inside(e), part = partAt(x, y); if (part === 'price') { S.auto = S.dirty = true; S.fitPrice = O.view === 'flow'; } else if (!drawingTwice(c, x, y)) resetView(); };
  cv.oncontextmenu = e => { e.preventDefault(); const [x, y] = inside(e); if (tool || draft) { setTool(null); return; } const h = S.geo && x < S.geo.pw && y < S.geo.ph && touch(x, y); if (h && h.part !== 'inside') { pickDrawing(h.d, c); return openPop({x:e.clientX, y:e.clientY}, drawingMenu(h.d), 'menu keys'); } popAt = {x:e.clientX, y:e.clientY}; openPop(popAt, chartMenu(c, {x, y}), 'menu keys'); };
  cv.onkeydown = e => {
    if (replay || e.altKey || e.ctrlKey || e.metaKey) return; const step = {ArrowLeft:1, ArrowRight:-1}[e.key], k = {'+':1.2, '=':1.2, '-':1 / 1.2}[e.key];
    if (step) moveTime(step * Math.max(24, S.z[O.view].w)); else if (k) zoomTime(k); else if (e.key === 'Home') resetView(); else return; e.preventDefault();
  };
  cv.addEventListener('wheel', e => {
    e.preventDefault(); activate(c); if (S.mid === null) return; S.moved = performance.now(); const line = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * line, dy = e.deltaY * line, f = Math.exp(-clamp(dy, -240, 240) * .0014);
    if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) return moveTime(-(dx || dy)); if (partAt(e.offsetX, e.offsetY) === 'price') return zoomPrice(f); zoomTime(f, e.ctrlKey ? clamp(e.offsetX, 0, S.pw) : null);
  }, {passive:false});
}
addEventListener('keydown', e => { if (e.key !== 'Escape') return; closePop(true); if (draft?.d && TOOL[draft.d.type].n === 0 && draft.d.pts.length > 2) { draft.d.pts.pop(); finishDraft(); } else if (tool) setTool(null); clearMeasure(); if (picked) pickDrawing(null); });

