/* Updates of the installed program. */

import { toast } from '../alerts/toasts.js';
import { flush } from './saved.js';
import { $, button, make } from '../common/dom.js';
import { DESK, askDesk } from '../common/files.js';
import { openPop, title } from '../common/popup.js';

let update = null;
const askUpdate = what =>
  askDesk('update', JSON.stringify({ what })).then(a => {
    update = a;
    $('updateButton').hidden = !a.new;
    const say = $('updateSay');
    if (say) {
      say.textContent =
        a.error ||
        (a.percent === null ? '' : a.percent < 100 ? `Downloading, ${a.percent}%` : 'Closing to install it…');
      $('updateNow').disabled = a.percent !== null;
    }
    return a;
  });

function updateMenu() {
  const now = button(
    'Update now',
    async () => {
      now.disabled = true;
      flush();
      try {
        for (await askUpdate('get'); update.percent !== null; await askUpdate())
          await new Promise(r => setTimeout(r, 300));
      } catch {
        /* the program has closed to install it */
      }
    },
    { id: 'updateNow', disabled: update.percent !== null },
  );
  return [
    title(`Tidemark ${update.new.version}`),
    make('ul', {}, ...update.new.notes.map(s => make('li', { textContent: s }))),
    now,
    make('small', {
      textContent: `You have ${update.version}. It downloads ${update.new.mb} MB, then Tidemark closes for a moment and opens again. Your journal, recordings and settings stay.`,
    }),
    make('small', { id: 'updateSay', role: 'status', textContent: update.error }),
  ];
}

export function setUpUpdate() {
  $('startButton').hidden = !DESK;
  $('startButton').onclick = () => {
    flush();
    location.href = '/start';
  };
  if (DESK) {
    $('updateButton').onclick = e => openPop(e.currentTarget, updateMenu(), 'menu update');
    const look = () => askUpdate().catch(() => {});
    look().then(() => {
      if (!update) return;
      const had = localStorage.getItem('tidemark.version');
      localStorage.setItem('tidemark.version', update.version);
      if (had && had !== update.version) toast(true, `Updated to ${update.version}`, ...update.here, 20000);
    });
    setTimeout(look, 8000);
    setInterval(look, 60000);
  }
}
