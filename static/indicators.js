'use strict';
const PRESETS = {
  'EMA': `const length = input('Length', 21);\nplot('EMA', ema(close, length), {color: '#e6cf73'});`,
  'SMA': `const length = input('Length', 50);\nplot('SMA', sma(close, length), {color: '#8fb4e0'});`,
  'Bollinger bands': `const length = input('Length', 20);\nconst width = input('Deviations', 2);\nconst mid = sma(close, length), dev = stdev(close, length);\nplot('Middle', mid, {color: '#929990'});\nplot('Upper', map(mid, (m, i) => m + width * dev[i]), {color: '#8fb4e0'});\nplot('Lower', map(mid, (m, i) => m - width * dev[i]), {color: '#8fb4e0'});`,
  'High / low channel': `const length = input('Length', 20);\nplot('High', highest(high, length), {color: '#62bfa6', style: 'step'});\nplot('Low', lowest(low, length), {color: '#e58d5c', style: 'step'});`,
  'RSI': `pane('below');\nconst length = input('Length', 14);\nconst up = map(close, (c, i) => i ? Math.max(0, c - close[i - 1]) : NaN);\nconst down = map(close, (c, i) => i ? Math.max(0, close[i - 1] - c) : NaN);\nconst a = rma(up, length), b = rma(down, length);\nplot('RSI', map(a, (u, i) => u + b[i] ? 100 * u / (u + b[i]) : 50), {color: '#b9a3e3'});\nlevel(70); level(30);`,
  'MACD': `pane('below');\nconst fast = ema(close, input('Fast', 12)), slow = ema(close, input('Slow', 26));\nconst macd = map(fast, (f, i) => f - slow[i]);\nconst signal = ema(macd, input('Signal', 9));\nplot('Difference', map(macd, (m, i) => m - signal[i]), {style: 'bars'});\nplot('MACD', macd, {color: '#e6cf73'});\nplot('Signal', signal, {color: '#8fb4e0'});`,
  'ATR': `pane('below');\nconst length = input('Length', 14);\nconst range = map(close, (c, i) => i ? Math.max(high[i], close[i - 1]) - Math.min(low[i], close[i - 1]) : high[i] - low[i]);\nplot('ATR', rma(range, length), {color: '#e6cf73'});`,
  'Delta spikes': `// Marks bars whose delta is unusually large for recent trading.\nconst length = input('Length', 50);\nconst size = input('Times normal', 3);\nconst normal = sma(map(delta, Math.abs), length);\nfor (let i = 1; i < count; i++) {\n  if (Math.abs(delta[i]) < size * normal[i - 1]) continue;\n  if (delta[i] > 0) mark(i, {at: 'below', color: '#62bfa6', text: 'D+'});\n  if (delta[i] < 0) mark(i, {at: 'above', color: '#e58d5c', text: 'D-'});\n}`,
  'Delta divergence': `// New high with sellers in control, or new low with buyers in control.\nconst length = input('Lookback', 20);\nconst top = highest(high, length), bottom = lowest(low, length);\nfor (let i = length; i < count; i++) {\n  if (high[i] >= top[i] && delta[i] < 0) mark(i, {at: 'above', color: '#e58d5c', text: 'Div'});\n  if (low[i] <= bottom[i] && delta[i] > 0) mark(i, {at: 'below', color: '#62bfa6', text: 'Div'});\n}`,
  'Trades per bar': `pane('below');\n// How fast the tape is moving. Needs individual trades, so older history is blank.\nplot('Trades', trades, {style: 'bars', up: '#8fb4e0'});\nplot('Average', sma(trades, input('Length', 20)), {color: '#e6cf73'});`
};
const BLANK = `// Every bar has: time, open, high, low, close, volume, delta, buy, sell, trades\nconst length = input('Length', 10);\nplot('My line', ema(close, length), {color: '#e6cf73'});`;
const LIMIT = 6000;
let worker = null, busy = null, queue = [], onIndicator = () => {};
function series() {
  const from = Math.max(0, S.bars.length - LIMIT), b = S.bars.slice(from), px = k => Float64Array.from(b, x => x[k] * S.tick), flow = k => Float64Array.from(b, x => x.known ? x[k] : NaN);
  return {from, bars:{time:Float64Array.from(b, x => x.t), open:px('o'), high:px('h'), low:px('l'), close:px('c'), volume:Float64Array.from(b, x => x.v),
    delta:flow('d'), buy:flow('buy'), sell:flow('sell'), trades:Float64Array.from(b, x => x.mins ? NaN : x.n)}};
}
function startWorker() {
  worker = new Worker('/static/worker.js');
  worker.onmessage = e => finish(e.data);
  worker.onerror = e => { e.preventDefault(); finish({error:e.message || 'The indicator could not run'}); };
}
function finish(m) {
  if (!busy || m.id !== undefined && m.id !== busy.x.id) return;
  const {c, x, gen, from, timer} = busy; clearTimeout(timer); busy = null;
  if (gen === c.s.gen && c.s.inds.includes(x)) {
    x.error = m.error || ''; if (m.error) x.out = null; else x.out = {...m, from};
    c.s.dirty = true; onIndicator(x);
  } else c.s.indsDue = true;
  next();
}
function next() {
  if (busy) return;
  const job = queue.shift(); if (!job) return;
  const {c, x} = job; if (!charts.includes(c) || !c.s.inds.includes(x) || !x.on || !c.s.bars.length) return next();
  if (!worker) startWorker();
  use(c); const {from, bars} = series(); use(active);
  busy = {c, x, gen:c.s.gen, from, timer:setTimeout(() => {
    worker.terminate(); worker = null; x.on = false; persist();
    finish({id:x.id, error:'Stopped: it ran for more than 3 seconds. Check for an endless loop, then switch it on again.'});
  }, 3000)};
  worker.postMessage({id:x.id, code:x.code, values:x.values, bars});
}
function runIndicator(x, c = active) { queue = queue.filter(q => q.x !== x); queue.unshift({c, x}); next(); }
setInterval(() => { if (busy || queue.length) return; for (const c of charts) if (c.s.indsDue) { c.s.indsDue = false; for (const x of c.s.inds) if (x.on) queue.push({c, x}); } next(); }, 500);
function addIndicator(name, code) { const [x] = cleanInds([{name, code}]); S.inds.push(x); persist(); runIndicator(x); return x; }
