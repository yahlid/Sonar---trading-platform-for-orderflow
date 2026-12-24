'use strict';
/* State, bar building, sessions, TPO and order-flow events. No drawing here. */
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('tidemark.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tidemark.' + k, JSON.stringify(v)); } catch { /* storage off: settings last until reload */ } }
};
const DAY = 864e5;
/* Settings that belong to one chart. */
const DEFAULTS = {
  view:'bars', frame:'1m', style:'candles', colorBy:'direction', grid:true, countdown:true,
  footprint:true, footStyle:'split', footColor:'bars', footSize:12, heat:false, profile:true, profLook:'both', profFrom:'screen', profPlace:'left', profWidth:22, profRow:0, profLine:true, profPoc:true, profSide:'left', profDelta:40, profVa:70, profMin:0, profAlpha:1, profPocW:2, profDash:1, profBox:false, profNodes:false, profNums:false, profTag:false, profSum:false,
  profBy:'auto', profCount:100, profEvery:30, profDays:5, profVah:true, profVal:true, profVahW:1, profVahD:1, profValW:1, profValD:1, profCarry:'all', profAxis:false, profDevPoc:false, profDevVa:false, profSoft:0, profNumOf:'contracts', profGap:false, profMax:0, hours:'eth', vwap:true, bands:false, levels:false, singles:false, news:true,
  big:true, bigSide:'both', bigLook:'solid', bigScale:1, bigText:true, combine:true, sideColor:false, imbalance:true, stacked:true, unfinished:false,
  absorb:true, absSize:0, absTime:10, absPast:1, absHold:true,
  volume:true, delta:true, cvd:true, cvdFrom:'full', cvdLook:'line', cvdMin:0, cvdSplit:true, splitMin:3, stats:false,
  footAlpha:1, footOpen:58, footBox:true, footZero:true, footSum:'none', footValue:false, imbWay:'diagonal', imbZero:true, imbLook:'fill', stackSide:'both', stackEnd:'through', stackOld:true, stackAlpha:.17,
  bigShape:'circle', bigMost:0, bigNum:11, bigAll:false, bigLine:0, joinMs:50, absSide:'both', absNum:13, absLine:false,
  vwapFrom:'full', vwapWidth:1.7, vwapDash:0, vwapTag:false, bandN:2, bandDev:1, bandFill:false, lvWidth:1, lvDash:1, lvNames:true, lvPrice:false, singAlpha:.16, singOld:true, heatAlpha:.7,
  barWide:66, volBy:'direction', volAvg:0, volNums:false, volSize:1, deltaLook:'bars', deltaOf:'contracts', deltaNums:true, deltaSize:1, cvdWidth:1.8, cvdPrice:true, cvdWords:true, cvdSize:1,
  stVol:true, stDelta:true, stPct:true, stMax:true, stMin:true, stBuy:false, stSell:false, stTrades:false, stCvd:false, stColor:true, statSize:1, statNum:11,
  tpoVa:70, tpoBox:true, tpoHour:true, tpoEnds:true, tpoLook:'auto', tpoLine:false, dotSide:'both', dotAlpha:1, dotNum:11, markNum:11, newsText:false,
  marks:true, markIce:true, markFill:true, markPull:true, markAdd:false, markSize:0, markNear:20,
  ratio:3, minLots:10, stack:3, rows:0, gain:0,
  tpoDay:'rth', tpoRow:0, tpoSplit:false, tpoExtend:true,
  look:'bookmap', dots:'solid', join:'smart', joinSize:0, show:'all', dotMin:0, dotScale:2, dotText:false, best:'filled', waiting:true, traded:true, pane:'solid', paneIn:true, extend:true, cut:.86, thick:true, heatMin:0, flowGrid:true, flowLevels:true, lvPrior:true, lvValue:true, lvNight:true, lvOpen:true, lvVwap:true, lvNext:true, least:{},
  byPrev:false, bodyOn:true, edgeOn:true, wickOn:true, digits:'auto', slTitle:true, slName:'contract', slOhlc:true, slChange:true, slVol:true, slDelta:true, slInds:true, slInputs:true, slValues:true, slBack:true, slBackA:.82,
  autoBtn:'moved', lockRatio:false, ratioN:1, side:'right', noOverlap:true, plus:true, nameTag:true, lastTag:true, lastLine:true, lastLineF:false, lastW:1, lastD:2, lastShow:'value', prevTag:false, prevLine:false, prevW:1, prevD:1, indTag:'none', hlTag:false, hlLine:false, hlW:1, hlD:2, baTag:false, baLine:false, baW:1, baD:2, keepEdge:false,
  backFill:'solid', gridW:1, gridD:0, gridV:false, gridVW:1, gridVD:0, breaks:false, breaksW:1, breaksD:1, crossW:1, crossD:1, water:false, axisNum:11, navBtn:'hover', paneBtn:'hover', paneOrder:'volume,delta,cvd,stats', padTop:8, padBottom:8, padRight:8,
  exMarks:true, exLabels:true, alertLines:true, openPl:'ticks', donePl:'ticks', exWide:false, exSide:'right'
};
const ALLOWED = {view:['bars', 'flow', 'tpo'], style:['candles', 'hollow', 'bars', 'line'], colorBy:['direction', 'delta'], footStyle:['split', 'delta', 'total'], footColor:['bars', 'volume', 'delta', 'none'], tpoDay:['rth', 'full'], profLook:['both', 'volume', 'delta', 'side', 'split'], profFrom:['screen', 'day', 'prior', 'last', 'days', 'weeks', 'bars'], profBy:['auto', 'rows', 'ticks'], profCarry:['own', 'all', 'touch'], profNumOf:['contracts', 'share'],
  digits:['auto', '0', '1', '2', '3', '4'], slName:['contract', 'root', 'name', 'both'], autoBtn:['moved', 'hover', 'always', 'never'], side:['right', 'left'], lastShow:['value', 'both'], indTag:['none', 'value', 'both'], backFill:['solid', 'gradient'], navBtn:['hover', 'always', 'never'], paneBtn:['hover', 'always', 'never'], openPl:['none', 'ticks', 'points', 'money'], donePl:['none', 'ticks', 'points', 'money'], exSide:['right', 'left'], profPlace:['left', 'right', 'start'], profSide:['left', 'over'], footSum:['none', 'delta', 'volume', 'both'], imbWay:['diagonal', 'row'], imbLook:['fill', 'text'], stackSide:['both', 'buy', 'sell'], stackEnd:['through', 'touch'],
  bigShape:['circle', 'square', 'diamond'], absSide:['both', 'buy', 'sell'], vwapFrom:['full', 'day', 'week'], volBy:['direction', 'delta', 'split'], deltaLook:['bars', 'range'], deltaOf:['contracts', 'share'], tpoLook:['auto', 'letters', 'blocks'], dotSide:['both', 'buy', 'sell'], bigSide:['both', 'buy', 'sell'], bigLook:['solid', 'soft', 'ring'], hours:['eth', 'rth'],
  look:['bookmap', 'atas', 'deep', 'mine'], dots:['solid', 'blend', 'split', 'pie', 'glossy'], join:['smart', 'price', 'time', 'volume'], show:['all', 'large', 'none'], best:['filled', 'steps', 'smooth', 'none'], pane:['solid', 'stack', 'net', 'split', 'none'], cvdFrom:['full', 'day', 'screen'], cvdLook:['line', 'area']};
const LEAST = {bigScale:.4, profWidth:5, profRow:0, footSize:9, ratio:1, minLots:1, stack:2, rows:0, tpoRow:0, joinSize:0, dotMin:0, dotScale:.4, heatMin:0, cut:0, absSize:0, absTime:1, absPast:0, cvdMin:0, splitMin:1, markSize:0, markNear:0, profDelta:5, profVa:10, profMin:0, profAlpha:.1, profPocW:1, profDash:0, footAlpha:.1, footOpen:40, stackAlpha:.03, bigMost:0, bigNum:8, bigLine:0, joinMs:1, absNum:9, vwapWidth:1, vwapDash:0, bandN:1, bandDev:.1, lvWidth:1, lvDash:0, singAlpha:.03, heatAlpha:.1, barWide:10, volAvg:0, volSize:.4, deltaSize:.4, cvdWidth:1, cvdSize:.4, statSize:.4, statNum:8, tpoVa:10, dotAlpha:.1, dotNum:8, markNum:8,
  profCount:4, profEvery:2, profDays:1, profVahW:1, profVahD:0, profValW:1, profValD:0, profSoft:0, profMax:0, slBackA:0, ratioN:1e-6, lastW:1, lastD:0, prevW:1, prevD:0, hlW:1, hlD:0, baW:1, baD:0, gridW:1, gridD:0, gridVW:1, gridVD:0, breaksW:1, breaksD:0, crossW:1, crossD:0, axisNum:9, padTop:0, padBottom:0, padRight:0};
const MOST = {profWidth:90, profDelta:200, profVa:99, profAlpha:1, profPocW:8, profDash:2, footAlpha:2, footOpen:300, footSize:20, stackAlpha:.8, bigScale:4, bigNum:24, joinMs:5000, absNum:24, vwapWidth:6, vwapDash:2, bandN:3, bandDev:10, lvWidth:5, lvDash:2, singAlpha:.8, heatAlpha:1, barWide:100, volAvg:1000, volSize:4, deltaSize:4, cvdWidth:6, cvdSize:4, statSize:4, statNum:20, tpoVa:99, dotAlpha:1.3, dotNum:24, markNum:20,
  profCount:1000, profEvery:5000, profDays:60, profVahW:8, profVahD:2, profValW:8, profValD:2, profSoft:8, slBackA:1, lastW:4, lastD:2, prevW:4, prevD:2, hlW:4, hlD:2, baW:4, baD:2, gridW:4, gridD:2, gridVW:4, gridVD:2, breaksW:4, breaksD:2, crossW:4, crossD:2, axisNum:16, padTop:40, padBottom:40, padRight:200};
/* Charts saved before small orders were hidden: take the new look of each style, but keep what was changed by hand. */
const BEFORE = {bookmap:{dots:'blend', best:'steps', pane:'stack', dotScale:1}, atas:{pane:'cvd'}, deep:{}, mine:{}};
function upgrade(o) {
  if (!o?.look || 'cut' in o) return o; const l = LOOKS[o.look], was = BEFORE[o.look], out = {...o, cvd:true}; if (!l) return o;
  for (const k in l.set) if (!(k in o) || k in was && o[k] === was[k]) out[k] = l.set[k]; if (out.pane === 'cvd') out.pane = 'none'; return out;
}
/* The profile settings of version 1.3 and before, in the words of today. Also used for the profiles you draw. */
function newProfile(o) {
  if (!o || typeof o !== 'object') return o; o = {...o}; if ('profArea' in o && !('profVah' in o)) o.profVah = o.profVal = o.profArea; if (o.profRow > 0 && !('profBy' in o)) o.profBy = 'ticks';
  if ('profExtend' in o && !('profCarry' in o)) o.profCarry = o.profExtend ? 'all' : 'own'; if ('profDash' in o && !('profVahD' in o)) o.profVahD = o.profValD = o.profDash; return o;
}
const PANE_IDS = ['volume', 'delta', 'cvd', 'stats'], cleanOrder = s => { const l = String(s).split(',').filter((k, i, a) => PANE_IDS.includes(k) && a.indexOf(k) === i); return [...l, ...PANE_IDS.filter(k => !l.includes(k))].join(); };
/* The smallest sizes to show, chosen per market: 40 contracts is large in one market and nothing in another. */
function cleanLeast(all) {
  const out = {}; for (const [root, l] of Object.entries(all || {}).slice(0, 60)) if (/^[A-Z0-9]{1,12}$/i.test(root)) out[root] = Object.fromEntries(['orders', 'bubbles'].filter(k => Number.isFinite(l?.[k]) && l[k] >= 0).map(k => [k, Math.min(1e6, Math.round(l[k]))]));
  return out;
}
const leastOf = kind => O.least[D.root]?.[kind] ?? (kind === 'orders' ? O.heatMin : O.dotMin);    // 0 = automatic
function cleanOptions(o) {
  o = newProfile(upgrade(o)); if (o?.look === 'deep' && !('lastLineF' in o)) o.lastLineF = true; const out = {...DEFAULTS};
  for (const k in DEFAULTS) { const v = o?.[k]; if (typeof v === typeof DEFAULTS[k] && (typeof v !== 'number' || Number.isFinite(v) && v >= (LEAST[k] ?? -9) && v <= (MOST[k] ?? 1e9)) && (!ALLOWED[k] || ALLOWED[k].includes(v))) out[k] = v; }
  if (!parseFrame(out.frame)) out.frame = '1m'; out.least = cleanLeast(o?.least); out.paneOrder = cleanOrder(out.paneOrder);
  return out;
}
const cleanInds = list => (Array.isArray(list) ? list : []).slice(0, 30).filter(x => typeof x?.code === 'string').map(x => ({
  id:Math.random().toString(36).slice(2, 10), name:String(x.name || 'Indicator').slice(0, 40), code:x.code, on:x.on !== false,
  values:Object.fromEntries(Object.entries(x.values || {}).filter(([, v]) => Number.isFinite(v))), colors:Object.fromEntries(Object.entries(x.colors || {}).filter(([, v]) => COLOUR.test(v))), out:null, error:''}));
/* D is the market data every chart shares. S and O are the state and settings of whichever chart is being worked on. */
const D = {tick:.25, root:'', contract:'', day:[570, 960], trades:[], minutes:[], ms:0, bids:[], asks:[], news:[], newsNote:'', last:null};
let S = D, O = DEFAULTS, G = null, charts = [], active = null;
function newChart(o, list) {
  const s = Object.assign(Object.create(D), {bars:[], bigs:[], run:null, last:null, gen:0, group:1, zones:[], tpo:null, inds:cleanInds(list), indsDue:true, tags:[], panes:[],
    off:cleanOptions(o).padRight, end:null, ahead:0, tx:0, mid:null, auto:true, refit:true, mouse:null, dirty:true, geo:null, spots:[], z:{bars:{w:11, h:3}, flow:{w:5, h:15}, tpo:{w:11, h:3}}});
  const chart = {o:cleanOptions(o), s}; s.frame = parseFrame(chart.o.frame); return chart;
}
const use = c => { S = c.s; O = c.o; };
function each(f) { for (const c of charts) { use(c); f(c); } if (active) use(active); }
const redraw = () => { for (const c of charts) c.s.dirty = true; D.dirty = true; };
const bigSize = () => G.bigBy[D.root] || S.autoBig || D.bigDefault || 50;
/* Automatic size: large enough that about 20 trades an hour qualify in this market. */
const autoBig = () => bigOf(S.trades);
function bigOf(t) {
  if (t.length < 2000) return 0;
  const sizes = []; let end = -1, side = 0, sum = 0;
  for (const [ms, , n, s] of t) { if (O.combine && s && s === side && ms - end <= O.joinMs) sum += n; else { if (sum) sizes.push(sum); sum = n; side = s; } end = ms; }
  sizes.sort((a, b) => b - a);
  return Math.max(2, sizes[Math.min(sizes.length - 1, Math.round((t[t.length - 1][0] - t[0][0]) / 36e5 * 20))]);
}

/* ---- numbers ---- */
function nice(min) { for (let k = 1; ; k *= 10) for (const n of [1, 2, 4, 5]) if (n * k >= min) return n * k; }
const seek = (rows, ms, key = 0) => { let a = 0, b = rows.length; while (a < b) { const m = a + b >> 1; rows[m][key] < ms ? a = m + 1 : b = m; } return a; };
const median = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0;

/* ---- bar types: 1s, 5m, 2h, 500t (trades), 2000v (volume), 20r (range in ticks) ---- */
function parseFrame(text) {
  const m = /^(\d{1,6})(s|m|h|t|v|r)$/.exec(String(text).trim().toLowerCase());
  if (!m || !+m[1]) return null;
  const unit = {s:1e3, m:6e4, h:36e5}[m[2]];
  if (!unit) return {kind:m[2], n:+m[1], id:m[0]};
  return m[1] * unit <= DAY / 2 ? {kind:'time', n:m[1] * unit, id:m[0]} : null;
}

/* ---- New York clock (exchange sessions follow it, including daylight saving) ---- */
const nyFmt = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric'});
const nyCache = new Map();
function nyOffset(ms) {
  const h = Math.floor(ms / 36e5); let o = nyCache.get(h);
  if (o === undefined) {
    const p = {}; nyFmt.formatToParts(h * 36e5).forEach(x => p[x.type] = +x.value);
    nyCache.set(h, o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 36e5);
  }
  return o;
}
// The full futures day runs from 18:00 to 17:00 New York time.
const fullDay = ms => Math.floor((ms + nyOffset(ms) + 216e5) / DAY);
const fullStart = ms => fullDay(ms) * DAY - 216e5 - nyOffset(ms);
function startOf(ms) {
  const n = S.frame.n; if (n <= 18e5) return Math.floor(ms / n) * n;
  const s = fullStart(ms); return s + Math.floor((ms - s) / n) * n;
}

/* ---- bars ---- */
const newBar = (t, p, ms) => ({t, end:t, o:p, h:p, l:p, c:p, v:0, d:0, buy:0, sell:0, n:0, pv:0, pvv:0, dMax:0, dMin:0, day:fullDay(ms), cells:new Map(), mins:null, known:true, flow:null});
/* off: empty bars right of the last one. Below zero the last bar is out of view, and then new bars do not move the picture. */
function pushBar(b) { S.bars.push(b); if (!S.loading && S.off < 0) S.off--; return b; }
/* The day, day session or week a moment belongs to. VWAP starts again with every new one. */
const vwapDay = ms => O.vwapFrom === 'week' ? Math.floor((fullDay(ms) + 3) / 7) : O.vwapFrom === 'day' ? Math.floor((ms + nyOffset(ms) - S.day[0] * 6e4) / DAY) : fullDay(ms);
function addMinute(r) {
  const [ms, o, h, l, c, v, buy, sell] = r, t = startOf(ms); let b = S.bars[S.bars.length - 1];
  if (!b || t > b.t) b = pushBar(newBar(t, o, ms));
  b.h = Math.max(b.h, h); b.l = Math.min(b.l, l); b.c = c; b.v += v; b.end = ms + 59999;
  const typical = (h + l + c) / 3; b.pv += typical * v; b.pvv += typical * typical * v;
  if (v && !(buy + sell)) b.known = false;
  b.buy += buy; b.sell += sell; b.d += buy - sell; b.dMax = Math.max(b.dMax, b.d); b.dMin = Math.min(b.dMin, b.d);
  (b.mins ||= []).push(r);
}
function addBarTrade(ms, p, size, side) {
  const f = S.frame; let b = S.bars[S.bars.length - 1];
  const fresh = !b || (f.kind === 'time' ? startOf(ms) > b.t : f.kind === 't' ? b.n >= f.n : f.kind === 'v' ? b.v >= f.n : Math.max(b.h, p) - Math.min(b.l, p) > f.n);
  if (fresh) b = pushBar(newBar(f.kind === 'time' ? startOf(ms) : ms, p, ms));
  b.h = Math.max(b.h, p); b.l = Math.min(b.l, p); b.c = p; b.end = ms; b.n++;
  b.v += size; b.d += side * size; if (side > 0) b.buy += size; else if (side < 0) b.sell += size;
  b.pv += p * size; b.pvv += p * p * size; b.dMax = Math.max(b.dMax, b.d); b.dMin = Math.min(b.dMin, b.d);
  let c = b.cells.get(p); if (!c) b.cells.set(p, c = [0, 0, 0]);   // sold, bought, side unknown
  c[side < 0 ? 0 : side > 0 ? 1 : 2] += size;
}
/* One large order usually arrives as many small fills. Fills on the same side right after each other count as one trade. */
function addBig(ms, p, size, side) {
  const r = S.run;
  if (O.combine && side && r && r.side === side && ms - r.end <= O.joinMs) { r.size += size; r.pv += p * size; r.end = ms; r.p = Math.round(r.pv / r.size); }
  else S.run = {t:ms, end:ms, p, size, side, pv:p * size, listed:false};
  if (!S.run.listed && S.run.size >= bigSize()) { S.run.listed = true; S.bigs.push(S.run); }
}
/* Is this moment inside the day session? With RTH the bars show only that. */
const inDay = ms => { const m = Math.floor((ms + nyOffset(ms)) % DAY / 6e4); return m >= S.day[0] && m < S.day[1]; }, shown = ms => O.hours === 'eth' || inDay(ms);
function add(t) {
  const [ms, p, size, side] = t; S.last = t;
  addBig(ms, p, size, side);
  if (ms >= S.barFrom && shown(ms)) addBarTrade(ms, p, size, side);
  if (ms >= S.tickFrom) tpoAdd(ms, p, p, p, size);
}
function rebuild() {
  S.loading = true; S.gen++;
  Object.assign(S, {bars:[], bigs:[], run:null, last:null, zones:[], settled:0, supports:[], resists:[], tpo:{rth:[], full:[]}, seed:new Map()});
  // Minute bars cover the days before the individual trades start; never count a minute twice.
  S.tickFrom = S.minutes.length ? (S.trades.length ? Math.ceil(S.trades[0][0] / 6e4) * 6e4 : S.minutes[S.minutes.length - 1][0] + 6e4) : 0;
  const useMin = S.frame.kind === 'time' && S.frame.n % 6e4 === 0;
  S.barFrom = useMin ? S.tickFrom : 0;
  for (const r of S.minutes) {
    if (r[0] >= S.tickFrom) break;
    tpoAdd(r[0], r[3], r[2], r[4], r[5], r[1]);
    if (useMin) { if (shown(r[0])) addMinute(r); }
    else if (!S.trades.length || r[0] + 6e4 <= S.trades[0][0]) {  // lets VWAP start at the session open on fast charts
      const k = vwapDay(r[0]), s = S.seed.get(k) || [0, 0, 0], y = (r[2] + r[3] + r[4]) / 3; s[0] += y * r[5]; s[1] += r[5]; s[2] += y * y * r[5]; S.seed.set(k, s);
    }
  }
  S.autoBig = autoBig();
  S.trades.forEach(add);
  S.pace = S.trades.length > 1 ? S.trades.reduce((a, t) => a + t[2], 0) / Math.max(1, S.trades[S.trades.length - 1][0] - S.trades[0][0]) : 0;   // contracts per millisecond
  if (!S.last && S.minutes.length) { const r = S.minutes[S.minutes.length - 1]; S.last = [r[0], r[4], 0, 0]; }
  S.group = O.rows || nice(median(S.bars.slice(-400).map(b => b.h - b.l + 1)) / 12);
  S.loading = false; S.dirty = true; S.inds.forEach(x => x.out = null); S.indsDue = true;
}

/* ---- grouped footprint rows and events for one bar ---- */
function rowsOf(b, g) {
  const rows = new Map();
  for (const [p, c] of b.cells) { const q = Math.floor(p / g); let r = rows.get(q); if (!r) rows.set(q, r = [0, 0, 0]); r[0] += c[0]; r[1] += c[1]; r[2] += c[2]; }
  return rows;
}
function analyse(b, g = S.group) {
  const f = {rows:rowsOf(b, g), poc:null, max:0, buys:new Set(), sells:new Set(), stacks:[], open:[]};
  if (b.mins || !f.rows.size) return f;                      // no price-level detail in minute history
  const keys = [...f.rows.keys()].sort((x, y) => x - y);
  for (const q of keys) {
    const r = f.rows.get(q), t = r[0] + r[1] + r[2]; if (t > f.max) { f.max = t; f.poc = q; }
    // diagonal comparison: buyers lift this row while sellers hit the row below, and the reverse. Or both sides of the same row
    const step = O.imbWay === 'row' ? 0 : 1, sold = f.rows.get(q - step)?.[0] || 0, bought = f.rows.get(q + step)?.[1] || 0;
    if (r[1] >= O.minLots && r[1] >= O.ratio * sold && (sold || O.imbZero)) f.buys.add(q);
    if (r[0] >= O.minLots && r[0] >= O.ratio * bought && (bought || O.imbZero)) f.sells.add(q);
  }
  for (const [set, side] of [[f.buys, 1], [f.sells, -1]]) {
    let run = [];
    for (const q of [...keys, Infinity]) {
      if (set.has(q) && (!run.length || q === run[run.length - 1] + 1)) { run.push(q); continue; }
      if (run.length >= O.stack) f.stacks.push({side, lo:run[0] * g, hi:(run[run.length - 1] + 1) * g - 1});
      run = set.has(q) ? [q] : [];
    }
  }
  const hi = b.cells.get(b.h), lo = b.cells.get(b.l);
  if (hi && hi[0] && hi[1]) f.open.push([1, b.h]);
  if (lo && lo[0] && lo[1]) f.open.push([-1, b.l]);
  return f;
}
/* The rows of one bar as shown. The size of a row follows the zoom, so numbers are readable; the zones keep the size of their own. */
function flowOf(b, i, g) {
  if (g === S.group) return i < S.settled ? b.flow : analyse(b); const old = b.near; if (old && old.g === g && old.n === b.n && old.by === imbKey()) return old.f;
  const f = analyse(b, g); b.near = {g, n:b.n, by:imbKey(), f}; return f;
}
const imbKey = () => `${O.minLots}/${O.ratio}/${O.imbWay}/${O.imbZero}/${O.stack}`;
/* Close out finished bars: end zones they traded through (or came back to, if that is what ends them), then add their own. */
function settle() {
  const put = (list, z, key) => { let a = 0, e = list.length; while (a < e) { const m = a + e >> 1; key(list[m]) < key(z) ? a = m + 1 : e = m; } list.splice(a, 0, z); };
  const touch = O.stackEnd === 'touch', under = z => touch && z.kind === 'stack' ? z.hi + .5 : z.lo, over = z => touch && z.kind === 'stack' ? z.lo - .5 : z.hi;
  for (; S.settled < S.bars.length - 1; S.settled++) {
    const i = S.settled, b = S.bars[i]; let z;
    while ((z = S.supports[S.supports.length - 1]) && under(z) > b.l) S.supports.pop().end = i;
    while ((z = S.resists[S.resists.length - 1]) && over(z) < b.h) S.resists.pop().end = i;
    b.flow = analyse(b);
    for (const s of b.flow.stacks) { z = {kind:'stack', i, end:null, ...s}; S.zones.push(z); s.side > 0 ? put(S.supports, z, under) : put(S.resists, z, x => -over(x)); }
    for (const [side, p] of b.flow.open) { z = {kind:'open', i, end:null, side, lo:p, hi:p}; S.zones.push(z); side < 0 ? put(S.supports, z, under) : put(S.resists, z, x => -over(x)); }
  }
}

/* ---- TPO: one letter per 30 minutes, per session ---- */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function tpoAdd(ms, lo, hi, close, vol, open = close) {
  const ny = ms + nyOffset(ms), min = Math.floor(ny % DAY / 6e4), shifted = ny + 216e5;
  const put = (list, day, idx, start) => {
    let s = list[list.length - 1];
    if (!s || day > s.day) list.push(s = {day, start, open, hi, lo, periods:[], v:0, end:ms});
    else if (day < s.day) return;
    s.hi = Math.max(s.hi, hi); s.lo = Math.min(s.lo, lo); s.close = close; s.v += vol; s.end = ms;
    const p = s.periods[idx]; if (p) { p.lo = Math.min(p.lo, lo); p.hi = Math.max(p.hi, hi); } else s.periods[idx] = {lo, hi, t:ms};
  };
  const m2 = Math.floor(shifted % DAY / 6e4), d2 = Math.floor(shifted / DAY);
  put(S.tpo.full, d2, Math.floor(m2 / 30), ms - m2 * 6e4);
  if (m2 < S.day[0] + 360) { const s = S.tpo.full[S.tpo.full.length - 1]; if (s.day === d2) { s.nightHi = Math.max(s.nightHi ?? hi, hi); s.nightLo = Math.min(s.nightLo ?? lo, lo); } }     // before the day session opens
  if (min >= S.day[0] && min < S.day[1]) put(S.tpo.rth, Math.floor(ny / DAY), Math.floor((min - S.day[0]) / 30), ms - (min - S.day[0]) * 6e4);
}
/* Value area: start at the busiest row, add the heavier neighbouring pair until that share is inside, usually 70%. */
function valueArea(count, lo, hi, share = .7) {
  let poc = lo, total = 0; const mid = (lo + hi) / 2, n = q => count.get(q) || 0;
  for (let q = lo; q <= hi; q++) { total += n(q); if (n(q) > n(poc) || n(q) === n(poc) && Math.abs(q - mid) < Math.abs(poc - mid)) poc = q; }
  let val = poc, vah = poc, sum = n(poc);
  while (sum < total * share && (val > lo || vah < hi)) {
    const up = vah < hi ? n(vah + 1) + n(vah + 2) : -1, dn = val > lo ? n(val - 1) + n(val - 2) : -1;
    if (up >= dn) { sum += up; vah = Math.min(hi, vah + 2); } else { sum += dn; val = Math.max(lo, val - 2); }
  }
  return {poc, vah, val, total};
}
function tpoProfile(s, g) {
  const rows = new Map(), lo = Math.floor(s.lo / g), hi = Math.floor(s.hi / g);
  s.periods.forEach((p, k) => { for (let q = Math.floor(p.lo / g); q <= Math.floor(p.hi / g); q++) { const r = rows.get(q); r ? r.push(k) : rows.set(q, [k]); } });
  const count = new Map([...rows].map(([q, r]) => [q, r.length])), out = {rows, lo, hi, singles:[], tails:[], ...valueArea(count, lo, hi, O.tpoVa / 100)};
  for (let q = lo; q <= hi; q++) {
    if (count.get(q) !== 1) continue;
    let e = q; while (e < hi && count.get(e + 1) === 1) e++;
    // single prints sit inside the profile; the same thing at an extreme is a tail
    if (q > lo && e < hi) out.singles.push([q, e]); else if (e > q) out.tails.push([q, e]);
    q = e;
  }
  return out;
}
const tpoGroup = () => O.tpoRow || nice(median(S.tpo[O.tpoDay].slice(-10).map(s => s.hi - s.lo + 1)) / 40);
/* Single prints of finished sessions, and what later trading has left untouched. */
function openSingles(g) {
  const list = S.tpo[O.tpoDay], out = [], later = S.tpo.full.flatMap(s => s.periods.filter(Boolean));
  list.slice(0, -1).forEach((s, n) => {
    const after = later.filter(p => p.t > s.end);
    for (const [a, b] of tpoProfile(s, g).singles) {
      let lo = a * g, hi = (b + 1) * g - 1, end = null;
      for (const p of after) {
        if (p.hi < lo || p.lo > hi) continue;
        if (p.lo <= lo && p.hi >= hi) { end = p.t; break; }
        if (p.lo <= lo) lo = p.hi + 1; else if (p.hi >= hi) hi = p.lo - 1; else { end = p.t; break; }
      }
      out.push({n, from:s.end, end, lo, hi, was:[a, b]});
    }
  });
  return out;
}
/* ---- key levels ----
   [group, name, price, finished]. A level that can still move, like the high of a night that is not over, is not finished. */
function dayLevels() {
  const key = `${S.gen}|${S.last && Math.floor(S.last[0] / 1000)}|${O.tpoRow}|${O.tpoVa}`; if (S.levelsAt === key) return S.levelsNow;
  const d = S.tpo.rth, now = d[d.length - 1], out = [], at = S.last?.[0]; S.levelsAt = key; S.levelsNow = out; if (!at) return out;
  const live = now && fullDay(at) === fullDay(now.start) && at - now.end < 9e5, prior = live ? d[d.length - 2] : now, night = S.tpo.full[S.tpo.full.length - 1];
  if (prior) {
    out.push(['lvPrior', 'Prior high', prior.hi, true], ['lvPrior', 'Prior low', prior.lo, true], ['lvPrior', 'Prior close', prior.close, true]);
    const g = O.tpoRow || nice(median(d.slice(-10).map(s => s.hi - s.lo + 1)) / 40), v = tpoProfile(prior, g);     // the same rows as the TPO view
    out.push(['lvValue', 'Prior value high', (v.vah + 1) * g - 1, true], ['lvValue', 'Prior value low', v.val * g, true], ['lvValue', 'Prior POC', v.poc * g + (g - 1 >> 1), true]);
  }
  if (night && night.nightHi !== undefined) { const ny = at + nyOffset(at), over = Math.floor((ny + 216e5) % DAY / 6e4) >= S.day[0] + 360; out.push(['lvNight', 'Overnight high', night.nightHi, over], ['lvNight', 'Overnight low', night.nightLo, over]); }
  if (live) {
    out.push(['lvOpen', 'Open', now.open, true]); const ib = now.periods.slice(0, 2).filter(Boolean);
    if (now.periods[0]) out.push(['lvOpen', 'First hour high', Math.max(...ib.map(p => p.hi)), at - now.start >= 36e5], ['lvOpen', 'First hour low', Math.min(...ib.map(p => p.lo)), at - now.start >= 36e5]);
  }
  return out;
}
/* Average price paid since 18:00 New York time, weighted by contracts, as it was at any moment. */
let vwapRun = null;
function vwapAt(ms) {
  const t = D.trades; if (!t.length) return null; let r = vwapRun;
  if (!r || r.first !== t[0] || r.n > t.length || r.of !== D.minutes) {
    r = vwapRun = {first:t[0], of:D.minutes, n:0, pv:0, v:0, until:0, sum:new Float64Array(t.length * 1.3 + 4096 | 0)}; const day = fullDay(t[0][0]);
    for (let k = D.minutes.length - 1; k >= 0; k--) { const m = D.minutes[k]; if (m[0] + 6e4 > t[0][0]) continue; if (fullDay(m[0]) !== day) break; r.pv += (m[2] + m[3] + m[4]) / 3 * m[5]; r.v += m[5]; } r.until = fullStart(t[0][0]) + DAY;
  }
  if (r.sum.length < t.length) { const wide = new Float64Array(t.length * 1.3 | 0); wide.set(r.sum); r.sum = wide; }
  for (; r.n < t.length; r.n++) { const [at, p, n] = t[r.n]; if (at >= r.until) { r.pv = r.v = 0; r.until = fullStart(at) + DAY; } r.pv += p * n; r.v += n; r.sum[r.n] = r.v ? r.pv / r.v : p; }
  const k = seek(t, ms + 1); return k ? r.sum[k - 1] : null;
}
/* What is ticked in the settings, with VWAP as it is now. */
function keyLevels(vwap) {
  const out = dayLevels().filter(l => O[l[0]]); if (vwap && O.lvVwap && S.last) { const v = vwapAt(S.last[0]); if (v !== null) out.push(['lvVwap', 'VWAP', v, true]); }
  return out;
}

/* ---- moments and bar positions, so drawings stay put on every timeframe ---- */
function barAt(ms) {
  const b = S.bars, n = b.length - 1, timed = S.frame.kind === 'time'; let a = 0, e = n + 1;
  while (a < e) { const m = a + e >> 1; b[m].t <= ms ? a = m + 1 : e = m; }
  const i = a - 1; if (i < 0) return timed ? (ms - b[0].t) / S.frame.n : 0;
  const len = timed ? S.frame.n : (i < n ? b[i + 1].t : Math.max(b[i].end, b[i].t + 1)) - b[i].t, f = (ms - b[i].t) / (len || 1);
  return i + (i === n && timed ? f : Math.min(1, f));
}
function momentAt(x) {
  const b = S.bars, n = b.length - 1, timed = S.frame.kind === 'time', i = Math.max(0, Math.min(n, Math.floor(x)));
  return b[i].t + (x - i) * (timed ? S.frame.n : Math.max(1, (i < n ? b[i + 1].t : b[i].end) - b[i].t));
}
