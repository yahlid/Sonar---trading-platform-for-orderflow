/* The list of what is drawn on the chart you work with: switch it on and off, or open its settings. */

import { syncBar } from '../app/toolbar.js';
import { persist } from '../app/saved.js';
import { $, button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { small } from '../drawings/settings.js';
import { runIndicator } from '../indicators/engine.js';
import { openIndicators, showIndicator } from '../indicators/window.js';
import { isOn, topicSwitch } from '../settings/rows.js';
import { topicsHere } from '../settings/topics.js';
import { openSettings } from '../settings/window.js';
import { active, chart, options, redraw } from '../state.js';

let drawn = ''; // what the list shows now

const line = (sign, name, open, ...more) => {
  const b = button('', open, { className: 'pick', title: `Settings of ${name}` });
  b.append(...(sign ? [icon(sign)] : []), make('span', { textContent: name }));
  return make('li', {}, b, ...more);
};

const built = t => line(t.icon, t.name, () => openSettings(t.id), topicSwitch(t));

function own(x) {
  const drop = small('trash', `Remove ${x.name}`, () => {
      chart.inds = chart.inds.filter(y => y !== x);
      done();
    }),
    toggle = make('input', {
      type: 'checkbox',
      className: 'switch',
      checked: x.on,
      ariaLabel: x.name,
      onchange() {
        x.on = toggle.checked;
        if (x.on) runIndicator(x);
        done();
      },
    });
  return line('', x.name, () => showIndicator(x), drop, toggle);
}

function done() {
  persist();
  redraw();
  syncBar(active);
}

/* Called whenever something is drawn; does nothing while the list is still right. */
export function drawIndicatorList() {
  if ($('list').hidden) return;
  const all = topicsHere().filter(t => t.ind),
    now = JSON.stringify([options.view, active.id, all.map(isOn), chart.inds.map(x => [x.name, x.on])]);
  if (now === drawn) return;
  drawn = now;
  const on = all.filter(isOn),
    off = all.filter(t => !isOn(t));
  $('listOn').replaceChildren(...on.map(built), ...chart.inds.map(own));
  if (!$('listOn').children.length)
    $('listOn').append(
      make('li', { className: 'none', textContent: all.length ? 'Nothing yet' : 'This chart type has none.' }),
    );
  $('listOff').replaceChildren(...off.map(built));
  $('listMore').hidden = !off.length;
}

export function setUpIndicatorList() {
  $('listAdd').onclick = () => openIndicators();
}
