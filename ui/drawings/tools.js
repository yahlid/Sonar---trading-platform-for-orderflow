/* Every drawing tool. */

import { font } from '../common/canvas.js';
import { fmt } from '../common/format.js';
import { ICONS } from '../common/icons.js';
import { clamp } from '../common/math.js';
import {
  FILL,
  LINE,
  add2,
  bend,
  box2,
  len2,
  measured2,
  mid2,
  mix2,
  ratio,
  reach,
  round2,
  slope,
  smooth,
  straight,
  sub2,
} from './geometry.js';
import {
  FANS,
  FIBS,
  FORKS,
  RINGS,
  ZONES_OF_TIME,
  aboutPrice,
  aboutTime,
  aboutVolume,
  anchored,
  bracket,
  bubble,
  copyBars,
  drawCopied,
  fork,
  gannBox,
  harmonic,
  levelsOn,
  mark,
  named,
  position,
  ranged,
  rungs,
  uprights,
  waves,
} from './parts.js';
import { barAt } from '../market/bars.js';
import { chart } from '../state.js';
import { palette } from '../theme/palettes.js';
import { clock, dayName, nowMs } from '../time/zones.js';

/* n: points to place. 0: as many as you like, ended with a double-click. -1: drawn by hand while the button is down.
   on: the point that lies under the words, which get a frame instead of a dot.
   set: what can be changed besides color. def: how it starts. only: works without a time scale, so also on TPO. */
export const TOOL = {
  trend: {
    name: 'Trend line',
    key: 'T',
    n: 2,
    ic: ['M7.5 16.5l9-9', 6, 18, 18, 6],
    set: ['width', 'dash', 'left', 'right', 'arrow', 'text'],
    def: LINE,
    draw: straight(),
  },
  ray: {
    name: 'Ray',
    n: 2,
    ic: ['M6.9 17.1L20.5 3.5M12.7 11.3l.1-.1', 5.5, 18.5, 12, 12],
    set: ['width', 'dash', 'text'],
    def: LINE,
    draw: straight(false, true),
  },
  info: {
    name: 'Info line',
    n: 2,
    ic: ['M5.5 16.500l8-8M13 15.500h7.500v5H13z', 4, 18, 15, 7],
    set: ['width', 'dash', 'left', 'right'],
    def: LINE,
    draw(k) {
      straight()(k);
      const [a, b] = k.p,
        p = k.d.pts;
      k.say(
        [aboutPrice(p), aboutTime(p), aboutVolume(p), `Angle ${slope(a, b).toFixed(1)}°`].join('\n'),
        clamp(b[0] + 12, 4, k.W - 190),
        b[1] + 12,
        { bg: palette.bg, pad: 8, align: 'left', base: 'below' },
      );
    },
  },
  extended: {
    name: 'Extended line',
    n: 2,
    ic: ['M3 21L21 3', 8, 16, 16, 8],
    set: ['width', 'dash', 'text'],
    def: LINE,
    draw: straight(true, true),
  },
  angle: {
    name: 'Trend angle',
    n: 2,
    ic: ['M6 18L19 6M4 18.500h15M12 18.500a7 7 0 0 0-1.5-4.5', 5, 18.5],
    set: ['width', 'dash', 'left', 'right'],
    def: LINE,
    draw(k) {
      straight()(k);
      const [a, b] = k.p,
        t = (-slope(a, b) * Math.PI) / 180;
      k.line([a, [a[0] + 60, a[1]]], { width: 1, dash: 2 });
      k.line(round2(a, 36, 36, 0, t, 20), { width: 1, dash: 2 });
      k.say(`${slope(a, b).toFixed(1)}°`, a[0] + 66, a[1] + (t > 0 ? 12 : -12), { align: 'left' });
    },
  },
  hline: {
    name: 'Horizontal line',
    key: 'H',
    n: 1,
    only: true,
    ic: ['M3 12h6.500M14.5 12H21', 12, 12],
    set: ['width', 'dash', 'label', 'text'],
    def: { ...LINE, label: true },
    draw(k) {
      const y = k.p[0][1];
      k.line([
        [0, y],
        [k.W, y],
      ]);
      if (k.d.text) k.say(k.d.text, 10, y - 10, { align: 'left' });
      if (k.d.label) k.say(fmt(k.d.pts[0].p), k.W - 6, y - 10, { align: 'right', weight: 600 });
    },
  },
  hray: {
    name: 'Horizontal ray',
    key: 'J',
    n: 1,
    ic: ['M8 12h13', 5, 12],
    set: ['width', 'dash', 'label', 'text'],
    def: { ...LINE, label: true },
    draw(k) {
      const [x, y] = k.p[0];
      k.line([
        [x, y],
        [Math.max(x, k.W), y],
      ]);
      if (k.d.text) k.say(k.d.text, Math.max(x, 0) + 8, y - 10, { align: 'left' });
      if (k.d.label && x < k.W) k.say(fmt(k.d.pts[0].p), k.W - 6, y - 10, { align: 'right', weight: 600 });
    },
  },
  vline: {
    name: 'Vertical line',
    key: 'V',
    n: 1,
    ic: ['M12 3v6.500M12 14.500V21', 12, 12],
    set: ['width', 'dash', 'label', 'text'],
    def: { ...LINE, label: true },
    draw(k) {
      const x = k.p[0][0];
      k.line([
        [x, 0],
        [x, k.H],
      ]);
      if (k.d.label) k.say(`${dayName(k.d.pts[0].t)} ${clock(k.d.pts[0].t)}`, x + 6, k.H - 12, { align: 'left' });
      if (k.d.text) k.say(k.d.text, x + 6, 40, { align: 'left' });
    },
  },
  crossline: {
    name: 'Cross line',
    key: 'C',
    n: 1,
    ic: ['M12 3v6.500M12 14.500V21M3 12h6.500M14.5 12H21', 12, 12],
    set: ['width', 'dash'],
    def: LINE,
    draw(k) {
      const [x, y] = k.p[0];
      k.line([
        [0, y],
        [k.W, y],
      ]);
      k.line([
        [x, 0],
        [x, k.H],
      ]);
    },
  },
  channel: {
    name: 'Parallel channel',
    n: 3,
    ic: ['M5.5 12.500l11-7M7 19l13-8.3', 4, 13.5, 18, 4.5, 12, 16],
    set: ['width', 'dash', 'left', 'right', 'middle', 'fill', 'alpha'],
    def: { ...LINE, ...FILL, middle: true },
    draw(k) {
      const [a, b, c] = k.p,
        d = k.d;
      if (!c) return k.line([a, b]);
      const dy = b[0] === a[0] ? 0 : c[1] - (a[1] + ((b[1] - a[1]) * (c[0] - a[0])) / (b[0] - a[0])),
        r = reach(k, a, b, d.left, d.right),
        s = r.map(q => [q[0], q[1] + dy]);
      k.area([r[0], r[1], s[1], s[0]]);
      k.line(r);
      k.line(s);
      if (d.middle)
        k.line(
          r.map(q => [q[0], q[1] + dy / 2]),
          { width: 1, dash: 1 },
        );
    },
  },
  regression: {
    name: 'Regression trend',
    n: 2,
    ic: 'M4 14L20 6M4 19l16-8M4 9l16-8',
    set: ['width', 'dash', 'right', 'dev', 'fill', 'alpha'],
    def: { ...LINE, ...FILL, dev: 2 },
    draw(k) {
      const [a, b] = k.d.pts,
        i = Math.max(0, Math.floor(barAt(Math.min(a.t, b.t)))),
        j = Math.min(chart.bars.length - 1, Math.floor(barAt(Math.max(a.t, b.t)))),
        n = j - i + 1;
      if (n < 3) return k.line(k.p, { dash: 2 });
      let sx = 0,
        sy = 0,
        xy = 0,
        xx = 0,
        yy = 0;
      for (let q = 0; q < n; q++) {
        const c = chart.bars[i + q].c;
        sx += q;
        sy += c;
        xy += q * c;
        xx += q * q;
      }
      const m = (n * xy - sx * sy) / (n * xx - sx * sx),
        c0 = (sy - m * sx) / n;
      for (let q = 0; q < n; q++) yy += (chart.bars[i + q].c - c0 - m * q) ** 2;
      const dev = Math.sqrt(yy / n) * k.d.dev,
        X = q => k.v.X(chart.bars[i + q].t + 0.5),
        at = o => {
          const r = [
            [X(0), k.v.Y(c0 + o)],
            [X(n - 1), k.v.Y(c0 + m * (n - 1) + o)],
          ];
          return reach(k, r[0], r[1], false, k.d.right);
        };
      const u = at(dev),
        l = at(-dev);
      k.area([u[0], u[1], l[1], l[0]]);
      k.line(u);
      k.line(l);
      k.line(at(0), { dash: 1 });
    },
  },
  flat: {
    name: 'Flat top or bottom',
    n: 3,
    ic: ['M5.5 6h13M5.5 18.500l13-5', 4, 6, 20, 6, 4, 19],
    set: ['width', 'dash', 'fill', 'alpha'],
    def: { ...LINE, ...FILL },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const s = [
        [a[0], c[1]],
        [b[0], c[1]],
      ];
      k.area([a, b, s[1], s[0]]);
      k.line([a, b]);
      k.line(s);
    },
  },
  disjoint: {
    name: 'Disjoint channel',
    n: 3,
    ic: ['M5.5 9.500L19 5M5.5 14.500L19 19', 4, 10, 20, 4.6, 4, 14],
    set: ['width', 'dash', 'fill', 'alpha'],
    def: { ...LINE, ...FILL },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const s = [
        [a[0], c[1] + (b[1] - a[1])],
        [b[0], c[1]],
      ];
      k.area([a, b, s[1], s[0]]);
      k.line([a, b]);
      k.line(s);
    },
  },
  pitchfork: {
    name: 'Pitchfork',
    n: 3,
    ic: ['M5 19L20 4M9 7l5-4M9 7l8 8M17 15l5-5M9 7M13 11', 4, 20],
    set: ['width', 'levels', 'alpha'],
    def: { width: 2, alpha: 0.08, levels: FORKS },
    draw: fork('plain'),
  },
  schiff: {
    name: 'Schiff pitchfork',
    n: 3,
    ic: ['M5 14L20 4M8 6l5-3M8 6l8 9M16 15l5-3.300M5 20v-3', 5, 14],
    set: ['width', 'levels', 'alpha'],
    def: { width: 2, alpha: 0.08, levels: FORKS },
    draw: fork('schiff'),
  },
  schiff2: {
    name: 'Modified Schiff pitchfork',
    n: 3,
    ic: ['M7 14L20 5M8 6l5-3M8 6l8 9M16 15l5-3.300M4 20l1.5-3', 7, 14],
    set: ['width', 'levels', 'alpha'],
    def: { width: 2, alpha: 0.08, levels: FORKS },
    draw: fork('mod'),
  },
  inside: {
    name: 'Inside pitchfork',
    n: 3,
    ic: ['M12 10.500L20 5M8 6l5-3M8 6l8 9M16 15l5-3.300M4 20l8-9.5', 12, 10.5],
    set: ['width', 'levels', 'alpha'],
    def: { width: 2, alpha: 0.08, levels: FORKS },
    draw: fork('inside'),
  },

  fib: {
    name: 'Fib retracement',
    key: 'F',
    n: 2,
    ic: ['M4 5h16M4 9.500h16M4 14h16M4 19h16M6 19L18 5', 5, 19, 19, 5],
    set: ['width', 'levels', 'prices', 'left', 'right', 'flip', 'alpha'],
    def: { width: 1, alpha: 0.08, levels: FIBS, prices: true },
    draw(k) {
      const [a, b] = k.p,
        p = k.d.pts;
      k.line([a, b], { width: 1, dash: 2, color: palette.dim });
      rungs(k, Math.min(a[0], b[0]), Math.max(a[0], b[0]), v =>
        k.d.flip ? p[0].p + (p[1].p - p[0].p) * v : p[1].p + (p[0].p - p[1].p) * v,
      );
    },
  },
  fibext: {
    name: 'Trend-based fib extension',
    n: 3,
    ic: 'M4 5h11M4 10h11M4 15h11M4 20h11M10 18l5-8 5 6',
    set: ['width', 'levels', 'prices', 'left', 'right', 'alpha'],
    def: { width: 1, alpha: 0.08, levels: FIBS, prices: true },
    draw(k) {
      const [a, b, c] = k.p,
        p = k.d.pts;
      k.line(k.p, { width: 1, dash: 2, color: palette.dim });
      if (c) rungs(k, c[0], c[0] + Math.max(60, Math.abs(b[0] - a[0])), v => p[2].p + (p[1].p - p[0].p) * v);
    },
  },
  fibchannel: {
    name: 'Fib channel',
    n: 3,
    ic: 'M4 12l14-8M4 16l16-9M4 19l16-9M6 21.500l14-8',
    set: ['width', 'levels', 'left', 'right', 'alpha'],
    def: { width: 1, alpha: 0.08, levels: FIBS },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const dy = b[0] === a[0] ? 0 : c[1] - (a[1] + ((b[1] - a[1]) * (c[0] - a[0])) / (b[0] - a[0]));
      let was = null;
      for (const [v, col] of levelsOn(k.d)) {
        const r = reach(k, [a[0], a[1] + dy * v], [b[0], b[1] + dy * v], k.d.left, k.d.right);
        if (was && k.d.alpha) k.area([was[0], was[1], r[1], r[0]], k.d.alpha, col, true);
        k.line(r, { color: col });
        k.say(named(v), r[0][0] - 5, r[0][1], { align: 'right', color: col, size: 11 });
        was = r;
      }
    },
  },
  fibtime: {
    name: 'Fib time zone',
    n: 2,
    ic: 'M4 4v16M7 4v16M11 4v16M18 4v16',
    set: ['width', 'dash', 'levels', 'label'],
    def: { width: 1, dash: 0, levels: ZONES_OF_TIME, label: true },
    draw(k) {
      const [a, b] = k.p,
        w = b[0] - a[0];
      k.line([a, b], { width: 1, dash: 2 });
      uprights(k, v => a[0] + w * v);
    },
  },
  fibfan: {
    name: 'Fib speed resistance fan',
    n: 2,
    ic: 'M4 20L20 4M4 20l16-9M4 20L13 4M4 20h16V4',
    set: ['width', 'levels', 'grid', 'alpha'],
    def: { width: 1, alpha: 0.06, grid: true, levels: FANS },
    draw(k) {
      const [a, b] = k.p,
        d = sub2(b, a);
      for (const [v, col] of levelsOn(k.d)) {
        const p = [b[0], a[1] + d[1] * v],
          q = [a[0] + d[0] * v, b[1]];
        if (k.d.grid) {
          k.line([[a[0], p[1]], p], { width: 1, soft: true });
          k.line([[q[0], a[1]], q], { width: 1, soft: true });
        }
        k.line(reach(k, a, p, false, true), { color: col });
        if (v !== 1) k.line(reach(k, a, q, false, true), { color: col });
        k.say(named(v), p[0] + 5, p[1], { align: 'left', color: col, size: 11 });
        k.say(named(v), q[0], q[1] + (d[1] < 0 ? -9 : 9), { color: col, size: 11 });
      }
    },
  },
  fibtime3: {
    name: 'Trend-based fib time',
    n: 3,
    ic: 'M12 4v16M15.5 4v16M21 4v16M3 17l3.5-7 3.5 5',
    set: ['width', 'dash', 'levels', 'label'],
    def: { width: 1, dash: 0, levels: FIBS, label: true },
    draw(k) {
      const [a, b, c] = k.p;
      k.line(k.p, { width: 1, dash: 2 });
      if (c) uprights(k, v => c[0] + (b[0] - a[0]) * v);
    },
  },
  fibcircles: {
    name: 'Fib circles',
    n: 2,
    ic: ['M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', 12, 12],
    set: ['width', 'levels', 'alpha'],
    def: { width: 1, alpha: 0.04, levels: RINGS },
    draw(k) {
      const [a, b] = k.p,
        r = Math.SQRT2;
      k.line([a, b], { width: 1, dash: 2 });
      for (const [v, col] of levelsOn(k.d)) {
        const c = round2(a, Math.abs(b[0] - a[0]) * v * r, Math.abs(b[1] - a[1]) * v * r);
        if (k.d.alpha) k.area(c, k.d.alpha, col, true);
        k.line(c, { color: col });
        k.say(named(v), a[0], a[1] + Math.abs(b[1] - a[1]) * v * r + 9, { color: col, size: 11 });
      }
    },
  },
  fibspiral: {
    name: 'Fib spiral',
    n: 2,
    ic: 'M12.5 12.500a1.5 1.5 0 0 1 2.5 1 3 3 0 0 1-3.5 2.500A4.5 4.5 0 0 1 8 11a6 6 0 0 1 7-5 7.5 7.5 0 0 1 5.5 9M12 20.500c-5 0-8.5-3.5-8.5-8.5',
    set: ['width', 'dash', 'flip'],
    def: LINE,
    draw(k) {
      const [a, b] = k.p,
        d = sub2(b, a),
        r = len2(d),
        t0 = Math.atan2(d[1], d[0]),
        g = Math.log((1 + Math.sqrt(5)) / 2) / (Math.PI / 2),
        s = k.d.flip ? -1 : 1,
        pts = [];
      for (let t = -14; t <= 11; t += 0.12) {
        const q = r * Math.exp(g * t);
        pts.push([a[0] + Math.cos(t0 + s * t) * q, a[1] + Math.sin(t0 + s * t) * q]);
      }
      k.line([a, b], { width: 1, dash: 2 });
      k.line(pts);
    },
  },
  fibarcs: {
    name: 'Fib speed resistance arcs',
    n: 2,
    ic: ['M4 19a8 8 0 0 1 16 0M8 19a4 4 0 0 1 8 0M12 19L18 5', 12, 19],
    set: ['width', 'levels', 'alpha'],
    def: { width: 1, alpha: 0.05, levels: RINGS },
    draw(k) {
      const [a, b] = k.p,
        r = len2(sub2(b, a)),
        up = b[1] < a[1];
      k.line([a, b], { width: 1, dash: 2 });
      for (const [v, col] of levelsOn(k.d)) {
        const c = round2(a, r * v, r * v, up ? Math.PI : 0, up ? Math.PI * 2 : Math.PI, 36);
        if (k.d.alpha) k.area(c, k.d.alpha, col, true);
        k.line(c, { color: col });
        k.say(named(v), a[0], a[1] + (up ? -1 : 1) * r * v + (up ? -9 : 9), { color: col, size: 11 });
      }
    },
  },
  fibwedge: {
    name: 'Fib wedge',
    n: 3,
    ic: ['M4 20L17 4M4 20h17M9 13.500a8 8 0 0 1 3 6.500M13 9a14 14 0 0 1 5 11', 4, 20],
    set: ['width', 'levels', 'alpha'],
    def: { width: 1, alpha: 0.06, levels: RINGS },
    draw(k) {
      const [a, b, c] = k.p;
      k.line([a, b]);
      if (!c) return;
      const r = len2(sub2(b, a)),
        t0 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let t1 = Math.atan2(c[1] - a[1], c[0] - a[0]);
      while (t1 - t0 > Math.PI) t1 -= Math.PI * 2;
      while (t1 - t0 < -Math.PI) t1 += Math.PI * 2;
      k.line([a, [a[0] + Math.cos(t1) * r, a[1] + Math.sin(t1) * r]]);
      for (const [v, col] of levelsOn(k.d)) {
        const q = round2(a, r * v, r * v, t0, t1, 24);
        if (k.d.alpha) k.area([a, ...q], k.d.alpha, col, true);
        k.line(q, { color: col });
        k.say(named(v), q[0][0], q[0][1] - 9, { color: col, size: 11 });
      }
    },
  },
  pitchfan: {
    name: 'Pitchfan',
    n: 3,
    ic: ['M4 19L20 3M4 19l17-9M4 19h17M4 19L12 3', 4, 19],
    set: ['width', 'levels', 'alpha'],
    def: { width: 1, alpha: 0.06, levels: FORKS.map(l => [l[0], l[1], l[0] <= 1]) },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const m = mid2(b, c),
        h = sub2(c, m);
      k.line([b, c]);
      k.line(reach(k, a, m, false, true), { color: k.d.color });
      let was = null;
      for (const [v, col] of levelsOn(k.d)) {
        const now = [1, -1].map(s => reach(k, a, add2(m, h, v * s), false, true));
        if (k.d.alpha)
          now.forEach((r, i) =>
            k.area([a, r[1], (was ? was[i] : reach(k, a, m, false, true))[1]], k.d.alpha, col, true),
          );
        now.forEach(r => k.line(r, { color: col }));
        was = now;
      }
    },
  },
  gannbox: {
    name: 'Gann box',
    n: 2,
    ic: 'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16',
    set: ['width', 'fill', 'alpha'],
    def: { width: 1, alpha: 0.06 },
    draw: gannBox(false),
  },
  gannfixed: {
    name: 'Gann square, fixed',
    n: 2,
    ic: 'M4 4h16v16H4zM4 20L20 4M4 12a8 8 0 0 1 8 8M4 4a16 16 0 0 1 16 16',
    set: ['width', 'fan', 'arcs', 'fill', 'alpha'],
    def: { width: 1, alpha: 0.05, fan: true, arcs: true },
    draw: gannBox(true),
  },
  gannsquare: {
    name: 'Gann square',
    n: 2,
    ic: 'M3 6h18v12H3zM3 18L21 6M3 12a9 6 0 0 1 9 6M12 6v12',
    set: ['width', 'fan', 'arcs', 'fill', 'alpha'],
    def: { width: 1, alpha: 0.05, fan: true, arcs: true },
    draw: gannBox(false),
  },
  gannfan: {
    name: 'Gann fan',
    n: 2,
    ic: ['M4 20L20 4M4 20l17-5M4 20l17-10M4 20L10 3M4 20L15 3', 4, 20],
    set: ['width', 'label', 'alpha'],
    def: { width: 1, alpha: 0.05, label: true },
    draw(k) {
      const [a, b] = k.p,
        d = sub2(b, a);
      let was = null;
      [
        [1, 8],
        [1, 4],
        [1, 3],
        [1, 2],
        [1, 1],
        [2, 1],
        [3, 1],
        [4, 1],
        [8, 1],
      ].forEach(([x, y], i) => {
        const to = x <= y ? [a[0] + (d[0] * x) / y, b[1]] : [b[0], a[1] + (d[1] * y) / x],
          r = reach(k, a, to, false, true),
          col = RINGS[i % 7][1];
        if (was && k.d.alpha) k.area([a, was, r[1]], k.d.alpha, col, true);
        k.line(r, { color: x === y ? k.d.color : col, width: x === y ? k.d.width + 1 : k.d.width });
        if (k.d.label)
          k.say(`${x}/${y}`, to[0] + 4, to[1], { align: 'left', color: x === y ? k.d.color : col, size: 11 });
        was = r[1];
      });
    },
  },

  xabcd: {
    name: 'XABCD pattern',
    n: 5,
    ic: 'M4 18L8 6l4 8 4-6 4 11M4 18l8-4 8 5',
    set: ['width', 'fill', 'alpha', 'size'],
    def: { ...LINE, ...FILL },
    draw: waves(
      ['X', 'A', 'B', 'C', 'D'],
      [
        [0, 1, 2],
        [2, 3, 4],
      ],
      harmonic,
    ),
  },
  cypher: {
    name: 'Cypher pattern',
    n: 5,
    ic: 'M4 17L8 8l4 5 5-9 3 14M4 17l8-4 8 5',
    set: ['width', 'fill', 'alpha', 'size'],
    def: { ...LINE, ...FILL },
    draw: waves(
      ['X', 'A', 'B', 'C', 'D'],
      [
        [0, 1, 2],
        [2, 3, 4],
      ],
      k => {
        ratio(k, 0, 2, 0, 1);
        if (k.p[3]) {
          const p = k.d.pts,
            n = Math.abs(p[1].p - p[0].p);
          if (n)
            k.say(named(Math.abs(p[3].p - p[0].p) / n), ...mix2(k.p[1], k.p[3], 0.5), { bg: palette.bg, size: 11 });
          k.line([k.p[1], k.p[3]], { dash: 2, width: 1 });
        }
        if (k.p[4]) {
          const p = k.d.pts,
            n = Math.abs(p[3].p - p[0].p);
          if (n)
            k.say(named(Math.abs(p[3].p - p[4].p) / n), ...mix2(k.p[2], k.p[4], 0.5), { bg: palette.bg, size: 11 });
          k.line([k.p[2], k.p[4]], { dash: 2, width: 1 });
        }
      },
    ),
  },
  headshoulders: {
    name: 'Head and shoulders',
    n: 7,
    ic: 'M3 19l3-8 3 5 3-12 3 12 3-5 3 8M3 16h18',
    set: ['width', 'fill', 'alpha', 'size'],
    def: { ...LINE, ...FILL },
    draw: waves(
      ['', 'Left shoulder', '', 'Head', '', 'Right shoulder', ''],
      [
        [0, 1, 2],
        [2, 3, 4],
        [4, 5, 6],
      ],
      k => {
        if (k.p[4]) k.line(reach(k, k.p[2], k.p[4], !!k.p[6] && true, !!k.p[6]), { width: 1, dash: 1 });
      },
    ),
  },
  abcd: {
    name: 'ABCD pattern',
    n: 4,
    ic: 'M4 18L9 6l5 8 6-10',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['A', 'B', 'C', 'D'], [], k => {
      ratio(k, 0, 2, 0, 1);
      ratio(k, 1, 3, 1, 2);
    }),
  },
  tripattern: {
    name: 'Triangle pattern',
    n: 4,
    ic: 'M4 19L8 5l4 11 4-7M8 5l13 7M4 19l17-7',
    set: ['width', 'fill', 'alpha', 'size'],
    def: { ...LINE, ...FILL },
    draw: waves(['A', 'B', 'C', 'D'], [], k => {
      const [a, b, c, d] = k.p;
      if (!d) return;
      const u = sub2(c, a),
        w = sub2(d, b),
        z = u[0] * w[1] - u[1] * w[0];
      let e = null;
      if (z) {
        const t = ((b[0] - a[0]) * w[1] - (b[1] - a[1]) * w[0]) / z;
        if (t > 0) e = add2(a, u, t);
      }
      if (e && e[0] > d[0]) {
        k.area([a, b, e]);
        k.line([a, e]);
        k.line([b, e]);
      } else {
        k.line([a, c]);
        k.line([b, d]);
      }
    }),
  },
  drives: {
    name: 'Three drives pattern',
    n: 7,
    ic: 'M3 20l3-6 2 3 4-8 2 3 4-9 3 5',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['', '1', 'A', '2', 'B', '3', ''], [], k => {
      ratio(k, 1, 3, 1, 2);
      ratio(k, 3, 5, 3, 4);
    }),
  },
  impulse: {
    name: 'Elliott impulse wave (12345)',
    n: 6,
    ic: 'M3 20l4-7 2 3 5-10 2 5 5-8',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['0', '1', '2', '3', '4', '5']),
  },
  correction: {
    name: 'Elliott correction wave (ABC)',
    n: 4,
    ic: 'M4 5l5 10 4-6 7 11',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['0', 'A', 'B', 'C']),
  },
  wavetriangle: {
    name: 'Elliott triangle wave (ABCDE)',
    n: 6,
    ic: 'M3 6l3.5 13L10 7l3.5 9L17 9l4 5',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['0', 'A', 'B', 'C', 'D', 'E']),
  },
  double: {
    name: 'Elliott double combo wave (WXY)',
    n: 4,
    ic: 'M4 6l5 11 5-9 6 11',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['0', 'W', 'X', 'Y']),
  },
  triple: {
    name: 'Elliott triple combo wave (WXYXZ)',
    n: 6,
    ic: 'M3 5l3.5 11L10 9l3.5 9L17 11l4 9',
    set: ['width', 'size'],
    def: LINE,
    draw: waves(['0', 'W', 'X', 'Y', 'X', 'Z']),
  },
  cyclic: {
    name: 'Cyclic lines',
    n: 2,
    ic: 'M4 4v16M9.3 4v16M14.7 4v16M20 4v16',
    set: ['width', 'dash'],
    def: { width: 1, dash: 0 },
    draw(k) {
      const [a, b] = k.p,
        w = b[0] - a[0];
      k.line([a, b], { width: 1, dash: 2 });
      if (Math.abs(w) > 3)
        for (let x = a[0], n = 0; (x >= 0 && x <= k.W && n < 500) || n < 2; x += w, n++)
          k.line([
            [x, 0],
            [x, k.H],
          ]);
    },
  },
  timecycles: {
    name: 'Time cycles',
    n: 2,
    ic: 'M2.5 17a4.7 4.7 0 0 1 9.5 0 4.7 4.7 0 0 1 9.5 0',
    set: ['width', 'dash', 'alpha'],
    def: { ...LINE, alpha: 0.08 },
    draw(k) {
      const [a, b] = k.p,
        w = Math.abs(b[0] - a[0]);
      if (w < 6) return k.line([a, b]);
      for (let x = Math.min(a[0], b[0]) - Math.ceil(Math.min(a[0], b[0]) / w) * w; x < k.W; x += w) {
        const c = round2([x + w / 2, a[1]], w / 2, w / 2, Math.PI, Math.PI * 2, 30);
        if (k.d.alpha) k.area(c, k.d.alpha, k.d.color, true);
        k.line(c);
      }
    },
  },
  sine: {
    name: 'Sine line',
    n: 2,
    ic: 'M2.5 12c2-9 4.5-9 6.5 0s4.5 9 6.5 0 4-7 6-2',
    set: ['width', 'dash'],
    def: LINE,
    draw(k) {
      const [a, b] = k.p,
        w = b[0] - a[0],
        m = (a[1] + b[1]) / 2,
        h = (a[1] - b[1]) / 2,
        pts = [];
      if (Math.abs(w) < 6) return k.line([a, b]);
      for (let x = 0; x <= k.W; x += 3) pts.push([x, m + h * Math.cos(((x - a[0]) / w) * Math.PI)]);
      k.line(pts);
    },
  },

  long: {
    name: 'Long position',
    n: 1,
    ic: 'M4 4h16v9H4zM4 13v6.500h16V13M12 10.500v-4M10 8.300l2-2 2 2',
    set: ['lots', 'money', 'alpha'],
    plain: true,
    def: { alpha: 0.2, lots: 1, money: true },
    make: d => bracket(d, 1),
    draw: position(1),
  },
  short: {
    name: 'Short position',
    n: 1,
    ic: 'M4 4.500h16V11H4zM4 11v9h16v-9M12 13.500v4M10 15.700l2 2 2-2',
    set: ['lots', 'money', 'alpha'],
    plain: true,
    def: { alpha: 0.2, lots: 1, money: true },
    make: d => bracket(d, -1),
    draw: position(-1),
  },
  forecast: {
    name: 'Position forecast',
    n: 2,
    ic: ['M5 17c3 0 4-10 13-10M15 4l3.5 3-3 3.5', 4, 17],
    set: ['width', 'dash', 'text'],
    def: { ...LINE, dash: 1 },
    draw(k) {
      const [a, b] = k.p,
        p = k.d.pts,
        m = [(a[0] + b[0]) / 2, b[1]],
        c = bend(a, m, b);
      k.line(c);
      k.head(c[c.length - 4], b);
      const from = Math.floor(barAt(p[0].t)) + 1,
        up = p[1].p > p[0].p;
      let got = null;
      for (let i = Math.max(0, from); i < chart.bars.length && chart.bars[i].t <= p[1].t; i++)
        if (up ? chart.bars[i].h >= p[1].p : chart.bars[i].l <= p[1].p) {
          got = chart.bars[i];
          break;
        }
      const over = nowMs() > p[1].t;
      k.say(
        [`${fmt(p[1].p)}   ${aboutPrice(p)}`, aboutTime(p), got ? 'Reached' : over ? 'Not reached' : '', k.d.text]
          .filter(Boolean)
          .join('\n'),
        clamp(b[0] + 12, 4, k.W - 190),
        b[1],
        { bg: got ? palette.tagUp : over ? palette.tagDown : palette.bg, pad: 8, align: 'left' },
      );
    },
  },
  barspattern: {
    name: 'Bars pattern',
    n: 3,
    ic: 'M5 6v10M3 9h4M10 3v11M8 6h4M15 8v11M17 15h-4M20 5v11M22 9h-4',
    set: ['flip', 'soft'],
    def: { soft: 0.6 },
    make: copyBars,
    draw(k) {
      const [a, b, c] = k.p;
      if (!k.d.data) {
        k.area(
          [
            [a[0], 0],
            [b[0], 0],
            [b[0], k.H],
            [a[0], k.H],
          ],
          0.12,
          k.d.color,
          true,
        );
        if (c) k.line([a, c], { dash: 2 });
        return;
      }
      drawCopied(k, k.d.data, k.d.pts[2], k.d.flip ? -1 : 1);
    },
  },
  ghost: {
    name: 'Ghost feed',
    n: 0,
    ic: 'M4 19v-7h3v7zM10 15V8h3v7zM16 11V4h3v7M5.5 12V9M11.5 8V5',
    set: ['soft', 'swing'],
    def: { soft: 0.6, swing: 12 },
    draw(k) {
      k.line(k.p, { width: 1, dash: 2 });
      const p = k.d.pts,
        out = [];
      if (p.length < 2) return;
      let seed = (Math.abs(Math.round(p[0].t / 1000)) % 9973) + 7;
      const rnd = () => (seed = (seed * 7919) % 104729) / 104729;
      let last = p[0].p;
      for (let i = 1; i < p.length; i++) {
        const x0 = barAt(p[i - 1].t),
          n = Math.min(300, Math.max(1, Math.round(barAt(p[i].t) - x0)));
        for (let q = 1; q <= n; q++) {
          const c = p[i - 1].p + ((p[i].p - p[i - 1].p) * q) / n + (q < n ? (rnd() - 0.5) * k.d.swing : 0),
            o = last;
          out.push([o, Math.max(o, c) + (rnd() * k.d.swing) / 2, Math.min(o, c) - (rnd() * k.d.swing) / 2, c]);
          last = c;
        }
      }
      drawCopied(
        k,
        out.map(r => r.map(v => v - p[0].p)),
        p[0],
        1,
        1,
      );
    },
  },
  sector: {
    name: 'Sector',
    n: 3,
    ic: ['M5 19L10 4a16 16 0 0 1 10 9.500z', 5, 19],
    set: ['width', 'fill', 'alpha', 'text'],
    def: { ...LINE, alpha: 0.2 },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const r = len2(sub2(b, a)),
        t0 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let t1 = Math.atan2(c[1] - a[1], c[0] - a[0]);
      while (t1 - t0 > Math.PI) t1 -= Math.PI * 2;
      while (t1 - t0 < -Math.PI) t1 += Math.PI * 2;
      const s = [a, ...round2(a, r, r, t0, t1, 30), a];
      k.area(s);
      k.line(s);
      k.words(mid2(a, s[15]));
    },
  },
  avwap: {
    name: 'Anchored VWAP',
    n: 1,
    ic: ['M6 16c4 0 4-6 8-6s4 3 7 2M6 16c4-4 4-11 8-11s4 2 7 1M6 16c4 3 6 3 8 1s4 1 7 1', 5, 16],
    set: ['width', 'dash', 'label', 'bands', 'bandN', 'dev', 'alpha'],
    def: { width: 2, dash: 0, label: false, bands: false, bandN: 2, dev: 1, alpha: 0.06 },
    draw: anchored,
  },
  range: {
    name: 'Fixed range volume profile',
    n: 2,
    ic: 'M5 3v18M20 3v18M5 6h5M5 9.500h11M5 13h8M5 16.500h4',
    plain: true,
    clear: true,
    draw: ranged,
    parts: [
      ['', ['profLook', 'profVa', 'profBy', 'profCount', 'profRow', 'share', 'profAlpha']],
      [
        'POC and value area',
        [
          ['profPoc', 'POC', 'cPoc', 'profPocW', 'profDash'],
          ['profVah', 'Value area high', 'cVah', 'profVahW', 'profVahD'],
          ['profVal', 'Value area low', 'cVal', 'profValW', 'profValD'],
          'profBox',
          'profTag',
          'profAxis',
          'right',
          'profTouch',
          'profDevPoc',
          'profDevVa',
        ],
      ],
      [
        'Bars',
        [
          'profFace',
          'profSide',
          'profDelta',
          'profNums',
          'profNumOf',
          'sideColor',
          'profLine',
          'profGap',
          'profSoft',
          'profNodes',
        ],
      ],
      ['Only some trades', ['profMin', 'profMax']],
      ['Range', ['profEdge', 'profLive', 'profSum']],
      ['Colors', ['cValue', 'cOut', 'cBuy', 'cSell']],
    ],
    get set() {
      return this.parts.flatMap(p => p[1].flatMap(k => (Array.isArray(k) ? k.filter((_, i) => i !== 1) : k)));
    },
    def: {
      profLook: 'both',
      profFace: 'start',
      profSide: 'left',
      share: 70,
      profDelta: 40,
      profAlpha: 1,
      profBy: 'auto',
      profCount: 60,
      profRow: 0,
      profMin: 0,
      profMax: 0,
      profNums: false,
      profNumOf: 'contracts',
      sideColor: false,
      profLine: true,
      profGap: false,
      profSoft: 0,
      profNodes: false,
      profPoc: true,
      profPocW: 2,
      profVah: true,
      profVahW: 1,
      profVahD: 1,
      profVal: true,
      profValW: 1,
      profValD: 1,
      profVa: 70,
      profBox: false,
      profTag: false,
      profAxis: false,
      profDash: 1,
      right: false,
      profTouch: false,
      profDevPoc: false,
      profDevVa: false,
      profEdge: true,
      profLive: false,
      profSum: false,
      cValue: '',
      cOut: '',
      cPoc: '',
      cVah: '',
      cVal: '',
      cBuy: '',
      cSell: '',
    },
  },
  prices: {
    name: 'Price range',
    n: 2,
    ic: 'M4 4h16M4 20h16M12 7v10M9.5 9.500L12 7l2.5 2.500M9.5 14.500L12 17l2.5-2.5',
    set: ['alpha', 'text'],
    def: { width: 1, alpha: 0.14 },
    draw: measured2(true, false),
  },
  dates: {
    name: 'Date range',
    n: 2,
    ic: 'M4 4v16M20 4v16M7 12h10M9.5 9.500L7 12l2.5 2.500M14.5 9.500L17 12l-2.5 2.5',
    set: ['alpha', 'text'],
    def: { width: 1, alpha: 0.14 },
    draw: measured2(false, true),
  },
  pricedate: {
    name: 'Date and price range',
    n: 2,
    ic: 'M4 4h16v16H4zM12 7v10M7 12h10M10 9l2-2 2 2M15 10l2 2-2 2',
    set: ['alpha', 'text'],
    def: { width: 1, alpha: 0.14 },
    draw: measured2(true, true),
  },

  brush: {
    name: 'Brush',
    n: -1,
    ic: ICONS.brush,
    set: ['width', 'dash'],
    def: { width: 3, dash: 0 },
    draw(k) {
      k.line(smooth(k.p));
    },
  },
  marker: {
    name: 'Highlighter',
    n: -1,
    ic: 'M14.5 4l5.5 5.5-8.5 7.5-5-5zM6.5 12L4 19.500l7.5-2.500M4 21h16',
    set: ['width', 'soft'],
    def: { width: 16, soft: 0.35, color: '#dfb648' },
    draw(k) {
      k.line(smooth(k.p), { soft: k.d.soft });
    },
  },
  arrowmark: {
    name: 'Arrow marker',
    n: 2,
    ic: 'M4 18l9-6.5-2.5-3.500L20 5.500l-2 10L15.5 13z',
    set: ['text', 'size'],
    def: { size: 14 },
    draw(k) {
      const [a, b] = k.p,
        d = sub2(b, a),
        n = len2(d) || 1,
        u = [d[0] / n, d[1] / n],
        s = [-u[1], u[0]],
        h = Math.min(30, n * 0.5),
        w = h * 0.62,
        at = (f, q) => [a[0] + u[0] * f + s[0] * q, a[1] + u[1] * f + s[1] * q];
      k.area(
        [a, at(n - h, w * 0.42), at(n - h * 1.15, w), b, at(n - h * 1.15, -w), at(n - h, -w * 0.42)],
        1,
        k.d.color,
        true,
      );
      if (k.d.text) k.say(k.d.text, a[0], a[1] + (d[1] < 0 ? 14 : -14));
    },
  },
  arrow: {
    name: 'Arrow',
    n: 2,
    ic: 'M5 19L18.5 5.500M10 5h9v9',
    set: ['width', 'dash', 'left', 'right', 'text'],
    def: { ...LINE, arrow: true },
    draw: straight(),
  },
  up: {
    name: 'Arrow mark up',
    n: 1,
    ic: 'M12 4l7 7.500h-4V20H9v-8.500H5z',
    set: ['text', 'size'],
    def: { size: 14, color: '#2fae70' },
    draw: mark(0, -1),
  },
  down: {
    name: 'Arrow mark down',
    n: 1,
    ic: 'M12 20l7-7.500h-4V4H9v8.500H5z',
    set: ['text', 'size'],
    def: { size: 14, color: '#dd4f40' },
    draw: mark(0, 1),
  },
  leftmark: {
    name: 'Arrow mark left',
    n: 1,
    ic: 'M4 12l7.5-7v4H20v6h-8.500v4z',
    set: ['text', 'size'],
    def: { size: 14 },
    draw: mark(-1, 0),
  },
  rightmark: {
    name: 'Arrow mark right',
    n: 1,
    ic: 'M20 12l-7.5-7v4H4v6h8.500v4z',
    set: ['text', 'size'],
    def: { size: 14 },
    draw: mark(1, 0),
  },
  rect: {
    name: 'Rectangle',
    key: 'shift R',
    n: 2,
    ic: ['M6 6h12v12H6z', 6, 18, 18, 6],
    set: ['width', 'dash', 'fill', 'alpha', 'middle', 'right', 'text', 'size'],
    def: { width: 1, dash: 0, alpha: 0.18 },
    draw(k) {
      const [a, b0] = k.p,
        b = k.d.right ? [Math.max(k.W + 5, b0[0]), b0[1]] : b0,
        r = box2(a, b);
      k.area(r);
      k.line([...r, r[0]]);
      if (k.d.middle)
        k.line(
          [
            [a[0], (a[1] + b[1]) / 2],
            [b[0], (a[1] + b[1]) / 2],
          ],
          { width: 1, dash: 1 },
        );
      if (k.d.text)
        k.say(k.d.text, Math.max(Math.min(a[0], b[0]), 0) + 7, Math.min(a[1], b[1]) + 11, { align: 'left' });
    },
  },
  rotated: {
    name: 'Rotated rectangle',
    n: 3,
    ic: 'M4 12l9-8 7 8-9 8z',
    set: ['width', 'dash', 'fill', 'alpha'],
    def: { width: 1, dash: 0, alpha: 0.18 },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const d = sub2(b, a),
        n = len2(d) || 1,
        s = [-d[1] / n, d[0] / n],
        h = (c[0] - a[0]) * s[0] + (c[1] - a[1]) * s[1],
        r = [add2(a, s, h), add2(b, s, h), add2(b, s, -h), add2(a, s, -h)];
      k.area(r);
      k.line([...r, r[0]]);
    },
  },
  path: {
    name: 'Path',
    n: 0,
    ic: 'M4 18l5-9 4 6 6-10M15 4.500h4.500V9',
    set: ['width', 'dash', 'arrow'],
    def: { ...LINE, arrow: true },
    draw(k) {
      k.line(k.p);
      if (k.d.arrow && k.p.length > 1) k.head(k.p[k.p.length - 2], k.p[k.p.length - 1]);
    },
  },
  circle: {
    name: 'Circle',
    n: 2,
    ic: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 20, 12],
    set: ['width', 'dash', 'fill', 'alpha', 'text', 'size'],
    def: { width: 1, dash: 0, alpha: 0.18 },
    draw(k) {
      const [a, b] = k.p,
        r = len2(sub2(b, a)),
        c = round2(a, r, r, 0, Math.PI * 2, 64);
      k.area(c);
      k.line(c);
      k.words(a);
    },
  },
  ellipse: {
    name: 'Ellipse',
    n: 3,
    ic: ['M12 7c5 0 8.5 2 8.5 5s-3.5 5-8.5 5-8.5-2-8.5-5S7 7 12 7z', 3.5, 12, 20.5, 12],
    set: ['width', 'dash', 'fill', 'alpha', 'text', 'size'],
    def: { width: 1, dash: 0, alpha: 0.18 },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const m = mid2(a, b),
        d = sub2(b, a),
        n = len2(d) || 1,
        u = [d[0] / n, d[1] / n],
        s = [-u[1], u[0]],
        h = Math.abs((c[0] - m[0]) * s[0] + (c[1] - m[1]) * s[1]),
        r = round2([0, 0], n / 2, h, 0, Math.PI * 2, 64).map(([x, y]) => [
          m[0] + u[0] * x + s[0] * y,
          m[1] + u[1] * x + s[1] * y,
        ]);
      k.area(r);
      k.line(r);
      k.words(m);
    },
  },
  polyline: {
    name: 'Polyline',
    n: 0,
    ic: ['M5 17L9 6l5 8 5-8', 4.5, 18, 9, 5, 14, 15, 19.5, 5],
    set: ['width', 'dash', 'closed', 'fill', 'alpha'],
    def: { ...LINE, ...FILL, closed: false },
    draw(k) {
      if (k.d.closed && k.p.length > 2) {
        k.area(k.p);
        k.line([...k.p, k.p[0]]);
      } else k.line(k.p);
    },
  },
  triangle: {
    name: 'Triangle',
    n: 3,
    ic: ['M12 5L5 18.500h14z', 12, 5, 5, 18.5, 19, 18.5],
    set: ['width', 'dash', 'fill', 'alpha'],
    def: { width: 1, dash: 0, alpha: 0.18 },
    draw(k) {
      if (k.p.length < 3) return k.line(k.p);
      k.area(k.p);
      k.line([...k.p, k.p[0]]);
    },
  },
  arc: {
    name: 'Arc',
    n: 3,
    ic: ['M4 17C6 4 18 4 20 17', 4, 17.5, 20, 17.5],
    set: ['width', 'dash', 'fill', 'alpha'],
    def: { ...LINE, alpha: 0 },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const q = bend(a, add2(mid2(a, b), sub2(c, mid2(a, b)), 2), b);
      if (k.d.alpha) k.area(q);
      k.line(q);
    },
  },
  curve: {
    name: 'Curve',
    n: 2,
    ic: ['M4.5 18C5 9 10 5 19 5', 4.5, 19, 20, 5],
    set: ['width', 'dash', 'left', 'right', 'arrow'],
    def: LINE,
    make(d) {
      const [a, b] = d.pts;
      if (d.pts.length < 3) d.pts.push({ t: (a.t + b.t) / 2, p: (a.p + b.p) / 2 + Math.abs(b.p - a.p) * 0.35 + 4 });
    },
    draw(k) {
      const [a, b, c] = k.p;
      if (!c) return k.line([a, b]);
      const w = add2(mid2(a, b), sub2(c, mid2(a, b)), 2),
        q = bend(a, w, b);
      k.line(q);
      if (k.d.left) k.line(reach(k, a, q[2], true, false));
      if (k.d.right) k.line(reach(k, q[38], b, false, true));
      if (k.d.arrow) k.head(q[37], b);
    },
  },
  curve2: {
    name: 'Double curve',
    n: 2,
    ic: ['M4 17c4-14 8-10 8-4s4 9 8-6', 4, 18, 20, 6],
    set: ['width', 'dash', 'arrow'],
    def: LINE,
    make(d) {
      const [a, b] = d.pts,
        h = Math.abs(b.p - a.p) * 0.6 + 6;
      if (d.pts.length < 4)
        d.pts.push(
          { t: a.t + (b.t - a.t) / 3, p: a.p + (b.p - a.p) / 3 + h },
          { t: a.t + ((b.t - a.t) * 2) / 3, p: a.p + ((b.p - a.p) * 2) / 3 - h },
        );
    },
    draw(k) {
      const [a, b, c, d] = k.p;
      if (!d) return k.line([a, b]);
      const q = bend(a, c, d, b);
      k.line(q);
      k.quiet([
        [a, c],
        [d, b],
      ]);
      if (k.d.arrow) k.head(q[37], b);
    },
  },

  note: {
    name: 'Text',
    on: 0,
    n: 1,
    ic: ICONS.text,
    set: ['text', 'size', 'bold', 'back'],
    ask: true,
    def: { size: 15, bold: false, back: false },
    draw(k) {
      const [x, y] = k.p[0];
      k.say(k.d.text || 'Text', x, y, {
        align: 'left',
        bg: k.d.back ? palette.bg : null,
        pad: k.d.back ? 7 : 3,
        weight: k.d.bold ? 700 : 400,
      });
    },
  },
  sticky: {
    name: 'Note',
    n: 1,
    ic: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8 8.500h8M8 12h5',
    set: ['text', 'size', 'fill', 'ink'],
    ask: true,
    def: { size: 13, fill: '#3b4248', ink: '#e8ecee' },
    draw(k) {
      const [x, y] = k.p[0];
      k.area(
        [
          [x, y],
          [x - 5, y - 9],
          [x + 5, y - 9],
        ],
        1,
        k.d.color,
        true,
      );
      k.area(round2([x, y - 13], 7, 7, 0, 7, 20), 1, k.d.color, true);
      k.say(k.d.text || 'Note', x, y - 26, { bg: k.d.fill, color: k.d.ink, pad: 9, base: 'above', wrap: 240 });
    },
  },
  pricenote: {
    name: 'Price note',
    on: 1,
    n: 2,
    ic: ['M5 19l6-7M10 5h10v6H10z', 4.5, 19.5],
    set: ['width', 'text', 'size'],
    def: { width: 1, size: 13 },
    draw(k) {
      const [a, b] = k.p;
      k.line([a, b]);
      k.say(`${fmt(k.d.pts[0].p)}${k.d.text ? '\n' + k.d.text : ''}`, b[0], b[1], { bg: k.d.color, pad: 7 });
    },
  },
  pin: {
    name: 'Pin',
    n: 1,
    ic: 'M12 21s-6.5-6.5-6.5-11a6.5 6.5 0 0 1 13 0C18.5 14.5 12 21 12 21zM12 8a2.2 2.2 0 1 0 0 4.400A2.2 2.2 0 0 0 12 8z',
    set: ['text', 'size'],
    ask: true,
    def: { size: 13 },
    draw(k) {
      const [x, y] = k.p[0],
        c = [x, y - 20];
      k.area(
        [
          [x, y],
          [x - 8.5, y - 15],
          [x + 8.5, y - 15],
        ],
        1,
        k.d.color,
        true,
      );
      k.area(round2(c, 10, 10, 0, 7, 24), 1, k.d.color, true);
      k.area(round2(c, 4, 4, 0, 7, 16), 1, palette.bg, true);
      if (k.d.text && (k.on || k.over))
        k.say(k.d.text, x, y - 36, { bg: palette.bg, pad: 8, base: 'above', wrap: 240 });
    },
  },
  table: {
    name: 'Table',
    on: 0,
    n: 1,
    ic: 'M4 5h16v14H4zM4 9.700h16M4 14.300h16M10.5 5v14',
    set: ['table', 'size', 'fill', 'ink'],
    ask: true,
    def: { size: 12, text: 'Plan, Price\nEntry, \nStop, \nTarget, ', fill: '#262b2e', ink: '#dbe1e3' },
    draw(k) {
      const [x, y] = k.p[0],
        rows = (k.d.text || ' ').split('\n').map(r => r.split(',').map(s => s.trim())),
        n = Math.max(...rows.map(r => r.length)),
        h = k.d.size + 11;
      font(k.g, k.d.size);
      const w = Array.from({ length: n }, (_, i) =>
          Math.max(44, ...rows.map(r => k.g.measureText(r[i] || '').width + 18)),
        ),
        W = w.reduce((a, b) => a + b),
        H = h * rows.length;
      k.area(box2([x, y], [x + W, y + H]), 0.95, k.d.fill, true);
      rows.forEach((r, i) => {
        let at = x;
        k.line(
          [
            [x, y + i * h],
            [x + W, y + i * h],
          ],
          { width: 1 },
        );
        w.forEach((q, j) => {
          k.line(
            [
              [at, y + i * h],
              [at, y + (i + 1) * h],
            ],
            { width: 1 },
          );
          if (r[j])
            k.say(r[j], at + 9, y + (i + 0.5) * h, {
              align: 'left',
              color: k.d.ink,
              weight: i ? 400 : 600,
              flat: true,
            });
          at += q;
        });
      });
      k.line(
        [
          [x, y + H],
          [x + W, y + H],
          [x + W, y],
        ],
        { width: 1 },
      );
    },
  },
  callout: {
    name: 'Callout',
    on: 1,
    n: 2,
    ic: 'M4 5h16v10h-8l-4 5v-5H4z',
    set: ['text', 'size', 'fill', 'ink'],
    ask: true,
    plain: true,
    def: { size: 13, fill: '#35608f', ink: '#ffffff' },
    draw: bubble,
  },
  comment: {
    name: 'Comment',
    n: 1,
    ic: 'M12 4.500c5 0 8.5 3 8.5 6.700S17 18 12 18c-1 0-2-.1-2.9-.4L4.5 20l1-4.200c-1.3-1.2-2-2.8-2-4.6 0-3.7 3.5-6.7 8.5-6.700z',
    set: ['text', 'size', 'fill', 'ink'],
    ask: true,
    plain: true,
    def: { size: 13, fill: '#35608f', ink: '#ffffff' },
    draw(k) {
      const [x, y] = k.p[0],
        s = k.d.text || 'Comment',
        o = { bg: k.d.fill, color: k.d.ink, pad: 10, base: 'above', wrap: 240, round: 12 };
      k.area(
        [
          [x, y],
          [x + 2, y - 12],
          [x + 16, y - 12],
        ],
        1,
        k.d.fill,
        true,
      );
      k.say(s, x + 20, y - 9, { ...o, align: 'left', shift: -20 });
    },
  },
  pricelabel: {
    name: 'Price label',
    n: 1,
    ic: 'M4 6h11l5 6-5 6H4zM7.5 12h5',
    set: ['size'],
    def: { size: 13 },
    draw(k) {
      const [x, y] = k.p[0];
      k.area(
        [
          [x, y],
          [x + 8, y - 12],
          [x + 8, y - 5],
        ],
        1,
        k.d.color,
        true,
      );
      k.say(fmt(k.d.pts[0].p), x + 8, y - 15, { bg: k.d.color, pad: 7, align: 'left', weight: 600 });
    },
  },
  signpost: {
    name: 'Signpost',
    on: 0,
    n: 1,
    ic: 'M12 21v-9M5 4h11l3 4-3 4H5z',
    set: ['text', 'size'],
    ask: true,
    def: { size: 13 },
    draw(k) {
      const [x, y] = k.p[0],
        b = chart.bars[Math.floor(barAt(k.d.pts[0].t))];
      k.line(
        [
          [x, y],
          [x, b ? k.v.Y(y < k.v.Y((b.h + b.l) / 2) ? b.h : b.l) : y + 40],
        ],
        { width: 1, dash: 1 },
      );
      k.say(k.d.text || 'Signpost', x, y, { bg: k.d.color, pad: 8 });
    },
  },
  flag: {
    name: 'Flag mark',
    n: 1,
    ic: 'M6 21V4M6 5h12l-3 4 3 4H6',
    set: ['size'],
    def: { size: 14 },
    draw(k) {
      const [x, y] = k.p[0],
        h = k.d.size * 1.7;
      k.line(
        [
          [x, y],
          [x, y - h],
        ],
        { width: 2, dash: 0 },
      );
      k.area(
        [
          [x, y - h],
          [x + h * 0.9, y - h],
          [x + h * 0.65, y - h * 0.72],
          [x + h * 0.9, y - h * 0.44],
          [x, y - h * 0.44],
        ],
        1,
        k.d.color,
        true,
      );
    },
  },
  sign: {
    name: 'Sign',
    on: 0,
    n: 1,
    ic: ICONS.smile,
    set: ['size'],
    plain: true,
    def: { size: 26, text: '👍' },
    draw(k) {
      const [x, y] = k.p[0];
      k.say(k.d.text, x, y, { pad: 3 });
    },
  },
  ruler: {
    name: 'Measure',
    n: 2,
    ic: ICONS.ruler,
    set: [],
    def: { width: 1, alpha: 0.16 },
    draw(k) {
      const [a, b] = k.d.pts,
        up = b.p >= a.p;
      k.d.color = up ? palette.tagUp : palette.tagDown;
      measured2(true, true)(k);
    },
  },
};

for (const [k, t] of Object.entries(TOOL)) {
  t.id = k;
}
