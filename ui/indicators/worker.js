'use strict';
/* Runs indicator code away from the page: no network, no access to the chart, stopped if it hangs. */
const nan = n => new Float64Array(n).fill(NaN),
  ok = Number.isFinite;
const roll = (src, n, f) => {
  const o = nan(src.length);
  for (let i = n - 1; i < src.length; i++)
    o[i] = f(src.subarray ? src.subarray(i - n + 1, i + 1) : src.slice(i - n + 1, i + 1));
  return o;
};
const lib = {
  map: (src, f) => Float64Array.from(src, f),
  sum: (src, n) => roll(src, n, w => w.reduce((a, b) => a + b, 0)),
  sma: (src, n) => roll(src, n, w => w.reduce((a, b) => a + b, 0) / n),
  stdev: (src, n) =>
    roll(src, n, w => {
      const m = w.reduce((a, b) => a + b, 0) / n;
      return Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n);
    }),
  highest: (src, n) => roll(src, n, w => Math.max(...w)),
  lowest: (src, n) => roll(src, n, w => Math.min(...w)),
  smooth(src, n, k) {
    const o = nan(src.length);
    let prev = NaN,
      seen = 0,
      sum = 0;
    for (let i = 0; i < src.length; i++) {
      if (!ok(src[i])) {
        o[i] = prev;
        continue;
      }
      if (seen < n) {
        sum += src[i];
        if (++seen === n) prev = sum / n;
      } else prev += (src[i] - prev) * k;
      o[i] = prev;
    }
    return o;
  },
  ema: (src, n) => lib.smooth(src, n, 2 / (n + 1)),
  rma: (src, n) => lib.smooth(src, n, 1 / n),
  cumulative(src) {
    let s = 0;
    return Float64Array.from(src, v => (s += ok(v) ? v : 0));
  },
};
onmessage = e => {
  const { id, code, values, bars } = e.data,
    out = { id, pane: 'chart', inputs: [], series: [], levels: [], markers: [] };
  const api = {
    ...bars,
    ...lib,
    count: bars.close.length,
    input(name, def) {
      const v = ok(values[name]) ? values[name] : def;
      out.inputs.push({ name, value: v });
      return v;
    },
    pane(where) {
      out.pane = where === 'below' ? 'below' : 'chart';
    },
    plot(name, data, opt = {}) {
      if (out.series.length < 12)
        out.series.push({
          name: String(name),
          data: Float64Array.from(data),
          color: String(opt.color || ''),
          up: String(opt.up || ''),
          down: String(opt.down || ''),
          style: String(opt.style || 'line'),
        });
    },
    level(value, color) {
      if (out.levels.length < 20) out.levels.push({ value: +value, color: String(color || '') });
    },
    mark(i, opt = {}) {
      if (out.markers.length < 5000)
        out.markers.push({
          i: +i,
          below: opt.at === 'below',
          text: String(opt.text || '').slice(0, 12),
          color: String(opt.color || ''),
        });
    },
  };
  try {
    new Function(...Object.keys(api), '"use strict";\n' + code)(...Object.values(api));
    postMessage(out);
  } catch (err) {
    postMessage({ id, error: `${err.name}: ${err.message}` });
  }
};
