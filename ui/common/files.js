/* Saving files, inside the installed program or in a browser. */

import { toast } from '../alerts/toasts.js';
import { make } from './dom.js';

export const DESK = 'desktop' in document.documentElement.dataset; // inside the installed program, not in a browser

/* Asks the program around this page for something. A file goes as it is, anything else as JSON. */
export const askProgram = (what, body = {}) =>
  fetch(
    `/program/${what}`,
    body instanceof Blob
      ? { method: 'POST', body }
      : { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } },
  ).then(async r => {
    const a = await r.json();
    if (!r.ok) throw Error(a.error);
    return a;
  });

export function download(name, blob) {
  if (DESK)
    return askProgram(`save?name=${encodeURIComponent(name)}`, blob).then(
      a => toast(true, 'Saved', `${a.name}, in your Downloads folder`),
      e => toast(false, 'Not saved', e.message || 'The app is not running.'),
    );
  const a = make('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
