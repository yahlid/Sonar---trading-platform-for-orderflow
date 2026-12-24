/* The menu with ready-made arrangements of charts. */

import { flush, persist } from './saved.js';
import { openTab, tab, usualChart } from './workspaces.js';
import { $, make } from '../common/dom.js';
import { item, openPop, rule, title } from '../common/popup.js';
import { redraw, setCharts, settings } from '../state.js';
import { addMenu } from '../tiles/modules.js';
import { ARRANGEMENTS } from '../tiles/presets.js';
import { isChart, leaves, measure, rename, without } from '../tiles/tree.js';

/* Arranges the charts; the panels stay where they are. Charts that no longer fit come back with a larger arrangement. */
function usePreset({ count, tree }) {
  flush();
  const t = tab(),
    spare = [...t.charts.slice(count), ...t.spare];
  t.charts.length = Math.min(count, t.charts.length);
  while (t.charts.length < count) t.charts.push(spare.shift() || usualChart(t.charts.length));
  t.spare = spare.slice(0, 6);
  const first = leaves(t.tree).find(isChart),
    rest = leaves(t.tree).filter(id => isChart(id) && id !== first);
  t.tree = rename(rest.reduce(without, t.tree), id => (id === first ? structuredClone(tree) : id));
  setCharts([]);
  openTab(settings.tab);
}

/* A small drawing of an arrangement. */
function picture(tree) {
  const pic = make('span', { className: 'pic' });
  for (const b of measure(tree, { w: 24, h: 18 }, 2).boxes.values()) {
    const i = make('i');
    i.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
    pic.append(i);
  }
  return pic;
}

const toggle = (label, get, set) => {
  const b = make('input', {
    type: 'checkbox',
    checked: get(),
    onchange() {
      set(b.checked);
      persist();
      redraw();
    },
  });
  return make('label', { className: 'row' }, b, label);
};

export function setUpLayout() {
  $('layoutButton').onclick = e =>
    openPop(e.currentTarget, [
      title('Charts on screen'),
      ...Object.entries(ARRANGEMENTS).map(([, l]) => {
        const b = item('', () => usePreset(l));
        b.append(picture(l.tree), l.name);
        return b;
      }),
      rule(),
      item('Add a chart or a panel…', () => openPop($('layoutButton'), addMenu())),
      toggle(
        'Show my pointer on every chart',
        () => settings.sync,
        v => (settings.sync = v),
      ),
      item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () =>
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
      ),
    ]);
}
