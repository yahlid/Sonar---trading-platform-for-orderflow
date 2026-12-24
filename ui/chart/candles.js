/* One bar in the shape you chose. */

import { options } from '../state.js';
import { palette } from '../theme/palettes.js';

/* cx: its middle, cw: its width, prev: the bar before it */
export function drawCandle(g, b, cx, cw, Y, prev) {
  if (options.style === 'line') return;
  const up = options.colorBy === 'delta' && b.known ? b.d >= 0 : options.byPrev && prev ? b.c >= prev.c : b.c >= b.o,
    k = up ? 'up' : 'down',
    top = Math.min(Y(b.o), Y(b.c)),
    h = Math.max(1.5, Math.abs(Y(b.o) - Y(b.c))),
    hollow = options.style === 'hollow' && b.c >= b.o && cw >= 3,
    open = hollow || !options.bodyOn;
  g.fillStyle = palette[k + 'Wick'];
  if (options.style === 'bars') return openCloseBar(g, b, cx, cw, Y);
  if (options.wickOn) {
    if (open) {
      g.fillRect(cx - 0.5, Y(b.h), 1, Math.max(0, top - Y(b.h)));
      g.fillRect(cx - 0.5, top + h, 1, Math.max(0, Y(b.l) - top - h));
    } else g.fillRect(cx - 0.5, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h)));
  }
  if (!open) {
    g.fillStyle = palette[k + 'Body'];
    g.fillRect(cx - cw / 2, top, cw, h);
  }
  const edge = hollow || (options.edgeOn && (open || palette[k + 'Edge'] !== palette[k + 'Body']));
  if (!edge) return;
  if (cw >= 3) {
    g.strokeStyle = palette[k + 'Edge'];
    g.strokeRect(cx - cw / 2 + 0.5, top + 0.5, Math.max(1, cw - 1), Math.max(1, h - 1));
  } else if (open) {
    g.fillStyle = palette[k + 'Edge'];
    g.fillRect(cx - cw / 2, top, cw, h);
  }
}

/* A line from high to low, with the open at its left and the close at its right. */
function openCloseBar(g, b, cx, cw, Y) {
  const t = Math.max(1, Math.min(2, cw / 5));
  g.fillRect(cx - t / 2, Y(b.h), t, Math.max(1, Y(b.l) - Y(b.h)));
  g.fillRect(cx - cw / 2, Y(b.o) - t / 2, cw / 2, t);
  g.fillRect(cx, Y(b.c) - t / 2, cw / 2, t);
}
