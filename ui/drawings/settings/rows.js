/* One row in the settings of a drawing, for every kind of field in fields.js. */

import { drawingHue, fieldOf, setField } from './change.js';
import { field, listBox, numberBox, slideBox, tickBox, ticked } from '../../common/controls.js';
import { button, make } from '../../common/dom.js';
import { FIELD } from '../fields.js';
import { hueButton } from '../../settings/hue.js';

export function fieldRow(d, key, after) {
  if (key === 'levels') return levels(d, () => fieldOf(d, key, after).set(d.levels));
  const [label, kind, ...more] = FIELD[key],
    k = key === 'table' ? 'text' : key,
    of = fieldOf(d, k, after);
  return KINDS[kind](label, of, more, { d, k, key, after });
}

const KINDS = {
  check: (label, { get, set }) => ticked(label, tickBox(!!get(), set)),
  color: (label, _, __, { d, k, key, after }) =>
    make('div', { className: 'row field' }, label, hueButton(drawingHue(d, k, label, key === 'color', after))),
  range: (label, { get, set }, [min, max, step]) => field(label, slideBox(get, set, { min, max, step })),
  number: (label, { get, set }, [min, max, step]) => field(label, numberBox(get, set, { min, max, step })),
  choice: (label, { get, set }, [choices]) => field(label, listBox(get, set, choices)),
  text: (label, { get, set }, _, { key }) =>
    make(
      'label',
      { className: 'words' },
      label,
      make('textarea', {
        value: get() || '',
        rows: key === 'table' ? 5 : 2,
        maxLength: 600,
        spellcheck: false,
        oninput: e => set(e.target.value),
      }),
    ),
};

/* A line that can be switched off, with its color, thickness and kind behind one square. */
export function lineRow(d, [on, name, color, width, dash]) {
  const box = tickBox(!!d[on], v => setField(d, on, v)),
    look = { ...drawingHue(d, color, name), width: fieldOf(d, width), dash: fieldOf(d, dash) };
  return make('div', { className: 'row field' }, make('label', { className: 'tick' }, box, name), hueButton(look));
}

/* The levels of a Fibonacci tool: [level, color, shown]. */
function levels(d, save) {
  const list = make('div', { className: 'levels' }),
    refill = () => {
      save();
      fill();
    };
  const one = (l, i) => {
    const shown = tickBox(
      l[2],
      v => {
        l[2] = v;
        save();
      },
      { ariaLabel: `Show ${l[0]}` },
    );
    const at = make('input', {
      type: 'number',
      step: 'any',
      value: l[0],
      ariaLabel: 'Level',
      onchange() {
        const v = parseFloat(at.value);
        if (!Number.isFinite(v)) return fill();
        l[0] = v;
        l[2] = true;
        refill();
      },
    });
    const color = {
      label: `Color of ${l[0]}`,
      clear: true,
      get: () => l[1],
      set(v) {
        l[1] = v;
        save();
      },
    };
    const remove = () => {
      d.levels.splice(i, 1);
      refill();
    };
    return make('div', {}, shown, at, hueButton(color), button('×', remove, { ariaLabel: `Remove ${l[0]}` }));
  };
  const add = () => {
    d.levels.push([1, d.color, true]);
    refill();
  };
  const fill = () => list.replaceChildren(...d.levels.map(one), button('Add a level', add));
  fill();
  return list;
}
