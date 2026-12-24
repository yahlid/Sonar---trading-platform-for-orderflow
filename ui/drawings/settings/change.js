/* Changing the look of one drawing. The last look of a tool is the one its next drawing gets. */

import { FIELD, cleanStyle } from '../fields.js';
import { changed } from '../history.js';
import { TOOL } from '../tools.js';
import { settings } from '../../state.js';
import { palette } from '../../theme/palettes.js';
import { seeThrough } from '../../theme/theme.js';

export function setField(d, k, v) {
  d[k] = v;
  if (k !== 'text') {
    const s = (settings.tools.look[d.type] = cleanStyle(d.type, d));
    if ('text' in s) s.text = TOOL[d.type].def.text || '';
  }
  changed();
}

/* One field with get and set. after: what else has to follow. */
export const fieldOf = (d, k, after) => ({
  get: () => d[k],
  set(v) {
    setField(d, k, v);
    after?.();
  },
});

/* The color of a drawing for the color window. For its line the thickness and the kind of line come with it. */
export function drawingHue(d, k, label, line, after) {
  const own = fieldOf(d, k, after),
    has = q => line && TOOL[d.type].set.includes(q),
    theme = FIELD[k][2];
  return {
    label,
    clear: theme ? seeThrough(theme) : true,
    get: () => d[k] || (theme ? palette[theme] : d.color),
    set: own.set,
    width: has('width') ? fieldOf(d, 'width', after) : null,
    dash: has('dash') ? fieldOf(d, 'dash', after) : null,
    own: () => !!theme && !!d[k],
    undo: () => own.set(''),
  };
}
