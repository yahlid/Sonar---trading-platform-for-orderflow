/* Lines, channels and pitchforks. What stands in a tool is explained in ../tools.js. */

import { fmt } from '../../common/format.js';
import { clamp } from '../../common/math.js';
import { FILL, LINE, reach, round2, slope, straight } from '../geometry.js';
import { aboutPrice, aboutTime, aboutVolume } from '../measure.js';
import { FORKS, fork } from '../parts.js';
import { barAt } from '../../market/bars.js';
import { chart } from '../../state.js';
import { palette } from '../../theme/palettes.js';
import { clock, dayName } from '../../time/zones.js';

export const lines = {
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
};
