/* Rows of settings that several topics share. */

import { beep } from '../alerts/sound.js';
import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { button, make } from '../common/dom.js';
import { number } from '../common/fields.js';
import { icon } from '../common/icons.js';
import { rebuild } from '../market/bars.js';
import { bigSize } from '../market/big-trades.js';
import { market } from '../market/data.js';
import { keyOf, topicsHere } from './topics.js';
import { active, chart, each, options, redraw, settings } from '../state.js';

/* ---- the topics ---- */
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

export const isOn = t => {
  const k = keyOf(t);
  return !k ? null : typeof k === 'object' ? k.get() : options[k];
};

export function turn(t, v) {
  const k = keyOf(t);
  if (typeof k === 'object') k.set(v);
  else options[k] = v;
  persist();
  redraw();
  syncBar(active);
}

export const indsOn = () => [...topicsHere().filter(t => t.ind && isOn(t)), ...chart.inds.filter(x => x.on)];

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

export function topicRow(t, open, press) {
  const on = isOn(t),
    rows = open ? t.rows() : [],
    b = button('', press, { className: 'name', ariaExpanded: open });
  b.append(icon(t.icon), make('span', { textContent: t.name }), icon('more'));
  const line = make('div', { className: 'line' }, b);
  if (on !== null)
    line.append(
      make('input', {
        type: 'checkbox',
        className: 'switch',
        checked: on,
        ariaLabel: t.name,
        onchange(e) {
          turn(t, e.target.checked);
        },
      }),
    );
  const el = make('div', { className: 'topic' + (open ? ' open' : '') }, line);
  if (open) el.append(make('div', { className: 'inside' }, ...rows, t.help ? make('p', { textContent: t.help }) : ''));
  return el;
}
