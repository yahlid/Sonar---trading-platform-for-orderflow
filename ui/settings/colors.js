/* Your colors, and the finished ones. */

import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { $, button, make } from '../common/dom.js';
import { nameForm } from '../common/popup.js';
import { part } from '../common/controls.js';
import { hueButton, repaintHues } from './hue.js';
import { head, hue } from './rows.js';
import { openSettings, renderSettings } from './window.js';
import { active, options, redraw, settings } from '../state.js';
import { LOOKS, MAIN, PARTS, THEMES, palette } from '../theme/palettes.js';
import { applyTheme, cleanTheme, setTheme } from '../theme/theme.js';

/* ---- the theme as a whole ---- */
const copy = t => JSON.parse(JSON.stringify(t));

function wear(theme) {
  if (theme) settings.theme = cleanTheme(theme);
  applyTheme();
  persist();
  renderSettings();
}

/* The program had another name when this theme was made. Saved settings still call it that. */
const THEME_NAMES = { Tidemark: 'Classic' };

function themeRow() {
  const names = [...Object.keys(THEMES), ...Object.keys(settings.themes)],
    list = make(
      'select',
      { onchange: () => setTheme(list.value) },
      ...names.map(n => make('option', { textContent: THEME_NAMES[n] || n, value: n })),
    );
  list.value = settings.theme.name;
  return make('label', { className: 'row field' }, 'Theme', list);
}

/* One of the few colors that all others are made from. */
const mainHue = (key, label) =>
  hueButton({
    label,
    get: () => settings.theme.main[key],
    set(v) {
      settings.theme.main[key] = v;
      applyTheme();
      persist();
      repaintHues();
    },
  });

const swatch = (made, label) => make('div', { className: 'swatch' }, made, label);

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

/* ---- keeping a theme ---- */
function keepTheme(name) {
  const n = THEMES[name] ? (THEME_NAMES[name] || name) + ' (mine)' : name,
    t = settings.theme;
  t.name = n;
  settings.themes[n] = copy(t);
  wear();
}

function undoTheme() {
  const { name } = settings.theme;
  wear(settings.themes[name] || { name, base: name, main: THEMES[name] });
}

function dropTheme() {
  delete settings.themes[settings.theme.name];
  wear({ name: 'Desk', main: THEMES.Desk });
}

export function colorRows() {
  const { name } = settings.theme,
    mine = !!settings.themes[name];
  return [
    themeRow(),
    textSize(),
    head('Main colors'),
    make('p', { textContent: 'Change one and everything that uses it follows.' }),
    make('div', { className: 'paints' }, ...Object.entries(MAIN).map(([k, label]) => swatch(mainHue(k, label), label))),
    head('Every single color'),
    ...Object.entries(PARTS).map(([group, list]) =>
      part(
        'colors',
        group,
        make('div', { className: 'paints' }, ...list.map(([k, label]) => swatch(hue(k, label), label))),
      ),
    ),
    head('Keep it'),
    nameForm('Theme name', mine ? name : '', keepTheme),
    make(
      'div',
      { className: 'group' },
      button('Undo all changes', undoTheme),
      ...(mine ? [button('Delete this theme', dropTheme)] : []),
    ),
  ];
}

/* ---- heatmap styles ---- */
function setLook(k) {
  options.look = k;
  Object.assign(options, LOOKS[k].set);
  persist();
  syncBar(active);
}

/* Opens the colors of one heatmap style. */
function showColors(look) {
  const name = 'Heatmap, ' + (look.pre ? look.name : 'my theme colors');
  openSettings('colors');
  for (const d of $('setsBody').querySelectorAll('details'))
    if (d.firstChild.textContent === name) {
      d.open = true;
      d.scrollIntoView({ block: 'start' });
    }
}

export function lookMenu() {
  const everywhere = { bookmap: 'Bookmap colors', atas: 'ATAS colors', deep: 'DeepCharts colors' }[options.look];
  return [
    make(
      'div',
      { className: 'looks' },
      ...Object.entries(LOOKS).map(([k, l]) => {
        const bar = make(
          'span',
          { className: 'strip' },
          ...(l.pre
            ? l.heat
              ? l.heat.map((_, i) => palette[`${l.pre}_heat${i}`])
              : [
                  ...l.bids.map((_, i) => palette[`${l.pre}_bid${3 - i}`]),
                  ...l.asks.map((_, i) => palette[`${l.pre}_ask${i}`]),
                ]
            : [palette.heat0, palette.heat1, palette.heat2, palette.heat3]
          ).map(c => {
            const i = make('i');
            i.style.background = c;
            return i;
          }),
        );
        const b = button('', () => setLook(k), { ariaPressed: options.look === k });
        b.append(bar, l.name);
        return b;
      }),
    ),
    button('Change these colors…', () => showColors(LOOKS[options.look]), { className: 'wide' }),
    ...(everywhere
      ? [button('Use these colors in the whole app', () => setTheme(everywhere), { className: 'wide' })]
      : []),
  ];
}

export function setUpColors() {
  $('lookButton').onclick = () => openSettings('colors');
}
