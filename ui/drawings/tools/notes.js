/* Text and notes. What stands in a tool is explained in ../tools.js. */

import { font } from '../../common/canvas.js';
import { fmt } from '../../common/format.js';
import { ICONS } from '../../common/icons.js';
import { box2, round2 } from '../geometry.js';
import { bubble } from '../parts.js';
import { barAt } from '../../market/bars.js';
import { chart } from '../../state.js';
import { palette } from '../../theme/palettes.js';

export const notes = {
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
};
