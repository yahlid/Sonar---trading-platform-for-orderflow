/* Small helpers for drawing on a canvas. */

import { offLine } from './math.js';
import { chart, settings } from '../state.js';
import { palette } from '../theme/palettes.js';

const FONT = '"Plex Condensed","Segoe UI",system-ui,sans-serif';
export function fit(cv) {
  const r = cv.getBoundingClientRect(),
    d = devicePixelRatio || 1,
    w = Math.round(r.width * d),
    h = Math.round(r.height * d);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const g = cv.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  g.textBaseline = 'middle';
  return [g, r.width, r.height];
}

export const font = (g, px, w = 400) => (g.font = `${w} ${px * settings.theme.scale}px ${FONT}`);

export function rect(g, color, a, x, y, w, h) {
  g.globalAlpha = a;
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
  g.globalAlpha = 1;
}

export function text(g, s, x, y, color = palette.text, align = 'left') {
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(s, x, y);
}

export function seg(g, color, pts, width = 1, dash = []) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.setLineDash([]);
  g.lineWidth = 1;
}

/* Lines you can choose the look of: solid, dashed or dotted, in any thickness. */
const PATTERN = [[], [5, 4], [1.5, 3.5]];

export const styled = (g, color, pts, w = 1, d = 0) =>
  seg(
    g,
    color,
    pts,
    w,
    PATTERN[d].map(n => n * Math.max(1, w * 0.7)),
  );

export function clip(g, x, y, w, h, f) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  f();
  g.restore();
}

/* What a double-click can open. Every tool says, while it is drawn, where it is.
   rank 0: marks, 1: lines, 2: the profile, 3: candles and footprint, 4: zones, 5: the heat, 6: charts below. A small thing always wins from a large one. */
export const spot = (id, rank, hit) => chart.spots.push({ id, rank, hit });

export const boxed = (b, x, y, m = 0) => x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;

export const onPath = (pts, x, y, m = 5) => pts.some((q, i) => i && offLine(pts[i - 1], q, x, y) < m);

/* What belongs to a price can lie lower than the chart ends. It is not drawn there, so the panes below count only their own. */
export function spotAt(x, y) {
  const pane = chart.panes.find(p => y >= p.y && y < p.y + p.h),
    here = chart.spots.filter(s => (!pane || s.id === pane.id) && s.hit(x, y));
  return here.sort((a, b) => a.rank - b.rank)[0];
}

/* ---- shared overlays ---- */
/* Bubbles first; the numbers are returned as a function, so that they can be written on top of everything else. */
export const figure = {
  circle: (g, x, y, r) => g.arc(x, y, r, 0, 7),
  square: (g, x, y, r) => g.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8),
  diamond: (g, x, y, r) => {
    g.moveTo(x, y - r * 1.2);
    g.lineTo(x + r * 1.2, y);
    g.lineTo(x, y + r * 1.2);
    g.lineTo(x - r * 1.2, y);
    g.closePath();
  },
};

export const upright = (g, xs, h, color, w, d) => {
  for (const x of xs)
    styled(
      g,
      color,
      [
        [Math.round(x) + 0.5, 0],
        [Math.round(x) + 0.5, h],
      ],
      w,
      d,
    );
};
