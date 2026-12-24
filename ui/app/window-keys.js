/* Inside the installed program there is no browser: its menu and its keys would only get in the way. */

import { DESK } from '../common/files.js';

const WITH_CTRL = 'rpfgjuso'.split(''); // reload, print, find, downloads, source, save, open
const ALONE = ['F3', 'F5', 'F7', 'BrowserBack', 'BrowserForward', 'BrowserRefresh'];

const isBrowserKey = e =>
  ALONE.includes(e.key) ||
  ((e.ctrlKey || e.metaKey) && WITH_CTRL.includes(e.key.toLowerCase())) ||
  (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'));

export function setUpWindowKeys() {
  if (!DESK) return;
  addEventListener('contextmenu', e => {
    if (!e.target.closest('input,textarea')) e.preventDefault();
  });
  addEventListener('keydown', e => {
    if (isBrowserKey(e)) e.preventDefault();
  });
}
