/* The theme, and the style of the heatmap. */

import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { button, make } from '../common/dom.js';
import { active, options, redraw, settings } from '../state.js';
import { LOOKS, THEMES, palette } from '../theme/palettes.js';
import { resetColors, setTheme } from '../theme/theme.js';

/* Choices as buttons, each with a strip of its colors: [name, colors, is it on, what it does]. */
const strips = list =>
  make(
    'div',
    { className: 'looks' },
    ...list.map(([name, colors, on, f]) => {
      const strip = make('span', { className: 'strip' }),
        b = button('', f, { ariaPressed: on });
      for (const c of colors) {
        const i = make('i');
        i.style.background = c;
        strip.append(i);
      }
      b.append(strip, name);
      return b;
    }),
  );

/* ---- the theme ---- */
const textSize = () => {
  const t = settings.theme,
    b = make('input', {
      type: 'range',
      min: 0.9,
      max: 1.25,
      step: 0.05,
      value: t.scale,
      oninput() {
        t.scale = +b.value;
        redraw();
        persist();
      },
    });
  return make('label', { className: 'row field' }, 'Chart text size', b);
};

const themeColors = q => [q.bg, q.text, q.buy, q.sell, q.cool, q.extra];

export const themeRows = () => [
  strips(Object.entries(THEMES).map(([n, q]) => [n, themeColors(q), n === settings.theme.name, () => setTheme(n)])),
  textSize(),
  ...(Object.keys(settings.theme.own).length ? [button('Undo all color changes', resetColors)] : []),
];

/* ---- heatmap styles ---- */
function setLook(k) {
  options.look = k;
  Object.assign(options, LOOKS[k].set);
  persist();
  syncBar(active);
}

function lookColors(l) {
  if (!l.pre) return [palette.heat0, palette.heat1, palette.heat2, palette.heat3];
  if (l.heat) return l.heat.map((_, i) => palette[`${l.pre}_heat${i}`]);
  return [
    ...l.bids.map((_, i) => palette[`${l.pre}_bid${3 - i}`]),
    ...l.asks.map((_, i) => palette[`${l.pre}_ask${i}`]),
  ];
}

export const lookMenu = () => [
  strips(Object.entries(LOOKS).map(([k, l]) => [l.name, lookColors(l), options.look === k, () => setLook(k)])),
];
