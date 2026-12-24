/* The list of what is drawn on the chart you work with: switch it on and off, or open its settings. */

import { small, switchBox } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { removeIndicator, turnIndicator } from '../indicators/engine.js';
import { openIndicators, showIndicator } from '../indicators/window.js';
import { isOn, topicSwitch } from '../settings/rows.js';
import { topicsHere } from '../settings/topics.js';
import { openSettings } from '../settings/window.js';
import { active, chart, options } from '../state.js';

let drawn = ''; // what the list shows now

const line = (sign, name, open, ...more) => {
  const b = button('', open, { className: 'pick', title: `Settings of ${name}` });
  b.append(...(sign ? [icon(sign)] : []), make('span', { textContent: name }));
  return make('li', {}, b, ...more);
};

const built = t => line(t.icon, t.name, () => openSettings(t.id), topicSwitch(t));

const own = x =>
  line(
    '',
    x.name,
    () => showIndicator(x),
    small('trash', `Remove ${x.name}`, () => removeIndicator(x)),
    switchBox(x.on, v => turnIndicator(x, v), { ariaLabel: x.name }),
  );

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
