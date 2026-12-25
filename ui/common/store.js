/* Keeps settings: in a file of the program, so that they are there at every start, and in the browser in case it does not answer.
   The program puts what is in the file into the page. A mark in the browser says that the file does not have the newest
   version yet: the page may have been closed while it was being sent. */

import { $ } from './dom.js';

const saved = JSON.parse($('saved').textContent);

const waiting = new Map(); // kind -> what to save next
let sending = null;

/* One at a time, so that an older version never lands on top of a newer one. */
async function send() {
  for (const [kind, text] of waiting) {
    waiting.delete(kind);
    const answer = await fetch('/settings?kind=' + kind, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: text,
    }).catch(() => null);
    if (answer?.ok && !waiting.has(kind)) browser(b => b.removeItem(unsent(kind)));
  }
  sending = null;
}

/* Storage of the browser can be off or full. Then the file is enough. */
function browser(f) {
  try {
    return f(localStorage);
  } catch {
    return null;
  }
}
const unsent = kind => 'tidemark.unsent.' + kind;
const inBrowser = kind => browser(b => JSON.parse(b.getItem('tidemark.' + kind)));

export const store = {
  get(kind, otherwise) {
    const newer = browser(b => b.getItem(unsent(kind))) && inBrowser(kind);
    if (newer) store.set(kind, newer);
    return newer || (saved[kind] ?? inBrowser(kind) ?? otherwise);
  },
  set(kind, value) {
    const text = JSON.stringify(value);
    browser(b => {
      b.setItem('tidemark.' + kind, text);
      b.setItem(unsent(kind), 1);
    });
    waiting.set(kind, text);
    sending ||= send();
  },
};
