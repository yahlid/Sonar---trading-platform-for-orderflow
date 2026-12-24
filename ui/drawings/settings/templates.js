/* Looks of a drawing tool that you saved. */

import { showMini } from './mini.js';
import { toast } from '../../common/toasts.js';
import { persist } from '../../app/saved.js';
import { button, make } from '../../common/dom.js';
import { nameForm } from '../../common/popup.js';
import { cleanStyle, plainStyle } from '../fields.js';
import { changed } from '../history.js';
import { active, settings } from '../../state.js';

/* again: draws the list anew, or closes it. */
export function templateRows(d, again) {
  const saved = (settings.tools.sets[d.type] ||= {});
  const wear = look => {
    const text = d.text; // the words are yours, not part of the look
    Object.assign(d, cleanStyle(d.type, look), { text });
    settings.tools.look[d.type] = cleanStyle(d.type, look);
    changed();
    showMini(active);
  };
  const one = name => {
    const use = () => {
      wear(saved[name]);
      again();
    };
    const remove = () => {
      delete saved[name];
      persist();
      again();
    };
    return make('div', { className: 'pair' }, button(name, use), button('Delete', remove));
  };
  const save = name => {
    saved[name] = { ...cleanStyle(d.type, d) };
    if (!['table', 'sign'].includes(d.type) && 'text' in saved[name]) saved[name].text = '';
    persist();
    toast(true, 'Template saved', name);
    again();
  };
  const reset = () => {
    wear(plainStyle(d.type));
    delete settings.tools.look[d.type];
    persist();
    again();
  };
  return [
    ...Object.keys(saved).map(one),
    nameForm('Save this look as…', '', save),
    button('Back to the standard look', reset, { className: 'wide' }),
  ];
}
