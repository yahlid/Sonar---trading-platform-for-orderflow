/* Rows of settings that several topics share. */

import { beep } from '../alerts/sound.js';
import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { make } from '../common/dom.js';
import { check, number, pick } from './fields.js';
import { hueButton, themeHue } from './hue.js';
import { rebuild } from '../market/bars.js';
import { bigSize } from '../market/big-trades.js';
import { market } from '../market/data.js';
import { keyOf, topicsHere } from './topics.js';
import { active, chart, each, options, redraw, settings } from '../state.js';

/* ---- topics that can be switched on and off ---- */
export const isOn = t => {
  const k = keyOf(t);
  return !k ? null : typeof k === 'object' ? k.get() : options[k];
};

export function turn(t, v) {
  const k = keyOf(t);
  if (typeof k === 'object') k.set(v);
  else options[k] = v;
  changed();
}

/* After a setting that changes which other settings there are. */
export function changed() {
  persist();
  redraw();
  syncBar(active);
}

export const topicSwitch = t =>
  make('input', {
    type: 'checkbox',
    className: 'switch',
    checked: isOn(t),
    ariaLabel: t.name,
    onchange(e) {
      turn(t, e.target.checked);
    },
  });

export const indsOn = () => [...topicsHere().filter(t => t.ind && isOn(t)), ...chart.inds.filter(x => x.on)];

/* ---- rows ---- */
export const head = name => make('h4', { textContent: name });

/* A name with one or more controls behind it. */
export const row = (label, ...controls) =>
  make('div', { className: 'row field' }, label, make('span', { className: 'ctl' }, ...controls));

/* The same, for something that can be switched off. */
export const tick = (key, label, ...controls) => {
  const c = check(key, label);
  return make('div', { className: 'row field' }, c, make('span', { className: 'ctl' }, ...controls));
};

/* The control of a row without its name, to put next to another control. */
export const alone = (label, made) => {
  const b = made.lastElementChild;
  b.ariaLabel = label;
  return b;
};

/* One option as something that can be read and set. */
/* One option as something that can be read and set. */
const optionOf = key => ({
  get: () => options[key],
  set(v) {
    options[key] = v;
    persist();
    chart.dirty = true;
  },
});

/* A color of the theme; with the keys of its thickness and style when it is the color of a line. */
export const hue = (key, label, width, dash) =>
  hueButton(themeHue(key, label, { width: width && optionOf(width), dash: dash && optionOf(dash) }));

/* The colors of something, right next to its other settings. */
export const paint = (...list) =>
  make(
    'div',
    { className: 'paints' },
    ...list.map(([key, label]) => make('div', { className: 'swatch' }, hue(key, label), label)),
  );

const SHOWN = [
  ['', 'Hidden'],
  ['tag', 'Label'],
  ['line', 'Line'],
  ['tag line', 'Label and line'],
];

/* Something that can be a label on the price scale, a line across the chart, or both. */
export const shownAs = (label, tag, line) =>
  alone(
    label,
    pick(
      label,
      () => [options[tag] && 'tag', options[line] && 'line'].filter(Boolean).join(' '),
      v => {
        options[tag] = v.includes('tag');
        options[line] = v.includes('line');
      },
      SHOWN,
    ),
  );

export const bigRow = () =>
  number(
    `Smallest size (0 = auto, now ${bigSize()})`,
    () => settings.bigBy[market.root] || 0,
    v => {
      settings.bigBy[market.root] = Math.round(v);
      each(rebuild);
    },
    0,
  );

export const volumeRow = () => {
  const b = make('input', {
    type: 'range',
    min: 0.05,
    max: 1,
    step: 0.05,
    value: settings.alerts.volume,
    oninput() {
      settings.alerts.volume = +b.value;
      persist();
    },
    onchange() {
      beep(true);
    },
  });
  return make('label', { className: 'row field' }, 'Volume', b);
};
