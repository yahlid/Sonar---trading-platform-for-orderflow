/* Brushes, arrows and shapes. What stands in a tool is explained in ../tools.js. */

import { ICONS } from '../../common/icons.js';
import { FILL, LINE, add2, bend, box2, len2, mid2, reach, round2, smooth, straight, sub2 } from '../geometry.js';
import { mark } from '../parts.js';

export const shapes = {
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
};
