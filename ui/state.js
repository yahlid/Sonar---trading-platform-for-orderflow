/* What everything works with: the chart being worked on, its options, all charts, and your settings. */

import { market } from './market/data.js';
import { parseFrame } from './market/frames.js';
import { DEFAULTS, cleanInds, cleanOptions } from './options.js';

export let chart = market;
export let options = DEFAULTS;
export let settings = null;
export let charts = [];
export let active = null;
export function newChart(o, list) {
  const s = Object.assign(Object.create(market), {
    bars: [],
    bigs: [],
    run: null,
    last: null,
    gen: 0,
    group: 1,
    zones: [],
    tpo: null,
    inds: cleanInds(list),
    indsDue: true,
    tags: [],
    panes: [],
    off: cleanOptions(o).padRight,
    end: null,
    ahead: 0,
    tx: 0,
    mid: null,
    auto: true,
    refit: true,
    mouse: null,
    dirty: true,
    geo: null,
    spots: [],
    z: { bars: { w: 11, h: 3 }, flow: { w: 5, h: 15 }, tpo: { w: 11, h: 3 } },
  });
  const chart = { o: cleanOptions(o), s };
  s.frame = parseFrame(chart.o.frame);
  return chart;
}

export const use = c => {
  chart = c.s;
  options = c.o;
};

export function each(f) {
  for (const c of charts) {
    use(c);
    f(c);
  }
  if (active) use(active);
}
export const redraw = () => {
  for (const c of charts) c.s.dirty = true;
  market.dirty = true;
};

export function setSettings(value) {
  return (settings = value);
}

export function setCharts(value) {
  return (charts = value);
}

export function setActive(value) {
  return (active = value);
}

/* The smallest size to show in this market, of 'orders' or 'bubbles'. 0 = automatic. */
export const leastOf = kind =>
  options.least[market.root]?.[kind] ?? (kind === 'orders' ? options.heatMin : options.dotMin);
