/* The menu with all alerts. */

import { ALERTS, addPrice, pricesHere, recent } from './alerts.js';
import { beep, setMute } from './sound.js';
import { persist } from '../app/saved.js';
import { $, button, make } from '../common/dom.js';
import { pick } from '../common/fields.js';
import { DESK } from '../common/files.js';
import { fmt } from '../common/format.js';
import { closePop, openPop, popFrom } from '../common/popup.js';
import { market } from '../market/data.js';
import { renderSettings } from '../settings/window.js';
import { chart, redraw, settings } from '../state.js';
import { clock } from '../time/zones.js';

function alertMenu() {
  const A = settings.alerts,
    on = (k, label) => {
      const b = make('input', {
        type: 'checkbox',
        checked: A[k],
        onchange() {
          A[k] = b.checked;
          persist();
        },
      });
      return make('label', { className: 'row' }, b, label);
    };
  const num = (label, k, max) => {
    const b = make('input', {
      type: 'number',
      min: 0,
      max,
      value: A[k],
      onchange() {
        const v = +b.value;
        if (b.value !== '' && v >= 0 && v <= max) {
          A[k] = Math.round(v);
          persist();
        }
        b.value = A[k];
      },
    });
    return make('label', { className: 'row field' }, label, b);
  };
  const price = make('input', {
      type: 'number',
      step: market.tick,
      ariaLabel: 'Price',
      placeholder: chart.last ? fmt(chart.last[1]) : 'Price',
    }),
    vol = make('input', {
      type: 'range',
      min: 0.05,
      max: 1,
      step: 0.05,
      value: A.volume,
      oninput() {
        A.volume = +vol.value;
        persist();
      },
      onchange() {
        beep(true);
      },
    });
  const again = () => {
      const from = popFrom;
      closePop();
      openPop(from, alertMenu(), 'sheet half');
    },
    say = make('small', { role: 'status' });
  const desk = on('desktop', 'Desktop notifications'),
    tick = desk.firstChild;
  tick.onchange = async () => {
    const ok = !tick.checked || DESK || (await window.Notification?.requestPermission()) === 'granted';
    A.desktop = tick.checked && ok;
    tick.checked = A.desktop;
    say.textContent = ok ? '' : 'Your browser blocks notifications for this page. Allow them in the address bar.';
    persist();
  };
  return [
    make(
      'fieldset',
      {},
      make('legend', { textContent: 'Tell me when' }),
      ...Object.entries(ALERTS).map(([k, l]) => on(k, l)),
    ),
    make(
      'fieldset',
      {},
      make('legend', { textContent: 'How' }),
      pick(
        'Sound',
        () => (A.mute ? 'none' : A.sound),
        v => {
          if (v === 'none') setMute(true);
          else {
            A.sound = v;
            setMute(false);
          }
          renderSettings();
        },
        [
          ['none', 'Off'],
          ['price', 'Price and data only'],
          ['all', 'Every alert'],
        ],
      ),
      on('show', 'Messages on the screen'),
      make('label', { className: 'row field' }, 'Volume', vol),
      desk,
      say,
      num('At least (contracts, 0 = auto)', 'size', 1e6),
      num('Pulled within (ticks of price)', 'near', 1e4),
      num('Same alert again after (s)', 'wait', 3600),
    ),
    make(
      'fieldset',
      {},
      make('legend', { textContent: `Prices, ${market.root}` }),
      make(
        'form',
        {
          className: 'name',
          onsubmit(e) {
            e.preventDefault();
            const p = Math.round(price.value / market.tick);
            if (price.value && p > 0) {
              addPrice(p);
              again();
            }
          },
        },
        price,
        make('button', { textContent: 'Add' }),
      ),
      ...pricesHere().map(a =>
        make(
          'div',
          { className: 'row field' },
          fmt(a.p),
          button('Remove', () => {
            pricesHere().splice(pricesHere().indexOf(a), 1);
            persist();
            redraw();
            again();
          }),
        ),
      ),
      make('small', { textContent: 'Or right-click a chart. Works for the market that is open, once per level.' }),
    ),
    make(
      'fieldset',
      {},
      make('legend', { textContent: 'Last alerts' }),
      ...(recent.length
        ? recent
            .slice(0, 6)
            .map(r => make('p', { className: 'was', textContent: `${clock(r.t, true)}  ${r.head}. ${r.line}` }))
        : [make('small', { textContent: 'None yet.' })]),
    ),
  ];
}

export function setUpMenu() {
  /* ---- events and alerts ---- */
  $('alertButton').onclick = e => openPop(e.currentTarget, alertMenu(), 'sheet half');
}
