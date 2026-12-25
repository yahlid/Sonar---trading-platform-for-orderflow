/* Mixing a color of your own: strength and brightness in the square, the color itself in the strip, or its code. */

import { fromHsv, toHsv } from '../common/colors.js';
import { button, make } from '../common/dom.js';
import { clamp } from '../common/math.js';

const STEPS = { ArrowLeft: [1, -0.02], ArrowRight: [1, 0.02], ArrowUp: [2, 0.02], ArrowDown: [2, -0.02] };

/* mixing.hsv is changed in place. put gets every new color, cancel and keep end it. Returns what is in the window. */
export function mixer(mixing, { put, cancel, keep }) {
  const dot = make('i'),
    square = make(
      'div',
      { className: 'field2', tabIndex: 0, ariaLabel: 'Strength and brightness', role: 'slider' },
      dot,
    ),
    strip = make('input', {
      type: 'range',
      min: 0,
      max: 359,
      className: 'rainbow',
      ariaLabel: 'Color',
      value: mixing.hsv[0],
    }),
    code = make('input', { maxLength: 7, ariaLabel: 'Color code', spellcheck: false });

  const show = typed => {
    const [h, s, v] = mixing.hsv,
      color = fromHsv(h, s, v);
    square.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${fromHsv(h, 1, 1)})`;
    dot.style.left = s * 100 + '%';
    dot.style.top = (1 - v) * 100 + '%';
    dot.style.background = color;
    if (!typed) code.value = color;
    put(color);
  };
  const pickAt = e => {
    const r = square.getBoundingClientRect();
    mixing.hsv[1] = clamp((e.clientX - r.left) / r.width, 0, 1);
    mixing.hsv[2] = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
    show();
  };

  square.onpointerdown = e => {
    square.setPointerCapture(e.pointerId);
    pickAt(e);
    square.onpointermove = pickAt;
  };
  square.onpointerup = square.onpointercancel = () => {
    square.onpointermove = null;
  };
  square.onkeydown = e => {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const [part, by] = step;
    mixing.hsv[part] = clamp(mixing.hsv[part] + by, 0, 1);
    show();
  };
  strip.oninput = () => {
    mixing.hsv[0] = +strip.value;
    show();
  };
  code.oninput = () => {
    const c = code.value.trim().replace(/^#?/, '#'),
      good = /^#[0-9a-f]{6}$/i.test(c);
    code.setAttribute('aria-invalid', !good);
    if (!good) return;
    mixing.hsv = toHsv(c);
    strip.value = mixing.hsv[0];
    show(true);
  };

  show();
  const buttons = [button('Cancel', cancel), button('Add', keep, { className: 'main' })];
  return [square, strip, code, make('div', { className: 'group two' }, ...buttons)];
}
