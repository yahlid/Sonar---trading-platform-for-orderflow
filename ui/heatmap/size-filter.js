/* The two sliders that hide small orders and trades. */

import { activate } from '../tiles/cell.js';
import { persist } from '../app/saved.js';
import { fit, font, rect, text } from '../common/canvas.js';
import { button, make } from '../common/dom.js';
import { short } from '../common/format.js';
import { rampsOf, tones } from './colors.js';
import { strength } from './slices.js';
import { market } from '../market/data.js';
import { leastOf } from '../options.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';

const STOPS = [
  1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200,
  1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000,
];

const FILTERS = {
  orders: {
    name: 'Limit orders from',
    auto: 'Auto',
    hint: 'Show only limit orders of this many contracts or more',
    reset: 'Follow the market: hide the usual small sizes',
    on: () => !leastOf('orders'),
  },
  bubbles: {
    name: 'Bubbles from',
    auto: 'All',
    hint: 'Show only bubbles with this many contracts or more',
    reset: 'Show every trade',
    on: () => !leastOf('bubbles') && options.show === 'all',
  },
};

export function setLeast(kind, n) {
  n = Math.min(1e6, Math.max(0, Math.round(n)));
  options.least = { ...options.least, [market.root]: { ...options.least[market.root], [kind]: n } };
  if (kind === 'bubbles' && options.show === 'none') options.show = 'all';
  persist();
  chart.dirty = true;
}

export function makeFilter(c) {
  const act = f => e => {
      activate(c);
      f(e);
    },
    all = {};
  const parts = Object.entries(FILTERS).map(([kind, f]) => {
    const cv = make('canvas'),
      at = make('input', {
        type: 'range',
        min: 0,
        step: 1,
        title: f.hint,
        ariaLabel: f.name,
        oninput: act(() => setLeast(kind, STOPS[at.value])),
      });
    const box = make('input', {
      type: 'number',
      min: 1,
      step: 1,
      title: f.hint,
      ariaLabel: f.name + ', contracts',
      onchange: act(() => {
        if (box.value !== '' && +box.value >= 0) setLeast(kind, +box.value);
        all[kind].key = '';
        chart.dirty = true;
      }),
      onkeydown(e) {
        if (e.key === 'Enter') box.blur();
      },
    });
    const auto = button(
      f.auto,
      act(() => {
        if (kind === 'bubbles') options.show = 'all';
        setLeast(kind, 0);
      }),
      { title: f.reset },
    );
    at.addEventListener(
      'wheel',
      act(e => {
        e.preventDefault();
        at.value = +at.value - Math.sign(e.deltaY);
        setLeast(kind, STOPS[at.value]);
      }),
      { passive: false },
    );
    all[kind] = { cv, at, box, auto, key: '', most: 0 };
    return make(
      'div',
      { className: 'size', role: 'group', ariaLabel: f.name },
      make('span', { textContent: f.name.replace(' from', '') }, make('i', { textContent: ' from' })),
      box,
      make('div', { className: 'scale' }, cv, at),
      auto,
    );
  });
  c.s.filter = all;
  return make('div', { className: 'filters' }, ...parts);
}

/* Where a size sits on the scale, 0 to 1, and back. */
const placeOf = (n, last) => {
  let k = 0;
  while (k < last && STOPS[k + 1] <= n) k++;
  return k >= last ? 1 : (k + (n - STOPS[k]) / (STOPS[k + 1] - STOPS[k])) / last;
};

const sizeAt = (x, last) => {
  const k = Math.min(last - 1, Math.floor(x * last));
  return STOPS[k] + (STOPS[k + 1] - STOPS[k]) * (x * last - k);
};

/* Drawn again only when something on it changed. Works with the colors of the chart's own style. */
export function drawFilter() {
  if (!chart.filter) return;
  for (const [kind, f] of Object.entries(chart.filter)) {
    const own = leastOf(kind),
      orders = kind === 'orders',
      tone = orders ? tones(options.look) : null,
      maps = orders ? rampsOf(options.look) : null,
      dots = chart.dots || { full: 50, auto: 1 },
      now = own || (orders ? tone.least : dots.auto),
      off = !orders && options.show === 'none';
    // the scale reaches a bit past the largest usual size; it stays put while you drag, and moves only when clearly off
    const want = Math.max(20, own, orders ? strength()[1] * 5 : dots.full * 5);
    if (!f.at.matches(':active') && (want > f.most || want < f.most / 2.5))
      f.most = STOPS.find(n => n >= want) || STOPS[STOPS.length - 1];
    const last = STOPS.indexOf(f.most),
      W = f.cv.clientWidth,
      key = [
        own,
        now,
        last,
        W,
        off,
        devicePixelRatio,
        settings.theme.scale,
        palette.bg,
        palette.text,
        palette.dim,
        palette.dotBuy,
        FILTERS[kind].on(),
        orders ? [options.gain, options.look, strength(), ...maps.map(m => m.id)] : '',
      ].join();
    if (key === f.key) continue;
    f.key = key;
    f.at.max = last;
    f.at.value = Math.round(placeOf(now, last) * last);
    f.at.setAttribute('aria-valuetext', `${now} contracts`);
    f.auto.setAttribute('aria-pressed', FILTERS[kind].on());
    if (document.activeElement !== f.box) f.box.value = now;
    f.box.classList.toggle('auto', !own);
    if (!W) continue;
    const [g, w] = fit(f.cv),
      pad = 5,
      span = w - 2 * pad,
      X = n => pad + placeOf(n, last) * span,
      cut = X(now);
    font(g, 10);
    if (orders) {
      for (let x = 0; x < span; x++) {
        const n = sizeAt(x / span, last),
          a = Math.round(n),
          hidden = pad + x < cut - 0.5;
        [0, 1].forEach(side => {
          const v = maps[side][tone[Math.min(tone.length - 1, Math.max(a, tone.least))]];
          g.globalAlpha = hidden ? 0.16 : 1;
          g.fillStyle = hidden ? palette.dim : `rgb(${v & 255},${(v >> 8) & 255},${(v >> 16) & 255})`;
          g.fillRect(pad + x, 5 + side * 5, 1.2, 5);
        });
      }
      g.globalAlpha = 1;
    } else {
      const count = Math.max(4, Math.min(9, Math.floor(span / 21)));
      for (let k = 0; k < count; k++) {
        const x = pad + 8 + (k / (count - 1)) * (span - 16),
          n = sizeAt((x - pad) / span, last),
          on = !off && x >= cut - 1;
        g.globalAlpha = on ? 0.9 : 0.3;
        g.fillStyle = on ? palette.dotBuy : palette.dim;
        g.beginPath();
        g.arc(x, 10, Math.max(1.3, 7.5 * Math.sqrt(Math.min(1, n / (dots.full * 2.5)))), 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    let free = -9;
    for (const n of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
      if (n > f.most) break;
      const s = short(n),
        half = g.measureText(s).width / 2,
        x = Math.max(half, Math.min(w - half, X(n)));
      if (x - half < free) continue;
      free = x + half + 9;
      text(g, s, x, 24, n >= now && !off ? palette.text : palette.dim, 'center');
    }
    if (!off) {
      rect(g, palette.bg, 1, cut - 2.5, 1, 5, 18);
      rect(g, palette.text, 1, cut - 1, 1, 2.5, 18);
    }
  }
}
