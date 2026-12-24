/* The fields that settings are made of: lists, ticks, numbers, sliders and colors. */

import { persist } from '../app/saved.js';
import { resetView } from '../app/toolbar.js';
import { button, make } from './dom.js';
import { rebuild } from '../market/bars.js';
import { LEAST, MOST } from '../options.js';
import { chart, charts, options, redraw, settings } from '../state.js';
import { LOOKS, palette } from '../theme/palettes.js';
import { applyTheme, skin } from '../theme/theme.js';

/* ---- one setting ---- */
export const pick = (label, get, set, opts) => {
  const b = make('select', {
    onchange() {
      set(b.value);
      persist();
      redraw();
    },
  });
  for (const [v, t] of opts) b.append(make('option', { value: v, textContent: t }));
  b.value = get();
  return make('label', { className: 'row field' }, label, b);
};

export const bare = row => {
  const b = row.lastElementChild;
  b.ariaLabel = b.title = row.firstChild.textContent;
  return b;
}; // the control without its label in front

export const check = (key, label, hint, redo) => {
  const b = make('input', {
    type: 'checkbox',
    checked: options[key],
    onchange() {
      options[key] = b.checked;
      persist();
      redo ? rebuild() : (chart.dirty = true);
      if (key === 'tpoSplit') resetView();
    },
  });
  return make('label', { className: 'row', title: hint || '' }, b, label);
};

export const number = (label, get, set, min, step = 1, max = 1e6) => {
  const b = make('input', {
    type: 'number',
    min,
    max,
    step,
    value: get(),
    onchange() {
      const v = +b.value;
      if (b.value !== '' && Number.isFinite(v) && v >= min && v <= max) {
        set(v);
        persist();
        rebuild();
      }
      b.value = get();
    },
  });
  return make('label', { className: 'row field' }, label, b);
};

export const choice = (label, key, opts, after) =>
  pick(
    label,
    () => options[key],
    v => {
      options[key] = v;
      after?.();
    },
    opts,
  );

export const slider = (label, key, min, max, step, after) => {
  const b = make('input', {
    type: 'range',
    min,
    max,
    step,
    value: options[key],
    oninput() {
      options[key] = +b.value;
      after?.();
      persist();
      chart.dirty = true;
    },
  });
  return make('label', { className: 'row field' }, label, b);
};

/* The same for a setting that has its smallest and largest value in core.js. */
export const num = (key, label, step = 1) =>
  number(
    label,
    () => options[key],
    v => (options[key] = step % 1 ? v : Math.round(v)),
    LEAST[key] ?? 0,
    step,
    MOST[key] ?? 1e6,
  );

export const range = (key, label, step) => slider(label, key, LEAST[key], MOST[key], step);

const LINES = [
  [0, 'Solid'],
  [1, 'Dashed'],
  [2, 'Dotted'],
];
export const dashes = (key, label) =>
  pick(
    label,
    () => options[key],
    v => {
      options[key] = +v;
    },
    LINES,
  );

export const SIDES = [
  ['both', 'Both'],
  ['buy', 'Bought'],
  ['sell', 'Sold'],
];
/* Two or more choices side by side, for the ones you change often. */
export const seg3 = (label, key, opts) => {
  const box = make('div', { className: 'seg', role: 'group', ariaLabel: label }),
    fill = () =>
      box.replaceChildren(
        ...opts.map(([v, t]) =>
          button(
            t,
            () => {
              options[key] = v;
              persist();
              chart.dirty = true;
              fill();
            },
            { ariaPressed: options[key] === v },
          ),
        ),
      );
  fill();
  return box;
};

/* The color of something, right next to its other settings. The heatmap styles have colors of their own. */
export function paint(...list) {
  return make(
    'div',
    { className: 'paints' },
    ...list.map(([key, label]) => {
      const pre = options.view === 'flow' && LOOKS[options.look].pre,
        own = pre && `${pre}_${key}` in palette ? `${pre}_${key}` : key,
        b = make('input', {
          type: 'color',
          value: palette[own],
          oninput() {
            settings.theme.own[own] = b.value;
            applyTheme();
            charts.forEach(skin);
            persist();
            redraw();
          },
        });
      return make('label', { className: 'swatch' }, b, label);
    }),
  );
}
