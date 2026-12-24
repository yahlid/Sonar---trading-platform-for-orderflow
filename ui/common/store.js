/* Keeps settings: in a file of the program, so that they are there at every start, and in the browser in case it does not answer.
   The program puts what is in the file into the page. */

import { $ } from './dom.js';

const saved = JSON.parse($('saved').textContent);

const waiting = new Map(); // kind -> what to save next
let sending = null;

/* One at a time, so that an older version never lands on top of a newer one. */
async function send() {
  for (const [kind, text] of waiting) {
    waiting.delete(kind);
    await fetch('/settings?kind=' + kind, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: text,
      keepalive: text.length < 60000, // also when the page is being closed; browsers allow this only for small ones
    }).catch(() => {});
  }
  sending = null;
}

function inBrowser(kind) {
  try {
    return JSON.parse(localStorage.getItem('tidemark.' + kind));
  } catch {
    return null;
  }
}

export const store = {
  get: (kind, otherwise) => saved[kind] ?? inBrowser(kind) ?? otherwise,
  set(kind, value) {
    const text = JSON.stringify(value);
    try {
      localStorage.setItem('tidemark.' + kind, text);
    } catch {
      /* storage is off or full: the file is enough */
    }
    waiting.set(kind, text);
    sending ||= send();
  },
};
