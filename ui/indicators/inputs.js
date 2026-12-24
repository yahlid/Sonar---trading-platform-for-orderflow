/* The numbers and colors an indicator of your own asks for. */

import { runIndicator } from './engine.js';
import { persist } from '../app/saved.js';
import { make } from '../common/dom.js';
import { chart } from '../state.js';
import { COLOUR, palette } from '../theme/palettes.js';

export const inputRows = x => [
  ...(x.out?.inputs || []).map(i => numberRow(x, i)),
  ...(x.out?.series || []).map(s => colorRow(x, s)),
];

function numberRow(x, { name, value }) {
  const onchange = e => {
    const v = parseFloat(e.target.value);
    if (!Number.isFinite(v)) return;
    x.values[name] = v;
    persist();
    runIndicator(x);
  };
  return make('label', {}, name + ' ', make('input', { type: 'number', step: 'any', value, onchange }));
}

function colorRow(x, s) {
  const own = x.colors[s.name] || s.color || s.up || palette.accent;
  const oninput = e => {
    x.colors[s.name] = e.target.value;
    persist();
    chart.dirty = true;
  };
  const box = make('input', { type: 'color', value: COLOUR.test(own) ? own : '#8fb4e0', oninput });
  return make('label', { className: 'swatch' }, box, s.name + ' color');
}
