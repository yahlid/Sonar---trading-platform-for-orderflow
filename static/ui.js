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
  const raw = store.get('state', null), g = {tab:0, bigBy:{}, impact:'Medium', country:'USD', sync:true, usual:'', depth:20, ...(raw || {})}; g.alerts = cleanAlerts(g.alerts); g.prices = cleanPrices(g.prices); if (![10, 20, 40, 60].includes(g.depth)) g.depth = 20;
  g.events = {kind:['all', 'main', ...Object.keys(KINDS)].includes(g.events?.kind) ? g.events.kind : 'main', least:Math.max(0, +g.events?.least || 0)};
  g.study = cleanStudy(g.study); g.limits = cleanLimits(g.limits); g.book = cleanBook(g.book); G = g; g.templates = Object.fromEntries(Object.entries(g.templates || {}).slice(0, 60).map(([k, v]) => [k, {o:cleanOptions(v?.o), inds:strip(cleanInds(v?.inds))}]));
  g.theme = cleanTheme(g.design === 2 ? g.theme : newDesign(g.theme)); g.design = 2; g.themes = Object.fromEntries(Object.entries(g.themes || {}).slice(0, 60).map(([k, v]) => [k, cleanTheme(v)])); g.drawings = cleanDrawings(g.drawings);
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
  const p = $('pop'); p.className = cls; p.replaceChildren(...content); p.hidden = false; const r = from.nodeType ? from.getBoundingClientRect() : {left:from.x, bottom:from.y - 4}, w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = clamp(r.left, 8, Math.max(8, innerWidth - w - 8)) + 'px'; p.style.top = clamp(r.bottom + 4, 8, Math.max(8, innerHeight - h - 8)) + 'px'; from.setAttribute?.('aria-expanded', true); p.querySelector('button,input,select')?.focus({preventScroll:true});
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
  if (charts.length) flush(); G.tab = i; const t = tab(); picked = draft = measured = hover = null; tool = null; queue = [];
  charts = LAYOUTS[t.layout].cells.map((_, k) => newChart(t.charts[k].o, t.charts[k].inds)); active = charts[0]; use(active);
  $('charts').replaceChildren(...charts.map(makeCell)); each(() => { if (D.trades.length || D.minutes.length) rebuild(); }); renderTabs(); arrange(); persist();
}
function setLayout(k) { flush(); const t = tab(); t.layout = k; Object.assign(t, cleanTab(t)); charts = []; openTab(G.tab); }
$('layoutButton').onclick = e => openPop(e.currentTarget, [title('Charts on screen'), ...Object.entries(LAYOUTS).map(([k, l]) => { const pic = make('span', {className:'pic'}, ...l.cells.map(c => { const i = make('i'); i.style.gridArea = c; return i; })); const b = item('', () => setLayout(k), {ariaPressed:tab().layout === k}); b.append(pic, l.name); return b; }),
  rule(), toggle('Show my pointer on every chart', () => G.sync, v => G.sync = v), item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())]);
const toggle = (label, get, set) => { const b = make('input', {type:'checkbox', checked:get(), onchange() { set(b.checked); persist(); redraw(); }}); return make('label', {className:'row'}, b, label); };

/* ---- one chart cell ---- */
function makeCell(c) {
  const el = c.el = {}, act = f => e => { activate(c); f(e); };
  el.views = make('div', {className:'group wide views', role:'group', ariaLabel:'View'}, ...Object.entries(VIEWS).map(([k, n]) => button(n, act(() => setView(k)))));
  el.view = make('select', {className:'slim', ariaLabel:'View', onchange:act(e => setView(e.target.value))}, ...Object.entries(VIEWS).map(([k, n]) => make('option', {value:k, textContent:n})));
  el.frames = make('div', {className:'group roomy', role:'group', ariaLabel:'Timeframe'}, ...FRAMES.map(f => button(f, act(() => setFrame(f)))));
  el.tf = button('', act(e => openPop(e.currentTarget, frameMenu())), {title:'Timeframe', ariaHasPopup:'true'}); el.look = button('', act(e => openPop(e.currentTarget, lookMenu(), 'sheet half')), {title:'Heatmap style and bubbles', ariaHasPopup:'true'}); el.draw = button('Draw', act(e => tool ? setTool(null) : openPop(e.currentTarget, drawMenu())), {ariaHasPopup:'true'});
  el.big = button('', act(() => enlarge(c)), {}); el.set = button('Settings', act(e => openPop(e.currentTarget, settings(), 'sheet')), {ariaHasPopup:'true'}); el.ind = button('Indicators', act(openIndicators)); el.more = button('More', act(e => openPop(e.currentTarget, chartMenu(c))), {ariaHasPopup:'true'}); el.latest = button('Back to latest', act(resetView), {className:'latest', hidden:true}); el.mini = make('div', {className:'mini'});
  el.bar = make('div', {className:'bar'}, el.views, el.view, el.frames, el.tf, el.look, el.set, el.ind, el.draw, make('span', {className:'gap'}), el.latest, el.big, el.more);
  const cv = c.s.cv = make('canvas', {tabIndex:0, ariaLabel:'Price chart'}); el.cell = make('div', {className:'cell'}, el.bar, el.filter = makeFilter(c), el.mini, make('div', {className:'plot'}, cv));
  el.cell.addEventListener('pointerdown', () => activate(c), true); new ResizeObserver(() => c.s.dirty = true).observe(cv); new ResizeObserver(() => fitBar(c)).observe(el.bar); pointers(c, cv); syncBar(c); return el.cell;
}
function activate(c) { if (active === c) return; active = c; use(c); arrange(); }
function syncBar(c) {
  const {el, o} = c; [...el.views.children].forEach((b, i) => b.setAttribute('aria-pressed', Object.keys(VIEWS)[i] === o.view)); el.view.value = o.view;
  [...el.frames.children].forEach(b => b.setAttribute('aria-pressed', b.textContent === o.frame)); { const own = !FRAMES.includes(o.frame); el.tf.replaceChildren(make('span', {className:'short', textContent:o.frame}), make('span', {className:'long', textContent:own ? o.frame : 'Other'})); el.tf.setAttribute('aria-pressed', own); } el.frames.hidden = el.tf.hidden = o.view !== 'bars'; el.look.hidden = o.view !== 'flow'; el.look.textContent = LOOKS[o.look].name.replace(' style', '').replace('My theme colors', 'My colors'); el.filter.hidden = o.view !== 'flow'; skin(c); fitBar(c); c.s.dirty = true;
}
function resetView() { Object.assign(S, {right:0, end:null, tx:0, follow:true, refit:true, dirty:true}); }
function setView(v) { O.view = v; persist(); syncBar(active); resetView(); }
function setFrame(text) { const f = parseFrame(text); if (!f) return false; S.frame = f; O.frame = f.id; persist(); syncBar(active); rebuild(); resetView(); return true; }
function frameMenu() {
  const box = make('input', {placeholder:'10s, 3m, 500t', ariaLabel:'Your own timeframe', value:FRAMES.includes(O.frame) ? '' : O.frame}), say = make('small', {textContent:'s, m, h = time   t = trades   v = volume   r = range in ticks'});
  return [title('Timeframe'), make('div', {className:'grid5'}, ...FRAMES.map(f => item(f, () => setFrame(f), {ariaPressed:f === O.frame}))), make('form', {className:'name', onsubmit(e) { e.preventDefault(); if (setFrame(box.value)) closePop(); else { box.setAttribute('aria-invalid', true); say.textContent = 'Use a number and one letter, like 10s or 500t. Time goes up to 12h.'; } }}, box, make('button', {textContent:'Use'})), say];
}
const drawMenu = () => [title('Draw'), ...Object.entries(TOOLS).map(([k, n]) => item(n, () => setTool(k), {disabled:O.view === 'tpo' && k !== 'hline'})), rule(), item('Remove all drawings on this market', () => { G.drawings[D.root] = []; picked = null; showMini(); persist(); redraw(); }, {disabled:!drawingList().length})];
function enlarge(c) { const t = tab(), i = charts.indexOf(c); t.max = t.max === i ? null : i; arrange(); }
function fitBar(c) {     // what does not fit in a narrow bar moves into the More menu
  const {bar, big, draw, latest, ind, set, look, tf} = c.el, all = [big, draw, latest, ind, set, look, tf]; for (const b of all) b.classList.remove('off');
  for (const b of all) { if (bar.scrollWidth <= bar.clientWidth) return; b.classList.add('off'); }
}
function chartMenu(c, at) {
  const names = Object.keys(G.templates), here = at && c.s.geo ? pointAt(at.x, at.y) : null;
  const apply = t => { c.o = cleanOptions(t.o); c.s.inds = cleanInds(t.inds); c.s.frame = parseFrame(c.o.frame); use(c); rebuild(); resetView(); syncBar(c); persist(); };
  const e = c.el, no = b => b.classList.contains('off') && !b.hidden, spare = [no(e.look) && item('Heatmap style', () => openPop(e.more, lookMenu(), 'sheet half')), no(e.tf) && item('Timeframe', () => openPop(e.more, frameMenu())), no(e.set) && item('Settings', () => openPop(e.more, settings(), 'sheet')), no(e.ind) && item('Indicators', openIndicators), no(e.draw) && item('Draw', () => openPop(e.more, drawMenu())), no(e.big) && item(e.big.textContent, () => enlarge(c))].filter(Boolean);     // what a narrow bar has no room for
  const noted = here && tab().panels.journal.on ? openTrade() ? [item(`I closed at ${fmt(here.p)}`, () => gotOut(here.t, here.p))] : [item(`I bought at ${fmt(here.p)}`, () => gotIn(1, here.t, here.p)), item(`I sold at ${fmt(here.p)}`, () => gotIn(-1, here.t, here.p))] : [];
  return [...spare, spare.length && rule(), ...noted, noted.length && rule(), here && !replay && item(`Alert at ${fmt(here.p)}`, () => addPrice(here.p)), here && item(`Line at ${fmt(here.p)}`, () => { drawingList().push({type:'hline', a:here, b:{...here}, color:C.draw, text:''}); persist(); redraw(); }), item('Back to latest', resetView), item('Save picture', () => { const p = make('canvas', {width:S.cv.width, height:S.cv.height}), g = p.getContext('2d'); g.fillStyle = C.bg; g.fillRect(0, 0, p.width, p.height); g.drawImage(S.cv, 0, 0); p.toBlob(b => download(`${D.root}-${O.view === 'bars' ? O.frame : O.view}.png`, b)); }),
    rule(), title('Chart templates'), ...names.map(n => make('div', {className:'pair'}, item(n + (G.usual === n ? ' (used for new charts)' : ''), () => apply(G.templates[n])), button('New charts', () => { G.usual = G.usual === n ? '' : n; persist(); openPopAgain(c, at); }, {title:'Use this template whenever a chart is added', ariaPressed:G.usual === n}), button('Delete', () => { delete G.templates[n]; if (G.usual === n) G.usual = ''; persist(); openPopAgain(c, at); }))),
    nameForm('Save this chart as…', '', v => { G.templates[v] = {o:{...O}, inds:strip(S.inds)}; persist(); }), rule(), item('Back to standard settings', () => apply({o:{view:O.view, frame:O.frame}, inds:[]}))].filter(Boolean);
}
function openPopAgain(c, at) { const from = popFrom; closePop(); openPop(from, chartMenu(c, at)); }

/* ---- arranging charts and side panels ---- */
let asked = '';          // the panel opened last: it gets its place first when the window is too narrow for all of them
function arrange() {
  const t = tab(), L = LAYOUTS[t.layout], box = $('charts'), one = t.max !== null && charts[t.max];
  box.style.gridTemplateColumns = one ? 'minmax(0,1fr)' : t.cols.map(f => `minmax(0,${f}fr)`).join(' '); box.style.gridTemplateRows = one ? 'minmax(0,1fr)' : t.rows.map(f => `minmax(0,${f}fr)`).join(' ');
  charts.forEach((c, i) => { c.el.cell.hidden = !!one && one !== c; c.el.cell.style.gridArea = one ? '1/1/2/2' : L.cells[i]; c.el.cell.classList.toggle('active', c === active && charts.length > 1 && !one); c.el.big.textContent = one ? 'Show all' : 'Enlarge'; c.el.big.hidden = charts.length < 2; fitBar(c); c.s.dirty = true; });
  let room = innerWidth - 340 * (one ? 1 : L.cols) - ($('look').hidden ? 0 : 300); const at = t.row.indexOf('charts'); $('charts').style.order = at;
  for (const k of [...t.row].sort((a, b) => (b === asked) - (a === asked))) if (k !== 'charts') { const p = t.panels[k], e = $(k), i = t.row.indexOf(k), on = p.on && room >= p.w; if (on) room -= p.w; e.hidden = !on; e.style.order = i; e.style.width = p.w + 'px'; e.classList.toggle('leftSide', i < at); $(k + 'Button').setAttribute('aria-pressed', on); }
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
    const p = tab().panels[k]; p.on = e.hidden; if (p.on) asked = k; arrange();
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

/* ---- heatmap style and bubbles ---- */
function setLook(k) { O.look = k; Object.assign(O, LOOKS[k].set); persist(); syncBar(active); const {look, more} = active.el, from = look.classList.contains('off') ? more : look; closePop(); openPop(from, lookMenu(), 'sheet half'); $('pop').querySelector('[aria-pressed=true]')?.focus(); }
const slider = (label, key, min, max, step, after) => { const b = make('input', {type:'range', min, max, step, value:O[key], oninput() { O[key] = +b.value; after?.(); persist(); S.dirty = true; }}); return make('label', {className:'row field'}, label, b); };
const box = (t, ...rows) => make('fieldset', {}, make('legend', {textContent:t}), ...rows);
const flowBoxes = () => [
  box('Limit orders', slider('Brightness', 'gain', -1.5, 1.5, .1), slider('Auto hides', 'cut', 0, .98, .02, () => setLeast('orders', 0)), check('thick', 'Widen thin bands', 'Large orders stay visible when many prices are on screen'), choice('Best bid and ask', 'best', [['filled', 'Filled'], ['steps', 'Steps'], ['smooth', 'Smooth line'], ['none', 'Hidden']]), check('extend', 'Carry orders past the last trade', 'Shows the orders waiting now up to the right edge'), check('waiting', 'Orders waiting now, by price'), check('traded', 'Traded on screen, by price'), check('flowGrid', 'Grid lines'),
    choice('Volume', 'pane', [['solid', 'Stronger side'], ['net', 'Shaded by side'], ['stack', 'Both sides'], ['split', 'Bought up, sold down'], ['none', 'Off']]), check('paneIn', 'Volume inside the chart')),
  box('Bubbles (trades)', choice('Show', 'show', [['all', 'All trades'], ['large', 'Large only'], ['none', 'Off']]), choice('Look', 'dots', [['solid', 'One color'], ['blend', 'Blended color'], ['split', 'Split in two'], ['pie', 'Pie'], ['glossy', 'Glossy']]), choice('Group trades', 'join', [['smart', 'If they overlap'], ['price', 'At the same price'], ['time', 'By time'], ['volume', 'By volume']], () => { O.joinSize = 0; }),
    number('Group size (0 = auto)', () => O.joinSize, v => O.joinSize = v, 0, 1), slider('Size', 'dotScale', .4, 3, .1), check('dotText', 'Show sizes on large bubbles'))];
const HELP = {cvd:'Everything bought minus everything sold. Green above zero, red below. If price makes a new high and CVD does not, buyers are getting weaker.',
  marks:'What happened to the largest waiting orders, on the Heatmap view. × pulled: gone without trading. ✓ filled: used up by trades. Tent shape: possible iceberg, the number is what traded there while the size kept coming back. The feed shows the total size per price and not who placed it, so these are estimates.',
  absorb:'The number is how many contracts traded into one price that did not give way. Buyers absorbed the selling when it sits below the price, sellers absorbed the buying when it sits above. A mark never changes once it is shown.'};
/* The two built-in indicators. They work on the Chart and Heatmap views. */
const BUILT = {
  cvd:['CVD (cumulative delta)', () => box('CVD', check('cvd', 'Show below the chart'), choice('Start from zero at', 'cvdFrom', [['full', 'Session, 18:00 NY'], ['day', 'Day open'], ['screen', 'Left edge']]), choice('Look', 'cvdLook', [['line', 'Line'], ['area', 'Filled']]), number('Smallest trade counted', () => O.cvdMin, v => O.cvdMin = Math.round(v), 0), check('cvdSplit', 'Mark where price and CVD disagree', 'Price makes a higher high but CVD a lower one, or the reverse at lows'), number('Minutes each side of a swing', () => O.splitMin, v => O.splitMin = v, 1, 1, 60))],
  absorb:['Absorption', () => box('Absorption', check('absorb', 'Show on the chart'), number(`Contracts (0 = auto, now ${habit().size})`, () => O.absSize, v => O.absSize = Math.round(v), 0), number('Within seconds', () => O.absTime, v => O.absTime = v, 1, 1, 600), number('Ticks it may go past', () => O.absPast, v => O.absPast = Math.round(v), 0, 1, 100), check('absHold', 'Only after the price held', 'Off: shows at once, also when the price then goes through'))],
  marks:['Large order events', () => box('Large order events', check('marks', 'Show on the Heatmap view'), check('markIce', 'Possible icebergs'), check('markFill', 'Filled'), check('markPull', 'Pulled'), check('markAdd', 'Placed'), number('At least (contracts, 0 = auto)', () => O.markSize, v => O.markSize = Math.round(v), 0), number('Pulled within (ticks, 0 = any)', () => O.markNear, v => O.markNear = Math.round(v), 0))]
};
const levelBox = key => box('Key levels', check(key, 'Show'), check('lvPrior', 'Prior day high, low and close'), check('lvValue', 'Prior day value area and POC', 'From the TPO profile of the day session: where 70% of the time was spent'), check('lvNight', 'Overnight high and low', 'From 18:00 New York time until the day session opens'), check('lvOpen', 'Open and first hour'), ...(key === 'flowLevels' ? [check('lvVwap', 'VWAP', 'Average price paid since 18:00 New York time')] : []), check('lvNext', 'Name the next one off screen'));
function lookMenu() {
  const everywhere = {bookmap:'Bookmap colors', atas:'ATAS colors', deep:'DeepCharts colors'}[O.look];
  return [make('div', {className:'looks'}, ...Object.entries(LOOKS).map(([k, l]) => { const bar = make('span', {className:'strip'}, ...(l.pre ? l.heat ? l.heat.map((_, i) => C[`${l.pre}_heat${i}`]) : [...l.bids.map((_, i) => C[`${l.pre}_bid${3 - i}`]), ...l.asks.map((_, i) => C[`${l.pre}_ask${i}`])] : [C.heat0, C.heat1, C.heat2, C.heat3]).map(c => { const i = make('i'); i.style.background = c; return i; })); const b = button('', () => setLook(k), {ariaPressed:O.look === k}); b.append(bar, l.name); return b; })), ...flowBoxes(),
    make('div', {className:'looks'}, button('Change these colors…', () => { const name = LOOKS[O.look].pre ? 'Heatmap, ' + LOOKS[O.look].name : 'Heatmap, my theme colors'; closePop(); openLook(); renderLook([name]); document.querySelector('#lookBody details[open]')?.scrollIntoView({block:'start'}); }), ...(everywhere ? [button('Use these colors in the whole app', () => { closePop(); setTheme(everywhere); })] : []))];
}

/* ---- settings of one chart ---- */
const check = (key, label, hint, redo) => { const b = make('input', {type:'checkbox', checked:O[key], onchange() { O[key] = b.checked; persist(); redo ? rebuild() : S.dirty = true; if (key === 'tpoSplit') resetView(); }}); return make('label', {className:'row', title:hint || ''}, b, label); };
const number = (label, get, set, min, step = 1, max = 1e6) => { const b = make('input', {type:'number', min, max, step, value:get(), onchange() { const v = +b.value; if (b.value !== '' && Number.isFinite(v) && v >= min && v <= max) { set(v); persist(); rebuild(); } b.value = get(); }}); return make('label', {className:'row field'}, label, b); };
const pick = (label, get, set, opts) => { const b = make('select', {onchange() { set(b.value); persist(); redraw(); }}); for (const [v, t] of opts) b.append(make('option', {value:v, textContent:t})); b.value = get(); return make('label', {className:'row field'}, label, b); };
const bare = row => { const b = row.lastElementChild; b.ariaLabel = b.title = row.firstChild.textContent; return b; };            // the control without its label in front
const choice = (label, key, opts, after) => pick(label, () => O[key], v => { O[key] = v; after?.(); }, opts);
function settings() {
  if (O.view === 'flow') return [...flowBoxes(), levelBox('flowLevels'), BUILT.marks[1](), BUILT.cvd[1](), BUILT.absorb[1](), box('Order-flow events', number(`Big trade size (0 = auto, now ${bigSize()})`, () => G.bigBy[D.root] || 0, v => { G.bigBy[D.root] = Math.round(v); each(rebuild); }, 0), check('news', 'News events'), button('Change colors…', () => { closePop(); openLook(); }))];
  const gain = make('input', {type:'range', min:-1.5, max:1.5, step:.1, value:O.gain, oninput() { O.gain = +gain.value; persist(); S.dirty = true; }});
  return [box('Bars', choice('Style', 'style', [['candles', 'Candles'], ['hollow', 'Hollow candles'], ['bars', 'OHLC bars'], ['line', 'Line']]), choice('Color by', 'colorBy', [['direction', 'Up or down'], ['delta', 'Delta']]), check('countdown', 'Time left in the bar'), check('grid', 'Grid lines'), button('Change colors…', () => { closePop(); openLook(); })),
    box('Footprint', check('footprint', 'Show when zoomed in'), choice('Numbers', 'footStyle', [['split', 'Sold × bought'], ['delta', 'Delta'], ['total', 'Total volume']]), choice('Shading', 'footColor', [['bars', 'Size bars'], ['volume', 'By volume'], ['delta', 'By delta'], ['none', 'Numbers only']]), number('Number size', () => O.footSize, v => O.footSize = v, 9, 1, 20), number('Ticks per row (0 = auto)', () => O.rows, v => O.rows = Math.round(v), 0)),
    box('On the chart', check('heat', 'Heatmap behind bars'), make('label', {className:'row field'}, 'Heat brightness', gain), number('Limit orders from (0 = auto)', () => leastOf('orders'), v => setLeast('orders', v), 0), check('profile', 'Volume profile'), check('vwap', 'Session VWAP'), check('bands', 'VWAP bands'), check('singles', 'Open single prints'), check('news', 'News events')), levelBox('levels'),
    box('Order-flow events', check('big', 'Big trades'), number(`Big trade size (0 = auto, now ${bigSize()})`, () => G.bigBy[D.root] || 0, v => { G.bigBy[D.root] = Math.round(v); each(rebuild); }, 0), check('combine', 'Join fills of one order', 'Same side within 50 ms', true), check('imbalance', 'Imbalances'), number('Imbalance ratio', () => O.ratio, v => O.ratio = v, 1, .5), number('Minimum contracts', () => O.minLots, v => O.minLots = Math.round(v), 1),
      check('stacked', 'Stacked imbalance zones'), number('Rows in a stack', () => O.stack, v => O.stack = Math.round(v), 2), check('unfinished', 'Unfinished auctions')),
    box('Below the chart', check('volume', 'Volume'), check('delta', 'Delta'), check('stats', 'Bar statistics (zoom in)')), BUILT.cvd[1](), BUILT.absorb[1](),
    box('TPO', choice('Session', 'tpoDay', [['rth', 'Day session'], ['full', 'Full 23 hours']], resetView), number('Ticks per row (0 = auto)', () => O.tpoRow, v => { O.tpoRow = Math.round(v); resetView(); }, 0), check('tpoSplit', 'Spread letters by time'), check('tpoExtend', 'Extend single prints until traded'))];
}

/* ---- appearance ---- */
/* A new theme keeps the changes made to the heatmap styles, which have colors of their own. */
function setTheme(n) {
  const t = G.theme, kept = Object.fromEntries(Object.entries(t.own).filter(([k]) => /^(bk|at|dc)_/.test(k)));
  G.theme = G.themes[n] ? cleanTheme(G.themes[n]) : cleanTheme({name:n, main:THEMES[n], own:kept, scale:t.scale}); applyTheme(); persist(); if (!$('look').hidden) renderLook();
}
$('startButton').hidden = !DESK; $('startButton').onclick = () => { flush(); askDesk('start').then(a => { location.href = a.url; }, e => toast(false, 'That did not work', e.message)); };
function openLook() { $('look').hidden = false; $('lookButton').setAttribute('aria-pressed', true); arrange(); renderLook(); }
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
    make('div', {className:'group'}, button('Undo all changes', () => { G.theme = mine ? cleanTheme(G.themes[t.name]) : cleanTheme({name:t.name, main:THEMES[t.name]}); applyTheme(); persist(); renderLook(); }), mine ? button('Delete theme', () => { delete G.themes[t.name]; G.theme = cleanTheme({name:'Tidemark'}); applyTheme(); persist(); renderLook(); }) : ''));
}

/* ---- indicators window (works on the active chart) ---- */
let chosen = null, built = 'cvd';
for (const name of Object.keys(PRESETS)) $('preset').append(make('option', {textContent:name}));
function openIndicators() { if (!S.inds.includes(chosen)) chosen = null; built = chosen ? null : built || 'cvd'; renderInds(); renderEditor(); $('indicators').showModal(); }
$('preset').onchange = e => { if (!e.target.value) return; built = null; chosen = addIndicator(e.target.value, PRESETS[e.target.value]); e.target.value = ''; renderInds(); renderEditor(); };
$('blank').onclick = () => { built = null; chosen = addIndicator('My indicator', BLANK); renderInds(); renderEditor(); $('indName').select(); };
function renderInds() {
  const none = O.view === 'tpo';
  $('builtList').replaceChildren(...Object.entries(BUILT).map(([k, [name]]) => make('li', {}, make('input', {type:'checkbox', checked:O[k], disabled:none, ariaLabel:`Show ${name}`, onchange(e) { O[k] = e.target.checked; persist(); S.dirty = true; renderEditor(); }}), button(name, () => { built = k; chosen = null; renderInds(); renderEditor(); }, {className:'pick', ariaPressed:built === k}))));
  $('indList').replaceChildren(...S.inds.map(x => make('li', {}, make('input', {type:'checkbox', checked:x.on, ariaLabel:`Show ${x.name}`, onchange(e) { x.on = e.target.checked; persist(); if (x.on) runIndicator(x); S.dirty = true; }}),
    button(x.name, () => { chosen = x; built = null; renderInds(); renderEditor(); }, {className:'pick' + (x.error ? ' bad' : ''), ariaPressed:x === chosen}), button('Remove', () => { S.inds = S.inds.filter(q => q !== x); if (chosen === x) chosen = S.inds[0] || null; persist(); renderInds(); renderEditor(); S.dirty = true; }))));
  $('indEmpty').hidden = !!S.inds.length;
}
function renderInputs() {
  const x = chosen, inputs = (x?.out?.inputs || []).map(i => { const b = make('input', {type:'number', step:'any', value:i.value, onchange() { const v = parseFloat(b.value); if (Number.isFinite(v)) { x.values[i.name] = v; persist(); runIndicator(x); } }}); return make('label', {}, i.name + ' ', b); });
  const colors = (x?.out?.series || []).map(s => { const own = x.colors[s.name] || s.color || s.up || C.accent, b = make('input', {type:'color', value:COLOUR.test(own) ? own : '#8fb4e0', oninput() { x.colors[s.name] = b.value; persist(); S.dirty = true; }}); return make('label', {className:'swatch'}, b, s.name + ' color'); });
  $('indInputs').replaceChildren(...inputs, ...colors);
}
function renderEditor() {
  $('builtBox').hidden = !built; if (built) { const f = BUILT[built][1](); f.addEventListener('change', () => { renderInds(); }); $('builtBox').replaceChildren(f, make('p', {textContent:O.view === 'tpo' ? 'Switch this chart to Chart or Heatmap to see it.' : HELP[built]})); }
  $('editor').hidden = !chosen; if (!chosen) return; $('indName').value = chosen.name; $('code').value = chosen.code; $('indError').textContent = chosen.error; renderInputs(); }
$('editor').onsubmit = e => { e.preventDefault(); chosen.name = $('indName').value.trim() || 'My indicator'; chosen.code = $('code').value; chosen.on = true; chosen.error = ''; $('indError').textContent = 'Running…'; persist(); renderInds(); runIndicator(chosen); };
onIndicator = x => { if (!$('indicators').open || x !== chosen) return; if ($('indError').textContent !== x.error) { $('indError').textContent = x.error; renderInds(); } if (!$('indInputs').contains(document.activeElement)) renderInputs(); };

/* ---- news ---- */
let calendar = [], mine = store.get('events', []), newsSeen = false;
const mergeNews = () => { D.news = [...calendar, ...mine.map(e => ({...e, country:'Mine', impact:'High', mine:true}))].sort((a, b) => a.t - b.t); redraw(); renderNews(); };
function countdown(ms) { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${two(Math.floor(s / 60) % 60)}m` : `${Math.floor(s / 60)}m ${two(s % 60)}s`; }
function renderNews() {
  const list = $('newsList'), now = Date.now(), shown = newsShown(), upcoming = shown.find(e => e.t > now), out = []; let day = '';
  for (const e of shown) {
    const d = new Date(e.t).toLocaleDateString([], {weekday:'long', day:'numeric', month:'short'}); if (d !== day) out.push(make('li', {className:'day', textContent:day = d}));
    const facts = [e.actual && 'Actual ' + e.actual, e.forecast && 'forecast ' + e.forecast, e.previous && 'previous ' + e.previous].filter(Boolean).join(', ');
    const li = make('li', {className:`${e.t < now ? 'past ' : ''}${e.impact === 'High' ? 'high' : ''}`}, make('time', {textContent:clock(e.t)}), make('div', {}, make('b', {textContent:e.title}), facts ? make('small', {textContent:facts}) : ''));
    if (e.mine) li.append(button('Remove', () => { mine = mine.filter(m => m.t !== e.t || m.title !== e.title); store.set('events', mine); mergeNews(); })); if (e === upcoming) li.classList.add('next'); out.push(li);
  }
  if (!out.length) out.push(make('li', {className:'day', textContent:'Nothing to show. Try a lower importance, or add your own event.'}));
  const y = list.scrollTop; list.replaceChildren(...out); list.scrollTop = y; $('newsNote').textContent = D.newsNote; tickNews();
  if (!newsSeen && list.clientHeight && shown.length) { newsSeen = true; list.scrollTop = upcoming ? Math.max(0, list.querySelector('.next').offsetTop - list.offsetTop - 60) : list.scrollHeight; }
}
function tickNews() { const e = newsShown().find(x => x.t > Date.now()), soon = e && e.t - Date.now() < 36e5; $('next').textContent = e ? `${e.title} in ${countdown(e.t - Date.now())}` : ''; $('next').hidden = !e || !soon && !tab().panels.news.on; }
$('newsForm').onsubmit = e => { e.preventDefault(); const t = new Date($('newsWhen').value).getTime(), name = $('newsTitle').value.trim(); if (!t || !name) return; mine = [...mine, {t, title:name}]; store.set('events', mine); e.target.reset(); mergeNews(); };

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
    if (!same) { domMid = null; picked = null; clearMeasure(); showMini(); heard.clear(); } each(() => { rebuild(); if (!same || S.follow) resetView(); });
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
function frame() {
  requestAnimationFrame(frame);                            // first, so one failed drawing cannot freeze the app
  each(c => {
    const live = S.follow && S.end === null && !S.right && !S.tx; if (c.el.latest.hidden !== live) { c.el.latest.hidden = live; fitBar(c); }
    // a picture that is slow to draw (many hours on screen) is drawn less often, but quickly while you move it
    const t0 = performance.now(), busy = t0 - (S.moved || 0) < 600; if (!S.dirty || c.el.cell.hidden || S.cost > 12 && t0 - S.drawn < S.cost * (busy ? .5 : 6)) return;
    S.dirty = false; if (S.tpo && S.cv.clientWidth > 160 && S.cv.clientHeight > 90) DRAW[O.view](); S.drawn = performance.now(); S.cost = S.drawn - t0;
  });
  if (D.dirty) { D.dirty = false; drawLadder(); drawTape(); tickJournal(); if (eventsDue && performance.now() - eventsAt > 400) { eventsAt = performance.now(); renderEvents(); } if (S.last) $('last').textContent = fmt(S.last[1]); }
}

/* ---- mouse and keyboard on a chart ---- */
function pointers(c, cv) {
  let drag = null; const s = c.s, inside = e => { activate(c); return [e.offsetX, e.offsetY]; };
  cv.onpointerdown = e => { if (e.button) return; const [x, y] = inside(e), had = measured; clearMeasure(); cv.setPointerCapture(e.pointerId); if (had && !tool) return; if (drawingDown(c, x, y)) return; drag = {x:e.clientX, y:e.clientY, r:S.right, m:S.mid, tx:S.tx, end:S.end ?? nowMs()}; };
  cv.onpointerup = cv.onpointercancel = () => { drag = null; if (draft && !measured || moving) drawingUp(); };
  cv.onpointermove = e => {
    s.mouse = {x:e.offsetX, y:e.offsetY}; s.dirty = true; s.moved = performance.now(); const v = s.geo;
    if (v && G.sync && charts.length > 1) { use(c); hover = e.offsetX < v.pw && e.offsetY < v.ph ? {s, p:Math.round(v.P(e.offsetY)), t:v.T ? v.T(e.offsetX) : null} : null; use(active); for (const q of charts) q.s.dirty = true; }
    if ((draft && !measured || moving) && active === c) return void drawingMove(e.offsetX, e.offsetY);
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 3) return;
    const dx = e.clientX - drag.x, z = S.z[O.view]; S.follow = false; S.mid = drag.m + (e.clientY - drag.y) / z.h;
    if (O.view === 'flow') { const e = drag.end - dx / z.w * 1000; S.end = e >= nowMs() ? null : e; } else if (O.view === 'tpo') S.tx = Math.max(0, drag.tx + dx); else S.right = clamp(drag.r + dx / z.w, 0, S.bars.length - 1);
  };
  cv.onpointerleave = () => { s.mouse = null; hover = null; redraw(); };
  cv.ondblclick = () => { if (!picked) resetView(); };
  cv.oncontextmenu = e => { e.preventDefault(); const [x, y] = inside(e); openPop({x:e.clientX, y:e.clientY}, chartMenu(c, {x, y})); };
  cv.onkeydown = e => { if ((e.key === 'Delete' || e.key === 'Backspace') && picked) { e.preventDefault(); removeDrawing(picked); } };
  /* Zoom keeps the latest price in place while following, otherwise whatever is under the pointer. */
  cv.addEventListener('wheel', e => {
    e.preventDefault(); activate(c); if (S.mid === null) return; S.moved = performance.now(); const v = O.view, z = S.z[v], f = Math.exp(-(e.deltaY || e.deltaX) * .0015), axis = e.offsetX > (S.geo?.ax ?? cv.clientWidth - AXIS), h0 = z.h, w0 = z.w;
    if (axis || !e.shiftKey) {
      z.h = clamp(z.h * f, .002, 40);
      // zooming into bars: stop at readable footprint rows, so whole bars stay in view
      if (!axis && v === 'bars' && f > 1) z.h = Math.min(z.h, Math.max(h0, (O.footSize + 5) / S.group));
      if (S.follow && v !== 'tpo') S.mid = S.last[1] - (S.last[1] - S.mid) * h0 / z.h; else { const y = S.plotMid - e.offsetY; S.mid += y / h0 - y / z.h; }
    }
    if (!axis) {
      z.w = clamp(z.w * f, v === 'flow' ? .06 : v === 'tpo' ? 1 : 1.5, v === 'flow' ? 60 : v === 'tpo' ? 24 : 240);
      if (v === 'tpo') S.tx *= z.w / w0; else if (!S.follow && v === 'bars') { const d = cv.clientWidth - AXIS - 90 - e.offsetX; S.right = clamp(S.right + d / w0 - d / z.w, 0, S.bars.length - 1); }
    }
    S.dirty = true;
  }, {passive:false});
}
addEventListener('keydown', e => { if (e.key !== 'Escape') return; closePop(true); if (tool) setTool(null); clearMeasure(); if (picked) { picked = null; showMini(); redraw(); } });

loadState(); applyTheme(); openTab(G.tab); Promise.all([400, 500, 600].map(w => document.fonts.load(`${w} 12px "Plex Condensed"`))).then(redraw, () => {});
$('eventsFilter').append(bare(pick('Show', () => G.events.kind, v => { G.events.kind = v; renderEvents(); }, [['main', 'Most important'], ['all', 'All events'], ...Object.entries(KINDS)])), number('from', () => G.events.least, v => { G.events.least = Math.round(v); renderEvents(); }, 0));
$('dom').querySelector('.head span').after($('depth')); $('depth').append(...[10, 20, 40, 60].map(n => make('option', {value:n, textContent:n + ' prices'}))); $('depth').value = G.depth; $('depth').onchange = e => { G.depth = +e.target.value; persist(); redraw(); };
$('journalKind').onchange = e => { G.book.kind = e.target.value; bookPick = null; persist(); renderJournal(); }; $('journalShow').checked = G.book.show; $('journalShow').onchange = e => { G.book.show = e.target.checked; persist(); redraw(); }; $('journalSave').onclick = journalFile; addEventListener('focus', () => bookSend());
$('newsFilter').append(bare(pick('Importance', () => G.impact, v => { G.impact = v; renderNews(); }, [['High', 'High only'], ['Medium', 'Medium and up'], ['Low', 'All']])), bare(pick('Currency', () => G.country, v => { G.country = v; renderNews(); }, ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'All'].map(c => [c, c]))));
setInterval(tickNews, 1000); setInterval(renderNews, 60000); new ResizeObserver(() => { if (!newsSeen) renderNews(); }).observe($('newsList'));
mergeNews(); bookSend(); connect(); frame();
