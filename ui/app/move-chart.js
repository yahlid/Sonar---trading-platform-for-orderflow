/* Moving and zooming the chart that is being worked on. */

import { WIDTHS } from './frame.js';
import { clamp } from '../common/math.js';
import { chart, options } from '../state.js';
import { nowMs } from '../time/zones.js';

const LOWEST = 0.002,
  HIGHEST = 60; // pixels for one tick

const locked = () => options.view === 'bars' && options.lockRatio;

/* The heatmap: which moment stands at the right edge. */
export function setEnd(e) {
  const now = nowMs();
  if (e >= now) {
    chart.end = null;
    chart.ahead = Math.min(e - now, ((chart.edge * 0.8) / chart.z.flow.w) * 1000);
  } else {
    chart.end = e;
    chart.ahead = 0;
  }
}

/* Stretches time. at: the place that stays where it is; without it the right edge stays. */
export function zoomTime(k, at = null) {
  const v = options.view,
    z = chart.z[v],
    pw = chart.pw;
  if (!pw) return;
  const was = z.w;
  z.w = clamp(was * k, ...WIDTHS[v]);
  ({ bars: stretchBars, flow: stretchFlow, tpo: stretchTpo })[v](was, z.w, pw, at);
  chart.dirty = true;
}

function stretchBars(was, w, pw, at) {
  const off = chart.off;
  chart.off += (pw - (at ?? pw)) * (1 / w - 1 / was);
  // empty space at the right never takes over the picture
  if (at === null && off > 0) chart.off = Math.min(off, Math.max(pw * 0.22, off * was) / w);
}

function stretchFlow(was, w, pw, at) {
  if (chart.end !== null || at !== null) {
    const x = (at ?? pw) - chart.edge,
      end = chart.end ?? nowMs() + chart.ahead;
    setEnd(end + x * 1000 * (1 / was - 1 / w));
  } else chart.ahead = Math.min(chart.ahead, (Math.max(chart.edge * 0.2, (chart.ahead / 1000) * was) / w) * 1000);
  if (chart.auto) chart.fitPrice = true;
}

function stretchTpo(was, w, pw, at) {
  if (at !== null) chart.tx = at - pw + 34 - ((at - pw + 34 - chart.tx) * w) / was;
  else if (chart.tx > 0) chart.tx *= w / was;
}

export function moveTime(px) {
  const z = chart.z[options.view];
  if (options.view === 'flow') {
    if (chart.edge) setEnd((chart.end ?? nowMs() + chart.ahead) - (px / z.w) * 1000);
  } else if (options.view === 'tpo') chart.tx = Math.max(chart.tx + px, -chart.pw * 0.8);
  else chart.off -= px / z.w;
  chart.dirty = true;
}

/* Stretches prices to h pixels for a tick. With a locked ratio the bars get wider or narrower with them. */
export function setPriceHeight(h) {
  const z = chart.z[options.view];
  if (chart.mid === null) return;
  z.h = clamp(h, LOWEST, HIGHEST);
  if (locked()) z.w = clamp((z.h * options.ratioN) / chart.tick, ...WIDTHS.bars);
  chart.auto = false;
  chart.dirty = true;
}

export const zoomPrice = k => setPriceHeight(chart.z[options.view].h * k);

/* The ratio of price to bars now, to lock it as it is. */
export const ratioNow = () => (chart.tick * chart.z.bars.w) / chart.z.bars.h;

/* The time at the left edge of the bars, and putting it back there after the bars have changed. */
export const leftEdge = () => (options.view === 'bars' && chart.geo?.T && chart.bars.length ? chart.geo.T(0) : null);

export function putLeftEdge(ms, at) {
  if (ms === null || !chart.pw) return;
  chart.refit = false; // the bars keep their width
  chart.off = chart.pw / chart.z.bars.w - (chart.bars.length - at(ms));
  chart.dirty = true;
}
