/* The menu with all alerts. */

import { ALERTS, addPrice, pricesHere, recent } from './alerts.js';
import { beep, setMute } from './sound.js';
import { persist } from '../app/saved.js';
import { field, numberBox, slideBox, tickBox, ticked } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { pick } from '../settings/fields.js';
import { DESK } from '../common/files.js';
import { fmt } from '../common/format.js';
import { closePop, openPop, popFrom } from '../common/popup.js';
import { market } from '../market/data.js';
import { renderSettings } from '../settings/window.js';
import { chart, redraw, settings } from '../state.js';
import { clock } from '../time/zones.js';

const SOUNDS = [
  ['none', 'Off'],
  ['price', 'Price and data only'],
  ['all', 'Every alert'],
];

/* Changes one of the settings of the alerts. */
const put = (key, v) => {
  settings.alerts[key] = v;
  persist();
};

const on = (key, label) =>
  ticked(
    label,
    tickBox(settings.alerts[key], v => put(key, v)),
  );

const num = (label, key, max) => {
  const box = numberBox(
    () => settings.alerts[key],
    v => put(key, v),
    { min: 0, max, whole: true },
  );
  return field(label, box);
};

const group = (name, ...rows) => make('fieldset', {}, make('legend', { textContent: name }), ...rows);

const menu = () => [
  group('Tell me when', ...Object.entries(ALERTS).map(([key, label]) => on(key, label))),
  group(
    'How',
    soundRow(),
    on('show', 'Messages on the screen'),
    volume(),
    ...desktop(),
    num('At least (contracts, 0 = auto)', 'size', 1e6),
    num('Pulled within (ticks of price)', 'near', 1e4),
    num('Same alert again after (s)', 'wait', 3600),
  ),
  group(
    `Prices, ${market.root}`,
    newPrice(),
    ...pricesHere().map(priceRow),
    make('small', { textContent: 'Or right-click a chart. Works for the market that is open, once per level.' }),
  ),
  group(
    'Last alerts',
    ...(recent.length ? recent.slice(0, 6).map(was) : [make('small', { textContent: 'None yet.' })]),
  ),
];

const open = from => openPop(from, menu(), 'sheet half');

/* After a price was added or removed. */
function again() {
  const from = popFrom;
  closePop();
  open(from);
}

/* ---- how ---- */
const soundRow = () =>
  pick(
    'Sound',
    () => (settings.alerts.mute ? 'none' : settings.alerts.sound),
    v => {
      if (v !== 'none') settings.alerts.sound = v;
      setMute(v === 'none');
      renderSettings();
    },
    SOUNDS,
  );

const volume = () =>
  field(
    'Volume',
    slideBox(
      () => settings.alerts.volume,
      v => put('volume', v),
      { min: 0.05, max: 1, step: 0.05, onchange: () => beep(true) },
    ),
  );

/* Notifications of Windows. In a browser it has to be asked first. */
function desktop() {
  const say = make('small', { role: 'status' }),
    set = async wanted => {
      const ok = !wanted || DESK || (await window.Notification?.requestPermission()) === 'granted';
      box.checked = wanted && ok;
      say.textContent = ok ? '' : 'Your browser blocks notifications for this page. Allow them in the address bar.';
      put('desktop', wanted && ok);
    },
    box = tickBox(settings.alerts.desktop, set);
  return [ticked('Desktop notifications', box), say];
}

/* ---- prices ---- */
function newPrice() {
  const price = make('input', {
    type: 'number',
    step: market.tick,
    ariaLabel: 'Price',
    placeholder: chart.last ? fmt(chart.last[1]) : 'Price',
  });
  const onsubmit = e => {
    e.preventDefault();
    const p = Math.round(price.value / market.tick);
    if (!price.value || p <= 0) return;
    addPrice(p);
    again();
  };
  return make('form', { className: 'name', onsubmit }, price, make('button', { textContent: 'Add' }));
}

function priceRow(a) {
  const remove = () => {
    pricesHere().splice(pricesHere().indexOf(a), 1);
    persist();
    redraw();
    again();
  };
  return make('div', { className: 'row field' }, fmt(a.p), button('Remove', remove));
}

const was = r => make('p', { className: 'was', textContent: `${clock(r.t, true)}  ${r.head}. ${r.line}` });

export function setUpMenu() {
  $('alertButton').onclick = e => open(e.currentTarget);
}
