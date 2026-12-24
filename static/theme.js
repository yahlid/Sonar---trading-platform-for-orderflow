'use strict';
/* Every color in the app. A theme is a few main colors plus any individual changes on top. */
const THEMES = {
  'Desk': {bg:'#161617', text:'#e3e3e6', buy:'#3ccf4e', sell:'#9d6bf0', mark:'#f0b429', cool:'#57b6e8', extra:'#e23fd2', heat0:'#16161c', heat1:'#2a1050', heat2:'#7a2be0', heat3:'#c99bff', own:{app:'#1d1d1f', panel:'#2a2a2d', profValue:'#e06a1f', profPoc:'#ee35e0', vwap:'#f0b429'}},
  'Tidemark': {bg:'#151a1d', text:'#dbe1e3', buy:'#2fae70', sell:'#dd4f40', mark:'#dfb648', cool:'#5aa9d8', extra:'#b3a4e6', heat0:'#16323f', heat1:'#2f86b5', heat2:'#f0e25c', heat3:'#ee6a14'},
  'Mint and orange': {bg:'#17191c', text:'#dfe2dc', buy:'#62bfa6', sell:'#e58d5c', mark:'#e6cf73', cool:'#8fb4e0', extra:'#b9a3e3', heat0:'#1b1e23', heat1:'#4e3a5c', heat2:'#a65862', heat3:'#eed68c'},
  'Deep water': {bg:'#0d1824', text:'#d8e4ea', buy:'#4cc3d9', sell:'#e8798c', mark:'#f0c36a', cool:'#8aa9f0', extra:'#c49be0', heat0:'#0f1c2a', heat1:'#1d4a6b', heat2:'#3a9d9b', heat3:'#f3e6a0'},
  'Paper': {bg:'#f4f2ec', text:'#26292b', buy:'#1f8a70', sell:'#c4532a', mark:'#a87800', cool:'#2f68a8', extra:'#7650ab', heat0:'#ece9e1', heat1:'#c9c3dd', heat2:'#c98493', heat3:'#8f2f3f'},
  'Green and red': {bg:'#121416', text:'#e2e4e4', buy:'#3fb950', sell:'#e5534b', mark:'#e3b341', cool:'#6cb0f5', extra:'#bc8cf2', heat0:'#15181b', heat1:'#2b4a63', heat2:'#c08a35', heat3:'#fff0b8'},
  'Blue and orange': {bg:'#16181d', text:'#e4e4e0', buy:'#5aa2f0', sell:'#f0953c', mark:'#f2e07a', cool:'#9fc6c0', extra:'#d79fd0', heat0:'#191c22', heat1:'#33466b', heat2:'#7d8fa8', heat3:'#fbf3cf'},
  'Bookmap colors': {bg:'#1f2a30', text:'#dde5e8', buy:'#35d46a', sell:'#f0443a', mark:'#f2d23c', cool:'#4aa8d8', extra:'#c9a0e8', heat0:'#0a141d', heat1:'#1d5f8a', heat2:'#f2e24a', heat3:'#dd1f1a'},
  'ATAS colors': {bg:'#16161d', text:'#dcdde2', buy:'#6b9bd6', sell:'#e83a56', mark:'#e8c14a', cool:'#2bb39a', extra:'#a98be0', heat0:'#15151c', heat1:'#122a72', heat2:'#1f8a4a', heat3:'#56d653'},
  'DeepCharts colors': {bg:'#0c0c0d', text:'#e8e8ea', buy:'#1fc82c', sell:'#9a45e8', mark:'#7cf27a', cool:'#22d3d8', extra:'#e020d8', heat0:'#050506', heat1:'#2a1050', heat2:'#7a2be0', heat3:'#c99bff'}
};
/* Heatmap styles. Each has its own way of drawing and its own colors, all of which can be changed. */
const LOOKS = {
  bookmap:{name:'Bookmap style', pre:'bk', bend:1, over:.2, set:{dots:'solid', join:'smart', show:'all', best:'filled', waiting:true, traded:true, pane:'solid', paneIn:true, extend:true, flowGrid:true, dotScale:2, cut:.86},
    heat:['#12384c', '#0f5f88', '#4fa9d6', '#f1f3e4', '#ffe733', '#ff7a0a', '#e81a0c'],
    c:{bg:'#161d20', line:'#8d9a9e', text:'#e6ebec', dim:'#97a4a8', bestBid:'#35c777', bestAsk:'#ee4f40', dotBuy:'#33c774', dotSell:'#e5483b', dotMix:'#c9b25a', volUp:'#3cc47c', volDown:'#c94a3d', bookBid:'#27a862', bookAsk:'#cf4335', cvdUp:'#37cf73', cvdDown:'#ec5140', cvdSplit:'#f3f0d8', absBuy:'#6df08e', absSell:'#ff85dc', evAdd:'#d7e3e6', evPull:'#ffd84a', evFill:'#7fe3ff', evIce:'#c9b8ff', tagUp:'#2fbf6d', tagDown:'#e5483b'}},
  atas:{name:'ATAS style', pre:'at', bend:1.15, set:{dots:'pie', join:'smart', show:'large', best:'steps', waiting:false, traded:false, pane:'none', paneIn:false, extend:false, flowGrid:true, dotScale:1.2, cut:.5},
    bids:['#16161d', '#0c1c5c', '#1c7a55', '#4fd44c'], asks:['#16161d', '#4a0f22', '#96142a', '#e01c2c'],
    c:{bg:'#16161d', line:'#b9bac6', text:'#e2e3e8', dim:'#9a9ba8', bestBid:'#5b93dd', bestAsk:'#f03355', dotBuy:'#93b4dc', dotSell:'#e8284a', dotMix:'#b98aa6', volUp:'#93b4dc', volDown:'#e8284a', bookBid:'#2f9c55', bookAsk:'#c01f35', cvdUp:'#1fa38a', cvdDown:'#e8284a', cvdSplit:'#f0e6b0', absBuy:'#5fe06a', absSell:'#ff7ad9', evAdd:'#d9dae4', evPull:'#ffd84a', evFill:'#7fd8ff', evIce:'#c9b8ff', tagUp:'#93b4dc', tagDown:'#e8284a'}},
  deep:{name:'DeepCharts style', pre:'dc', bend:1.1, set:{dots:'glossy', join:'time', show:'all', best:'smooth', waiting:true, traded:false, pane:'net', paneIn:false, extend:true, flowGrid:false, dotScale:.8, cut:.5},
    bids:['#000000', '#07300f', '#0fa61d', '#4dff2e'], asks:['#000000', '#25104a', '#7424d8', '#cf9dff'],
    c:{bg:'#000000', line:'#3a3a42', text:'#f0f0f2', dim:'#a6a6ae', bestBid:'#23d62c', bestAsk:'#8b3cf0', dotBuy:'#19cdd2', dotSell:'#df1fd6', dotMix:'#e9eef0', volUp:'#1fc82c', volDown:'#9a5fe0', bookBid:'#12b522', bookAsk:'#7420d4', cvdUp:'#23d62c', cvdDown:'#a35cf5', cvdSplit:'#f5f5f5', absBuy:'#f2ff3d', absSell:'#ff9a2e', evAdd:'#e4e4ea', evPull:'#ffd23a', evFill:'#59d9ff', evIce:'#ffffff', tagUp:'#1fc82c', tagDown:'#8b3cf0'}},
  mine:{name:'My theme colors', pre:'', bend:1, set:{dots:'blend', join:'price', show:'all', best:'steps', waiting:false, traded:false, pane:'split', paneIn:false, extend:true, flowGrid:true, dotScale:1, cut:.6}}
};
const MAIN = {bg:'Background', text:'Text', buy:'Buyers', sell:'Sellers', mark:'Highlight', cool:'Second highlight', extra:'Third highlight', heat0:'Heatmap: least', heat1:'Heatmap: some', heat2:'Heatmap: more', heat3:'Heatmap: most'};
/* A color is #rrggbb, or #rrggbbaa when it is partly see-through. */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const light = h => { const [r, g, b] = rgb(h); return r * .299 + g * .587 + b * .114 > 140; };
const ink = h => light(h) ? '#17191c' : '#f4f4f0';          // readable text on any color
/* [key, label, which main color it follows until changed] */
const PARTS = {
  'App': [['app', 'Frame around the charts', q => mix(q.bg, q.text, .085)], ['panel', 'Menus and buttons', q => mix(q.bg, q.text, .145)], ['edge', 'Lines', q => mix(q.bg, q.text, .2)], ['uiText', 'Text', q => q.text], ['uiDim', 'Quiet text', q => mix(q.bg, q.text, .64)], ['accent', 'Switches and focus', q => mix(q.bg, q.text, .88)], ['notice', 'Simulated and replay', q => q.mark]],
  'Chart': [['bg', 'Chart background', q => q.bg], ['bg2', 'Background, bottom of the gradient', q => mix(q.bg, light(q.bg) ? '#8a8a8a' : '#000000', light(q.bg) ? .25 : .55)], ['line', 'Horizontal grid lines', q => mix(q.bg, q.text, .09)], ['gridV', 'Vertical grid lines', q => mix(q.bg, q.text, .09)], ['breaks', 'Session breaks', q => mix(q.bg, q.cool, .6)], ['water', 'Watermark', q => mix(q.bg, q.text, .07)], ['scaleLine', 'Lines of the scales', q => mix(q.bg, q.text, .13)], ['text', 'Chart text', q => q.text], ['dim', 'Price and time scale', q => mix(q.bg, q.text, .62)], ['cross', 'Crosshair', q => mix(q.bg, q.text, .5)], ['crossTag', 'Crosshair labels', q => mix(q.bg, q.text, .78)], ['tagUp', 'Last price, bought', q => q.buy], ['tagDown', 'Last price, sold', q => q.sell], ['priceLine', 'Last price line', q => mix(q.bg, q.text, .62)], ['prevClose', 'Previous day close', q => mix(q.bg, q.text, .7)], ['highLow', 'High and low', q => q.cool], ['bidLine', 'Bid', q => q.buy], ['askLine', 'Ask', q => q.sell], ['draw', 'New drawings', q => q.cool]],
  'Candles': [['upBody', 'Up body', q => q.buy], ['downBody', 'Down body', q => q.sell], ['upEdge', 'Up border', q => q.buy], ['downEdge', 'Down border', q => q.sell], ['upWick', 'Up wick', q => q.buy], ['downWick', 'Down wick', q => q.sell], ['closeLine', 'Line chart', q => q.cool]],
  'Footprint': [['footSell', 'Sold', q => q.sell], ['footBuy', 'Bought', q => q.buy], ['footSellImb', 'Sell imbalance', q => q.sell], ['footBuyImb', 'Buy imbalance', q => q.buy], ['footText', 'Numbers', q => q.text], ['footRow', 'Row background', q => q.bg], ['footPoc', 'Busiest price', q => q.mark]],
  'Order-flow events': [['bigBuy', 'Big buy', q => q.buy], ['bigSell', 'Big sell', q => q.sell], ['stackBuy', 'Stacked buying', q => q.buy], ['stackSell', 'Stacked selling', q => q.sell], ['absBuy', 'Absorbed by buyers', q => mix(q.buy, q.text, .25)], ['absSell', 'Absorbed by sellers', q => mix(q.sell, q.text, .25)], ['open', 'Unfinished auction', q => q.cool], ['alert', 'Price alerts', q => q.mark]],
  'Profile and levels': [['profBuy', 'Profile, more bought', q => q.buy], ['profSell', 'Profile, more sold', q => q.sell], ['profValue', 'Profile, value area', q => mix(q.sell, q.mark, .45)], ['profOut', 'Profile, outside value', q => mix(q.bg, q.text, .4)], ['profPoc', 'Profile, busiest price', q => q.extra], ['profVah', 'Profile, value area high', () => C.profValue], ['profVal', 'Profile, value area low', () => C.profValue], ['vwap', 'VWAP and bands', q => q.extra], ['levels', 'Key levels', q => q.cool], ['singles', 'Open single prints', q => q.mark]],
  'Heatmap, my theme colors': [['heat0', 'Least waiting', q => q.heat0], ['heat1', 'Some', q => q.heat1], ['heat2', 'More', q => q.heat2], ['heat3', 'Most waiting', q => q.heat3], ['bestBid', 'Best bid line', q => q.buy], ['bestAsk', 'Best ask line', q => q.sell], ['dotBuy', 'Bought bubbles', q => q.buy], ['dotSell', 'Sold bubbles', q => q.sell], ['dotMix', 'Bubbles with both', q => mix(q.buy, q.sell, .5)], ['bookBid', 'Orders now, to buy', q => q.buy], ['bookAsk', 'Orders now, to sell', q => q.sell], ['evAdd', 'Order placed', q => q.text], ['evPull', 'Order pulled', q => q.mark], ['evFill', 'Order filled', q => q.cool], ['evIce', 'Possible iceberg', q => q.extra]],
  'TPO': [['tpoIn', 'Letters in value', q => q.text], ['tpoOut', 'Letters outside value', q => mix(q.bg, q.text, .62)], ['tpoTail', 'Tails', q => q.cool], ['tpoSingle', 'Single prints', q => q.mark], ['tpoPoc', 'POC row', q => q.mark], ['tpoValue', 'Value area', q => q.cool], ['tpoHour', 'First hour', q => q.extra]],
  'Below the chart': [['volUp', 'Volume, up bar', q => q.buy], ['volDown', 'Volume, down bar', q => q.sell], ['deltaUp', 'Positive delta', q => q.buy], ['deltaDown', 'Negative delta', q => q.sell], ['cvdUp', 'CVD above zero', q => q.buy], ['cvdDown', 'CVD below zero', q => q.sell], ['cvdSplit', 'CVD and price disagree', q => q.text]],
  'DOM and tape': [['domBid', 'Waiting to buy', q => q.buy], ['domAsk', 'Waiting to sell', q => q.sell], ['domBought', 'Bought', q => q.buy], ['domSold', 'Sold', q => q.sell], ['domPrice', 'Prices', q => mix(q.bg, q.text, .62)], ['domLast', 'Last price', q => q.text], ['tapeBuy', 'Tape, bought', q => q.buy], ['tapeSell', 'Tape, sold', q => q.sell]],
  'News': [['newsHigh', 'High importance', q => q.mark], ['newsOther', 'Other events', q => q.cool]]
};
const LOOK_LABELS = {bg:'Background', line:'Grid lines', text:'Text', dim:'Price and time scale', bestBid:'Best bid line', bestAsk:'Best ask line', dotBuy:'Bought bubbles', dotSell:'Sold bubbles', dotMix:'Bubbles with both', volUp:'Volume, bought', volDown:'Volume, sold', bookBid:'Orders now, to buy', bookAsk:'Orders now, to sell', cvdUp:'CVD above zero', cvdDown:'CVD below zero', cvdSplit:'CVD and price disagree', evAdd:'Order placed', evPull:'Order pulled', evFill:'Order filled', evIce:'Possible iceberg', absBuy:'Absorbed by buyers', absSell:'Absorbed by sellers', tagUp:'Last price, bought', tagDown:'Last price, sold'};
const STEPS = {4:['least', 'some', 'more', 'most'], 7:['least', 'very few', 'few', 'some', 'many', 'more', 'most']};
for (const l of Object.values(LOOKS)) if (l.pre) {
  const ramp = (key, list, label) => list.map((v, i) => [`${l.pre}_${key}${i}`, `${label}: ${STEPS[list.length][i]}`, () => v]);
  PARTS['Heatmap, ' + l.name] = [...(l.heat ? ramp('heat', l.heat, 'Orders') : [...ramp('bid', l.bids, 'Buy orders'), ...ramp('ask', l.asks, 'Sell orders')]), ...Object.entries(l.c).map(([k, v]) => [`${l.pre}_${k}`, LOOK_LABELS[k], () => v])];
}
const COLOUR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i, C = {};
const deskTheme = (scale, own) => cleanTheme({name:'Desk', main:THEMES.Desk, own, scale});
/* The look of version 1.2. Whoever still has the colors Tidemark came with gets the new ones. Colors changed by hand stay. */
const newLook = t => t.name === 'Tidemark' && Object.keys(t.own).every(k => /^(bk|at|dc)_/.test(k)) && Object.entries(THEMES.Tidemark).every(([k, v]) => t.main[k].toLowerCase() === v) ? deskTheme(t.scale, t.own) : t;
/* The same for the change before that one. */
function newDesign(t) { const old = THEMES['Mint and orange']; if (t?.name === 'Tidemark' && t.main) t.main = Object.fromEntries(Object.entries(t.main).filter(([k, v]) => String(v).toLowerCase() !== old[k])); return t; }
/* Which colors can be made see-through. Backgrounds, the colors of the program itself and colors that are blended with others cannot. */
const seeThrough = k => !/(^|_)(bg2?|heat\d|bid\d|ask\d|dot\w+|volUp|volDown|profValue|profOut)$/.test(k) && !PARTS.App.some(p => p[0] === k);
/* Accept only known keys with real color values, wherever a theme came from. */
function cleanTheme(t) {
  const main = {...THEMES.Tidemark}, own = {}, keys = Object.values(PARTS).flat().map(p => p[0]);
  for (const k in main) if (COLOUR.test(t?.main?.[k])) main[k] = t.main[k].slice(0, 7);
  for (const k of keys) if (COLOUR.test(t?.own?.[k])) own[k] = seeThrough(k) ? t.own[k] : t.own[k].slice(0, 7);
  for (const p of ['', 'bk_', 'at_', 'dc_']) if (COLOUR.test(t?.own?.[p + 'cvd'])) for (const k of ['cvdUp', 'cvdDown']) own[p + k] ||= t.own[p + 'cvd'];   // one color in older versions
  return {name:String(t?.name || 'Tidemark').slice(0, 40), base:THEMES[t?.base] ? t.base : THEMES[t?.name] ? t.name : '', main, own, scale:Math.min(1.25, Math.max(.9, +t?.scale || 1))};
}
function applyTheme() {
  const t = G.theme, stock = THEMES[t.base]?.own || {};
  for (const list of Object.values(PARTS)) for (const [k, , from] of list) C[k] = t.own[k] || stock[k] || from(t.main);
  const css = document.documentElement.style;
  for (const [v, k] of [['bg', 'app'], ['chart', 'bg'], ['panel', 'panel'], ['line', 'edge'], ['text', 'uiText'], ['dim', 'uiDim'], ['mark', 'accent'], ['buy', 'tagUp'], ['sell', 'tagDown'], ['news', 'newsHigh'], ['notice', 'notice']]) css.setProperty('--' + v, C[k]);
  css.setProperty('--ink', ink(C.uiText)); css.setProperty('color-scheme', light(C.app) ? 'light' : 'dark');
  for (const c of charts) skin(c); redraw();
}
/* A heatmap style has its own background, so everything set into that chart takes it too. */
function skin(c) {
  const pre = c.o.view === 'flow' && LOOKS[c.o.look].pre; for (const [v, k] of [['chart', 'bg'], ['dim', 'dim'], ['text', 'text']]) c.el?.cell.style[pre ? 'setProperty' : 'removeProperty'](v === 'chart' ? '--chart' : '--on' + v, pre ? C[`${pre}_${k}`] : undefined);
  if (!c.el) return; const o = c.o, plot = c.el.plot.style, fade = o.view !== 'flow' && o.backFill === 'gradient' ? `linear-gradient(${C.bg}, ${C.bg2})` : ''; if (plot.backgroundImage !== fade) plot.backgroundImage = fade; c.el.cell.classList.toggle('leftScale', o.side === 'left');
}
