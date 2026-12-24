/* Chart patterns, Elliott waves and cycles. What stands in a tool is explained in ../tools.js. */

import { FILL, LINE, add2, mix2, reach, round2, sub2 } from '../geometry.js';
import { named, ratio } from '../measure.js';
import { harmonic, waves } from '../parts.js';
import { palette } from '../../theme/palettes.js';

export const patterns = {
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
};
