/* Runs indicators in a worker that has no access to anything else. */

import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { LIMIT } from './presets.js';
import { cleanInds } from '../options.js';
import { active, chart, charts, use } from '../state.js';

export const engine = {
  worker: null,
  busy: null,
  queue: [],
  done: () => {},
};

function series() {
  const from = Math.max(0, chart.bars.length - LIMIT),
    b = chart.bars.slice(from),
    px = k => Float64Array.from(b, x => x[k] * chart.tick),
    flow = k => Float64Array.from(b, x => (x.known ? x[k] : NaN));
  return {
    from,
    bars: {
      time: Float64Array.from(b, x => x.t),
      open: px('o'),
      high: px('h'),
      low: px('l'),
      close: px('c'),
      volume: Float64Array.from(b, x => x.v),
      delta: flow('d'),
      buy: flow('buy'),
      sell: flow('sell'),
      trades: Float64Array.from(b, x => (x.mins ? NaN : x.n)),
    },
  };
}

function startWorker() {
  engine.worker = new Worker('/ui/indicators/worker.js');
  engine.worker.onmessage = e => finish(e.data);
  engine.worker.onerror = e => {
    e.preventDefault();
    finish({ error: e.message || 'The indicator could not run' });
  };
}

function finish(m) {
  if (!engine.busy || (m.id !== undefined && m.id !== engine.busy.x.id)) return;
  const { c, x, gen, from, timer } = engine.busy;
  clearTimeout(timer);
  engine.busy = null;
  if (gen === c.s.gen && c.s.inds.includes(x)) {
    x.error = m.error || '';
    if (m.error) x.out = null;
    else x.out = { ...m, from };
    c.s.dirty = true;
    engine.done(x);
  } else c.s.indsDue = true;
  next();
}

function next() {
  if (engine.busy) return;
  const job = engine.queue.shift();
  if (!job) return;
  const { c, x } = job;
  if (!charts.includes(c) || !c.s.inds.includes(x) || !x.on || !c.s.bars.length) return next();
  if (!engine.worker) startWorker();
  use(c);
  const { from, bars } = series();
  use(active);
  engine.busy = {
    c,
    x,
    gen: c.s.gen,
    from,
    timer: setTimeout(() => {
      engine.worker.terminate();
      engine.worker = null;
      x.on = false;
      persist();
      finish({
        id: x.id,
        error: 'Stopped: it ran for more than 3 seconds. Check for an endless loop, then switch it on again.',
      });
    }, 3000),
  };
  engine.worker.postMessage({ id: x.id, code: x.code, values: x.values, bars });
}

export function runIndicator(x, c = active) {
  engine.queue = engine.queue.filter(q => q.x !== x);
  engine.queue.unshift({ c, x });
  next();
}

export function addIndicator(name, code) {
  const [x] = cleanInds([{ name, code }]);
  chart.inds.push(x);
  runIndicator(x);
  changed();
  return x;
}

/* After an indicator was switched, added or removed. */
function changed() {
  persist();
  syncBar(active);
  chart.dirty = true;
}

export function turnIndicator(x, on) {
  x.on = on;
  if (on) runIndicator(x);
  changed();
}

export function removeIndicator(x) {
  chart.inds = chart.inds.filter(y => y !== x);
  changed();
}

export function setUpEngine() {
  setInterval(() => {
    if (engine.busy || engine.queue.length) return;
    for (const c of charts)
      if (c.s.indsDue) {
        c.s.indsDue = false;
        for (const x of c.s.inds) if (x.on) engine.queue.push({ c, x });
      }
    next();
  }, 500);
}
