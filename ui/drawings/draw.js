/* Draws the drawings. */

import { drawPrices } from '../alerts/alerts.js';
import { heldAt } from '../chart/crosshair.js';
import { font, seg, styled, text } from '../common/canvas.js';
import { ink } from '../common/colors.js';
import { DASH } from './fields.js';
import { box2 } from './geometry.js';
import { mouse } from './hand.js';
import { drawingList } from './saved.js';
import { TOOL } from './tools.js';
import { drawTrades } from '../journal/draw.js';
import { drawDesk } from '../trading/draw.js';
import { chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';

/* ---- the pen ---- */
function pen(g, d, on, near) {
  const v = chart.geo,
    hit = { d, segs: [], solids: [], areas: [], p: [] },
    k = {
      g,
      d,
      name: TOOL[d.type].name,
      on,
      over: near,
      v,
      W: v.pw,
      H: v.ph,
      hit,
      p: d.pts.map(q => [v.X ? v.X(q.t) : v.pw / 2, v.Y(q.p)]),
    };
  hit.p = k.p;
  const real = pts => pts.length && pts.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1])),
    trace = pts => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    };
  k.line = (pts, o = {}) => {
    if (!real(pts)) return;
    const w = o.width || d.width || 1;
    g.globalAlpha = o.soft === true ? 0.45 : o.soft || 1;
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = o.color || d.color;
    g.lineWidth = w;
    g.setLineDash(DASH[o.dash ?? d.dash ?? 0].map(n => n * Math.max(1, w * 0.6)));
    trace(pts);
    g.stroke();
    g.setLineDash([]);
    g.lineWidth = 1;
    g.lineCap = 'butt';
    g.lineJoin = 'miter';
    g.globalAlpha = 1;
    hit.segs.push([pts, w]);
  };
  k.area = (pts, a = d.alpha ?? 0.14, color = d.fill || d.color, free) => {
    if (!a || !real(pts)) return;
    g.globalAlpha = a;
    g.fillStyle = color;
    trace(pts);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    if (a > 0.9) hit.solids.push(pts);
    else if (!free) hit.areas.push(pts);
  };
  k.solid = (x, y, w, h) => hit.solids.push(box2([x, y], [x + w, y + h]));
  k.head = (a, b, col = d.color, n = 11) => {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]),
      w = Math.max(d.width || 1, 1.5);
    k.line(
      [
        [b[0] - Math.cos(t - 0.5) * n, b[1] - Math.sin(t - 0.5) * n],
        b,
        [b[0] - Math.cos(t + 0.5) * n, b[1] - Math.sin(t + 0.5) * n],
      ],
      { color: col, width: w, dash: 0 },
    );
  };
  k.quiet = pairs => {
    if (on) for (const p of pairs) k.line(p, { width: 1, dash: 2, soft: true });
  };
  k.say = (s, x, y, o = {}) => {
    const size = o.size || d.size || 12;
    font(g, size, o.weight || 400);
    let rows = String(s).split('\n');
    if (o.wrap)
      rows = rows.flatMap(r => {
        const out = [''];
        for (const w of r.split(' ')) {
          const t = out[out.length - 1];
          if (t && g.measureText(t + ' ' + w).width > o.wrap) out.push(w);
          else out[out.length - 1] = t ? t + ' ' + w : w;
        }
        return out;
      });
    const lh = size * settings.theme.scale * 1.36,
      pad = o.pad ?? (o.bg ? 5 : 2),
      w = Math.max(...rows.map(r => g.measureText(r).width)) + pad * 2,
      h = rows.length * lh + (o.bg ? pad : 0),
      align = o.align || 'center',
      bx = (align === 'left' ? x : align === 'right' ? x - w : x - w / 2) + (o.shift || 0),
      by = o.base === 'above' ? y - h : o.base === 'below' ? y : y - h / 2,
      r = { x: bx, y: by, w, h };
    if (o.measure) return r;
    if (o.bg) {
      g.globalAlpha = o.bg === palette.bg ? 0.92 : 1;
      g.fillStyle = o.bg;
      g.beginPath();
      g.roundRect(bx, by, w, h, o.round || 4);
      g.fill();
      g.globalAlpha = 1;
    }
    rows.forEach((q, i) =>
      text(
        g,
        q,
        align === 'center' ? bx + w / 2 : bx + pad,
        by + (h - rows.length * lh) / 2 + (i + 0.5) * lh,
        o.color || (o.bg ? (o.bg === palette.bg ? palette.text : ink(o.bg)) : d.color),
        align === 'center' ? 'center' : 'left',
      ),
    );
    if (!o.flat) hit.solids.push(box2([bx, by], [bx + w, by + h]));
    return r;
  };
  k.words = (at, a, b) => {
    if (!d.text) return;
    const t = a && Math.abs(b[0] - a[0]) > 1 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    k.say(d.text, at[0], at[1] - 9 - Math.min(30, Math.abs(t) * 12), { weight: 600 });
  };
  return k;
}

export function drawDrawings(g) {
  drawPrices(g);
  drawTrades(g);
  chart.hits = [];
  const v = chart.geo,
    own = mouse.draft?.c.s === chart && mouse.draft.d,
    list = [
      ...(settings.tools.hide ? [] : drawingList()),
      ...(mouse.measured && mouse.measured.c.s === chart ? [mouse.measured.d] : []),
    ];
  if (own) list.push(own);
  for (const d of list) {
    const t = TOOL[d.type];
    if (d.hidden || (!v.X && !t.only)) continue;
    const on = d === mouse.picked || d === own,
      near = d === mouse.over,
      k = pen(g, d, on, near);
    g.save();
    try {
      t.draw(k);
    } catch (e) {
      console.warn(d.type, e);
    }
    g.restore();
    chart.hits.push(k.hit);
    if ((on || near) && d !== mouse.measured?.d && (t.n >= 0 || !own))
      for (const [i, [x, y]] of handles(k.hit).entries()) {
        const col = d.locked || settings.tools.lock ? palette.dim : '#4a90e2';
        if (i === t.on) {
          const b = k.hit.solids.at(-1);
          if (b) seg(g, col, [...b, b[0]], 1, [3, 3]);
          continue;
        }
        g.fillStyle = palette.bg;
        g.strokeStyle = col;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(x, y, on ? 5 : 4, 0, 7);
        g.fill();
        g.stroke();
        g.lineWidth = 1;
      }
  }
  if (mouse.draft?.zoom && mouse.draft.c.s === chart) {
    const [a, b] = mouse.draft.zoom;
    g.fillStyle = g.strokeStyle = '#4a90e2';
    g.globalAlpha = 0.18;
    g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    g.globalAlpha = 1;
    g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  }
  drawDesk(g);
}

export const handles = h =>
  TOOL[h.d.type].n < 0
    ? []
    : h.d.type === 'hline'
      ? [[chart.geo.pw / 2, h.p[0][1]]]
      : h.d.type === 'vline'
        ? [[h.p[0][0], chart.geo.ph / 2]]
        : h.d.data
          ? h.p.slice(0, 1)
          : h.p;

/* The same moment and price, shown on the other charts while you point at one. */
export function drawShared(g) {
  if (heldAt !== null && !chart.mouse && chart.geo.X)
    styled(
      g,
      palette.cross,
      [
        [chart.geo.X(heldAt), 0],
        [chart.geo.X(heldAt), chart.geo.ph],
      ],
      options.crossW,
      options.crossD,
    );
  if (!mouse.hover || !settings.sync || mouse.hover.s === chart) return;
  const v = chart.geo,
    y = v.Y(mouse.hover.p),
    x = v.X && mouse.hover.t !== null ? v.X(mouse.hover.t) : null;
  g.globalAlpha = 0.6;
  seg(
    g,
    palette.cross,
    [
      [0, y],
      [v.pw, y],
    ],
    1,
    [3, 3],
  );
  if (x !== null && x >= 0 && x <= v.pw)
    seg(
      g,
      palette.cross,
      [
        [x, 0],
        [x, v.ph],
      ],
      1,
      [3, 3],
    );
  g.globalAlpha = 1;
}
