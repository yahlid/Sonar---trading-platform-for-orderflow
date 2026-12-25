/* Forecasts, volume and measuring. What stands in a tool is explained in ../tools.js. */

import { fmt } from '../../common/format.js';
import { clamp } from '../../common/math.js';
import { LINE, bend, len2, mid2, round2, sub2 } from '../geometry.js';
import { aboutPrice, aboutTime, measured2 } from '../measure.js';
import { anchored, bracket, copyBars, drawCopied, position, ranged } from '../parts.js';
import { barAt } from '../../market/bars.js';
import { chart } from '../../state.js';
import { palette } from '../../theme/palettes.js';
import { nowMs } from '../../time/zones.js';

export const forecast = {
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
      ['', ['profMain', 'profOther', 'profVa', 'profBy', 'profCount', 'profRow', 'share', 'profAlpha']],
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
          'profPeaks',
          'sideColor',
          'profLine',
          'profGap',
          'profSoft',
          'profNodes',
        ],
      ],
      ['Only some trades', ['profMin', 'profMax']],
      ['Range', ['profFrame', 'profEdge', 'profLive', 'profSum']],
      ['Colors', ['cValue', 'cOut', 'cPeak', 'cThin', 'cBuy', 'cSell', 'cSecond']],
    ],
    get set() {
      return this.parts.flatMap(p => p[1].flatMap(k => (Array.isArray(k) ? k.filter((_, i) => i !== 1) : k)));
    },
    def: {
      profMain: 'volume',
      profOther: 'delta',
      profPeaks: true,
      profFrame: true,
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
      profPocW: 1,
      profVah: true,
      profVahW: 1,
      profVahD: 0,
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
      cPeak: '',
      cThin: '',
      cSecond: '',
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
};
