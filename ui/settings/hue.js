/* The square that shows a color and opens the color window. */

import { openHue } from './hue-window.js';
import { persist } from '../app/saved.js';
import { button, make } from '../common/dom.js';
import { clamp } from '../common/math.js';
import { settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { applyTheme, seeThrough, themeKey } from '../theme/theme.js';

/* What a square needs to know (m):
   label, get, set   the color
   clear             it can be see-through
   width, dash       {get, set} of its line, when it is the color of one
   own, undo         whether it differs from the theme, and back to it */

/* The square itself. For a line it shows the line next to the color. */
export function hueButton(m) {
  const i = make('i'),
    b = button('', () => openHue(b, m), {
      className: 'hue' + (m.dash || m.width ? ' line' : ''),
      title: m.label,
      ariaLabel: m.label,
      ariaHasPopup: 'dialog',
    }),
    s = m.dash || m.width ? make('b') : null;
  b.append(i, ...(s ? [s] : []));
  b.model = m;
  b.paint = () => {
    const c = m.get();
    i.style.setProperty('--c', c);
    if (s)
      s.style.borderTop = `${m.width ? clamp(Math.round(m.width.get()), 1, 4) : 1}px ${['solid', 'dashed', 'dotted'][m.dash ? m.dash.get() : 0]} ${c}`;
  };
  b.paint();
  return b;
}

export const repaintHues = () => document.querySelectorAll('.hue').forEach(b => b.paint?.());

export function themeHue(key, label, more) {
  const own = themeKey(key),
    after = () => {
      applyTheme();
      persist();
      repaintHues();
    };
  return {
    label,
    get: () => palette[own],
    set(v) {
      settings.theme.own[own] = v;
      after();
    },
    clear: seeThrough(own),
    own: () => own in settings.theme.own,
    undo() {
      delete settings.theme.own[own];
      after();
    },
    ...more,
  };
}
