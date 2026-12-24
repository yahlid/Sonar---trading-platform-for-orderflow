/* The controls everything is made of: ticks, numbers, sliders, lists, buttons with an icon, menu lines and folds.
   They only know their value: get gives it, set is told the new one. */

import { button, make } from './dom.js';
import { icon } from './icons.js';
import { item } from './popup.js';

export const tickBox = (checked, set, props) =>
  make('input', { type: 'checkbox', checked, onchange: e => set(e.target.checked), ...props });

export const switchBox = (checked, set, props) => tickBox(checked, set, { className: 'switch', ...props });

/* Only a number between min and max is taken over; after anything else the old one is back. whole: rounded first. */
export function numberBox(get, set, { min = -Infinity, max = Infinity, whole, ...props }) {
  const limits = { ...(min > -Infinity && { min }), ...(max < Infinity && { max }) };
  return make('input', {
    type: 'number',
    ...limits,
    ...props,
    value: get(),
    onchange(e) {
      const typed = e.target.value,
        v = whole ? Math.round(+typed) : +typed;
      if (typed !== '' && v >= min && v <= max) set(v);
      e.target.value = get();
    },
  });
}

export const slideBox = (get, set, props) =>
  make('input', { type: 'range', ...props, value: get(), oninput: e => set(+e.target.value) });

/* choices: [value, words]. set gets the value itself, not the text of it. */
export function listBox(get, set, choices, props) {
  const b = make(
    'select',
    { onchange: () => set(choices.find(([v]) => String(v) === b.value)[0]), ...props },
    ...choices.map(([value, textContent]) => make('option', { value, textContent })),
  );
  b.value = get();
  return b;
}

/* A control with its name in front, or behind it for a tick. */
export const field = (label, control) => make('label', { className: 'row field' }, label, control);
export const ticked = (label, control) => make('label', { className: 'row' }, control, label);

/* A button that is only an icon. */
export const small = (name, label, f, props) => {
  const b = button('', f, { title: label, ariaLabel: label, ...props });
  b.append(icon(name));
  return b;
};

/* A menu line: an icon, words, and the keys that do the same. */
export const line = (name, label, f, keys = '', props) => {
  const b = item('', f, props);
  b.append(
    name ? icon(name) : make('i', { className: 'noicon' }),
    make('span', { textContent: label }),
    make('kbd', { textContent: keys }),
  );
  return b;
};

/* One heading you press to open what is under it. It stays open the next time. */
const unfolded = new Set();

export function part(id, name, ...rows) {
  const key = `${id}/${name}`;
  return make(
    'details',
    {
      open: unfolded.has(key),
      className: 'fold',
      ontoggle: e => (e.target.open ? unfolded.add(key) : unfolded.delete(key)),
    },
    make('summary', { textContent: name }),
    make('div', {}, ...rows),
  );
}
