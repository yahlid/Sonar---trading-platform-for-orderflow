/* Pieces that several tools share. */

import { backAfter } from '../chart/panes.js';
import { drawProfile } from '../chart/profile.js';
import { fmt, short, signed } from '../common/format.js';
import { clamp } from '../common/math.js';
import { add2, between, box2, cash, mid2, mix2, percent, points, ratio, reach, round2, sub2 } from './geometry.js';
import { TOOL } from './tools.js';
import { barAt } from '../market/bars.js';
import { countdown } from '../panels/news.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';

const ups = a => a.map(([v, c, on = true]) => [v, c, on]);

export const FIBS = ups([
  [0, '#8d9396'],
  [0.236, '#d9574b'],
  [0.382, '#e0a13c'],
  [0.5, '#5fb96a'],
  [0.618, '#35b39a'],
  [0.786, '#4fa6dd'],
  [1, '#8d9396'],
  [1.272, '#7f8ce8', false],
  [1.618, '#5b7ee5'],
  [2.618, '#d9574b', false],
  [3.618, '#a56be0', false],
  [4.236, '#d863a8', false],
]);

export const FANS = ups([
  [0, '#8d9396'],
  [0.25, '#e0a13c'],
  [0.382, '#5fb96a'],
  [0.5, '#35b39a'],
  [0.618, '#4fa6dd'],
  [0.75, '#5b7ee5'],
  [1, '#8d9396'],
]);

export const RINGS = ups([
  [0.236, '#8d9396'],
  [0.382, '#d9574b'],
  [0.5, '#e0a13c'],
  [0.618, '#5fb96a'],
  [0.786, '#35b39a'],
  [1, '#4fa6dd'],
  [1.618, '#5b7ee5'],
  [2.618, '#a56be0', false],
]);

export const FORKS = ups([
  [0.25, '#e0a13c', false],
  [0.382, '#5fb96a', false],
  [0.5, '#35b39a'],
  [0.618, '#4fa6dd', false],
  [0.75, '#5b7ee5', false],
  [1, '#4fa6dd'],
  [1.5, '#a56be0', false],
  [2, '#d863a8', false],
]);

export const ZONES_OF_TIME = ups(
  [[0], [1], [2], [3], [5], [8], [13], [21], [34], [55], [89]].map(([v]) => [v, '#4fa6dd']),
);

export const levelsOn = d => d.levels.filter(l => l[2]).sort((a, b) => a[0] - b[0]);

export const named = v => String(+v.toFixed(3));

export const aboutPrice = ([a, b]) => `${points(b.p - a.p)} (${percent(a.p, b.p)})  ${Math.round(b.p - a.p)} ticks`;

export const aboutTime = ([a, b]) => {
  const q = between(a.t, b.t);
  return `${b.t < a.t ? '−' : ''}${q.bars} bars, ${countdown(q.time)}`;
};

export const aboutVolume = ([a, b]) => {
  const q = between(a.t, b.t);
  return `Volume ${short(q.v)}   Delta ${signed(q.d)}`;
};

export function fork(kind) {
  return k => {
    const [a, b, c] = k.p;
    if (!c) return k.line([a, b]);
    const m = mid2(b, c),
      from =
        kind === 'schiff'
          ? [a[0], (a[1] + b[1]) / 2]
          : kind === 'mod'
            ? mid2(a, b)
            : kind === 'inside'
              ? mid2(a, b)
              : a,
      dir = kind === 'inside' ? sub2(c, from) : sub2(m, from),
      start = kind === 'inside' ? m : from;
    if (kind !== 'plain') k.line([a, b], { width: 1, dash: 2 });
    k.line([b, c]);
    const ray = (p, o) => k.line(reach(k, p, add2(p, dir), false, true), o);
    ray(start, { color: k.d.color });
    if (kind === 'inside') k.line([from, c], { dash: 2, width: 1 });
    const half = sub2(c, m);
    let last = null;
    for (const [v, col] of levelsOn(k.d)) {
      const p = add2(m, half, v),
        q = add2(m, half, -v);
      if (k.d.alpha)
        for (const [x, y] of [
          [p, last?.[0] || m],
          [q, last?.[1] || m],
        ]) {
          const r = reach(k, x, add2(x, dir), false, true),
            s = reach(k, y, add2(y, dir), false, true);
          k.area([r[0], r[1], s[1], s[0]], k.d.alpha, col, true);
        }
      ray(p, { color: col });
      ray(q, { color: col });
      last = [p, q];
    }
  };
}

/* The average price paid since the point, weighted by contracts, with bands around it. */
export function anchored(k) {
  const { d, v } = k,
    i = Math.max(0, Math.floor(barAt(d.pts[0].t))),
    m = [],
    s = [];
  let pv = 0,
    n = 0,
    q = 0,
    last = null;
  for (let j = i; j < chart.bars.length; j++) {
    const b = chart.bars[j];
    pv += b.pv;
    n += b.v;
    q += b.pvv;
    if (!n) continue;
    const a = pv / n,
      x = v.X(b.t) + (chart.geo.w || 0) / 2;
    if (x < -40) continue;
    if (x > k.W + 40) break;
    m.push([x, a]);
    s.push(Math.sqrt(Math.max(0, q / n - a * a)));
    last = a;
  }
  const at = z => m.map(([x, a], n) => [x, v.Y(a + s[n] * z * d.dev)]);
  if (d.bands)
    for (let z = 1; z <= d.bandN; z++) {
      k.area([...at(z), ...at(-z).reverse()], d.alpha, d.color, true);
      k.line(at(z), { width: 1, dash: 0, soft: true });
      k.line(at(-z), { width: 1, dash: 0, soft: true });
    }
  k.line(at(0));
  if (d.label && m.length) {
    const [x, a] = m[m.length - 1];
    k.say(fmt(Math.round(a)), Math.min(x + 6, k.W - 4), v.Y(a), {
      bg: d.color,
      align: x > k.W - 80 ? 'right' : 'left',
      weight: 600,
    });
  }
}

/* The volume profile of the bars between two lines. It starts right at the first line: volume to the right of it, delta to the left. */
export function ranged(k) {
  const { d, v } = k,
    p = d.pts,
    t0 = Math.min(p[0].t, p[1].t),
    n = chart.bars.length - 1;
  if (n < 0) return;
  const x0 = v.X(t0),
    x1 = d.profLive
      ? Math.max(x0 + 24, Math.min(k.W, v.X(chart.bars[n].t) + (chart.geo.w || 0)))
      : v.X(Math.max(p[0].t, p[1].t)),
    w = x1 - x0,
    i = Math.max(0, Math.floor(barAt(t0))),
    j = d.profLive ? n : Math.min(n, Math.floor(barAt(Math.max(p[0].t, p[1].t))));
  for (const x of [x0, x1])
    if (d.profEdge || k.on || k.over)
      k.line(
        [
          [x, 0],
          [x, k.H],
        ],
        { width: 1, dash: 1, color: palette.dim, soft: !d.profEdge },
      );
  if (j < i) return;
  const way = d.profFace === 'end' ? -1 : 1,
    vol = Math.max(24, (w * d.share) / 100),
    keys = {
      profValue: 'cValue',
      profOut: 'cOut',
      profPoc: 'cPoc',
      profBuy: 'cBuy',
      profSell: 'cSell',
      profVah: 'cVah',
      profVal: 'cVal',
    };
  const right = d.right ? k.W : x1,
    end = (q, which) => {
      if (which !== 'profPoc' || !d.profTouch) return right;
      const m = backAfter(j, q);
      return m === null ? k.W : Math.max(x1, v.X(chart.bars[m].t) + (chart.geo.w || 0) / 2);
    };
  const r = drawProfile(k.g, i, j, v.Y, v.h, d, {
    ax: way > 0 ? x0 : x1,
    way,
    vol,
    del: (vol * d.profDelta) / 100,
    x0,
    end,
    at: n => v.X(chart.bars[n].t) + (chart.geo.w || 0) / 2,
    col: c => d[keys[c]] || palette[c],
  });
  if (r) k.hit.areas.push(r.shape);
}

/* A named zigzag: chart patterns and Elliott waves. */
export const waves =
  (names, fills = [], extra) =>
  k => {
    for (const f of fills) if (f.every(i => k.p[i])) k.area(f.map(i => k.p[i]));
    k.line(k.p);
    k.p.forEach((q, i) => {
      if (!names[i]) return;
      const near = k.p[i - 1] || k.p[i + 1],
        up = near ? q[1] <= near[1] : true;
      k.say(names[i], q[0], q[1] + (up ? -14 : 14), { weight: 600, size: 13 });
    });
    extra?.(k);
  };

export const harmonic = k => {
  ratio(k, 0, 2, 0, 1);
  ratio(k, 1, 3, 1, 2);
  ratio(k, 2, 4, 2, 3);
  if (k.p[4]) {
    const p = k.d.pts,
      n = Math.abs(p[0].p - p[1].p);
    if (n) {
      k.line([k.p[0], k.p[4]], { dash: 2, width: 1 });
      k.say(named(Math.abs(p[4].p - p[1].p) / n), ...mix2(k.p[0], k.p[4], 0.5), { bg: palette.bg, size: 11 });
    }
  }
};

export const position = side => k => {
  const [a, t, s] = k.p,
    p = k.d.pts,
    x0 = Math.min(a[0], t[0]),
    x1 = Math.max(a[0], t[0], x0 + 8),
    good = palette.tagUp,
    bad = palette.tagDown,
    win = (p[1].p - p[0].p) * side,
    lose = (p[0].p - p[2].p) * side,
    n = k.d.lots,
    w = x1 - x0;
  k.area(box2([x0, a[1]], [x1, t[1]]), k.d.alpha, good);
  k.area(box2([x0, a[1]], [x1, s[1]]), k.d.alpha, bad);
  k.line(
    [
      [x0, a[1]],
      [x1, a[1]],
    ],
    { color: palette.dim, width: 1 },
  );
  k.line(
    [
      [x0, t[1]],
      [x1, t[1]],
    ],
    { color: good, width: 1 },
  );
  k.line(
    [
      [x0, s[1]],
      [x1, s[1]],
    ],
    { color: bad, width: 1 },
  );
  const many = v => {
      const c = k.d.money && cash(Math.abs(v) * n);
      return `${points(Math.abs(v))}, ${Math.round(Math.abs(v))} ticks${c ? ', ' + c : ''}`;
    },
    m = (x0 + x1) / 2,
    above = t[1] < a[1];
  const o = { size: 12, weight: 600, fit: Math.max(w, 60) };
  k.say(`Target ${many(win)}`, m, t[1] + (above ? -11 : 11), { ...o, bg: good });
  k.say(`Stop ${many(lose)}`, m, s[1] + (above ? 11 : -11), { ...o, bg: bad });
  k.say(
    `${n} ${n === 1 ? 'contract' : 'contracts'}   Risk/reward ${lose > 0 ? (win / lose).toFixed(2) : '–'}`,
    m,
    a[1],
    { ...o, bg: palette.bg, color: palette.text },
  );
};

export const bubble = k => {
  const [a, b] = k.p,
    q = b || a,
    s = k.d.text || TOOL[k.d.type].name,
    r = k.say(s, q[0], q[1], { bg: k.d.fill, pad: 9, color: k.d.ink, measure: true });
  if (b) {
    const m = [clamp(a[0], r.x + 8, r.x + r.w - 8), a[1] > r.y + r.h / 2 ? r.y + r.h : r.y];
    k.area([a, [m[0] - 7, m[1]], [m[0] + 7, m[1]]], 1, k.d.fill, true);
  }
  k.say(s, q[0], q[1], { bg: k.d.fill, pad: 9, color: k.d.ink });
};

export const mark = (dx, dy) => k => {
  const [x, y] = k.p[0],
    n = 9,
    d = [dx, dy],
    s = [-dy, dx],
    tip = [x, y],
    at = (f, w) => [tip[0] - d[0] * f + s[0] * w, tip[1] - d[1] * f + s[1] * w];
  k.area(
    [
      tip,
      at(n * 1.3, n),
      at(n * 1.3, n * 0.42),
      at(n * 2.6, n * 0.42),
      at(n * 2.6, -n * 0.42),
      at(n * 1.3, -n * 0.42),
      at(n * 1.3, -n),
    ],
    1,
    k.d.color,
    true,
  );
  if (k.d.text) k.say(k.d.text, x - dx * 34, y - dy * 34, { align: dx ? (dx > 0 ? 'right' : 'left') : 'center' });
};

const gannParts = [0.25, 0.382, 0.5, 0.618, 0.75];
export const gannBox = square => k => {
  let [a, b] = k.p;
  if (square) b = [b[0], a[1] + Math.abs(b[0] - a[0]) * (Math.sign(b[1] - a[1]) || 1)];
  const d = sub2(b, a);
  if (k.d.alpha) k.area(box2(a, b));
  k.line([...box2(a, b), a]);
  for (const v of gannParts) {
    k.line(
      [
        [a[0] + d[0] * v, a[1]],
        [a[0] + d[0] * v, b[1]],
      ],
      { width: 1, soft: true },
    );
    k.line(
      [
        [a[0], a[1] + d[1] * v],
        [b[0], a[1] + d[1] * v],
      ],
      { width: 1, soft: true },
    );
  }
  if (k.d.fan)
    for (const [x, y] of [
      [1, 1],
      [1, 0.5],
      [0.5, 1],
      [1, 0.25],
      [0.25, 1],
    ])
      k.line([a, [a[0] + d[0] * x, a[1] + d[1] * y]], { width: 1 });
  if (k.d.arcs)
    for (const v of [0.25, 0.5, 0.75, 1])
      k.line(
        round2(a, Math.abs(d[0]) * v, Math.abs(d[1]) * v, 0, Math.PI / 2, 24).map(q => [
          a[0] + (q[0] - a[0]) * Math.sign(d[0]),
          a[1] + (q[1] - a[1]) * Math.sign(d[1]),
        ]),
        { width: 1, soft: true },
      );
};

/* Price rungs of the fib tools between two edges, with their values. */
export function rungs(k, l, r, at) {
  const d = k.d,
    x0 = d.left ? 0 : l,
    x1 = d.right ? k.W : r;
  let was = null;
  for (const [v, col] of levelsOn(d)) {
    const p = at(v),
      y = k.v.Y(p);
    if (was !== null && d.alpha) k.area(box2([x0, was], [x1, y]), d.alpha, col, true);
    k.line(
      [
        [x0, y],
        [x1, y],
      ],
      { color: col },
    );
    k.say(`${named(v)}${d.prices ? ` (${fmt(Math.round(p))})` : ''}`, d.left ? 6 : x0 - 6, d.left ? y - 8 : y, {
      align: d.left ? 'left' : 'right',
      color: col,
      size: 11.5,
    });
    was = y;
  }
}

export function uprights(k, at) {
  for (const [v, col] of levelsOn(k.d)) {
    const x = at(v);
    if (x < -5 || x > k.W + 5) continue;
    k.line(
      [
        [x, 0],
        [x, k.H],
      ],
      { color: col },
    );
    if (k.d.label) k.say(named(v), x + 4, k.H - 10, { align: 'left', color: col, size: 11 });
  }
}

/* A long or short: the target twice as far as the stop, sized to what is on screen. The later points can be dragged. */
export function bracket(d, side) {
  const v = chart.geo,
    a = d.pts[0],
    h = Math.max(4, Math.round((v.ph / v.h) * 0.09)),
    x = v.X(a.t);
  d.pts = [
    a,
    { t: v.T(Math.min(x + Math.max(140, v.pw * 0.16), x + 260)), p: a.p + side * h * 2 },
    { t: a.t, p: a.p - side * h },
  ];
}

export function copyBars(d) {
  const [a, b, c] = d.pts,
    i = Math.max(0, Math.floor(barAt(Math.min(a.t, b.t)))),
    j = Math.min(chart.bars.length - 1, Math.floor(barAt(Math.max(a.t, b.t)))),
    o = chart.bars[i]?.o;
  if (j < i || o === undefined) return;
  d.data = chart.bars.slice(i, Math.min(j + 1, i + 300)).map(q => [q.o, q.h, q.l, q.c].map(v => Math.round(v - o)));
  d.pts = [c, c, c].map(q => ({ ...q }));
}

export function drawCopied(k, rows, at, side, shift = 0) {
  const x0 = k.v.X(at.t),
    w = chart.geo.w || 8,
    up = [],
    down = [];
  if (!Number.isFinite(x0)) return;
  let hi = -Infinity,
    lo = Infinity;
  rows.forEach((r, i) => {
    const x = x0 + (i + shift + 0.5) * w,
      [o, h, l, c] = r.map(v => k.v.Y(at.p + v * side));
    hi = Math.max(hi, h, l);
    lo = Math.min(lo, h, l);
    if (x < -w || x > k.W + w) return;
    const g = k.g,
      rise = c <= o;
    g.globalAlpha = k.d.soft;
    g.fillStyle = rise ? palette.upBody : palette.downBody;
    g.fillRect(x - 0.5, Math.min(h, l), 1, Math.abs(l - h));
    g.fillRect(x - w * 0.33, Math.min(o, c), Math.max(1, w * 0.66), Math.max(1.5, Math.abs(c - o)));
    g.globalAlpha = 1;
  });
  if (rows.length) k.solid(x0, lo, rows.length * w, hi - lo);
}
