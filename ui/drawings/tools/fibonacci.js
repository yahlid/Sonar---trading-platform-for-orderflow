/* Fibonacci and Gann. What stands in a tool is explained in ../tools.js. */

import { LINE, add2, len2, mid2, reach, round2, sub2 } from '../geometry.js';
import { named } from '../measure.js';
import { FANS, FIBS, FORKS, RINGS, ZONES_OF_TIME, gannBox, levelsOn, rungs, uprights } from '../parts.js';
import { palette } from '../../theme/palettes.js';

export const fibonacci = {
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
};
