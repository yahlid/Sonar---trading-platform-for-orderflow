/* Saving files, inside the installed program or in a browser. */

import { toast } from '../alerts/toasts.js';
import { make } from './dom.js';

export const DESK = 'desktop' in document.documentElement.dataset; // inside the installed program, not in a browser

export const askDesk = (what, body) =>
  fetch(`/program/${what}`, {
    method: 'POST',
    headers: { 'Content-Type': typeof body === 'string' ? 'application/json' : 'application/octet-stream' },
    body,
  }).then(async r => {
    const a = await r.json();
    if (!r.ok) throw Error(a.error);
    return a;
  });

export function download(name, blob) {
  if (DESK)
    return askDesk(`save?name=${encodeURIComponent(name)}`, blob).then(
      a => toast(true, 'Saved', `${a.name}, in your Downloads folder`),
      e => toast(false, 'Not saved', e.message || 'The app is not running.'),
    );
  const a = make('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
