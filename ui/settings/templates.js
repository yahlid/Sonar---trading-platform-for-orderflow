/* Looks of a chart, saved under a name. */

import { parseFrame } from '../market/frames.js';
import { toast } from '../common/toasts.js';
import { persist } from '../app/saved.js';
import { resetView, syncBar } from '../app/toolbar.js';
import { strip } from '../app/workspaces.js';
import { button, make } from '../common/dom.js';
import { nameForm } from '../common/popup.js';
import { small } from '../common/controls.js';
import { rebuild } from '../market/bars.js';
import { cleanInds, cleanOptions } from '../options.js';
import { active, chart, options, settings, use } from '../state.js';

/* ---- chart templates ---- */
function wearChart(c, t) {
  c.o = cleanOptions(t.o);
  c.s.inds = cleanInds(t.inds);
  c.s.frame = parseFrame(c.o.frame);
  use(c);
  rebuild();
  resetView();
  syncBar(c);
  persist();
}

export function chartTemplates(again) {
  const c = active,
    names = Object.keys(settings.templates);
  return [
    ...names.map(n =>
      make(
        'div',
        { className: 'pair' },
        button(n, () => {
          wearChart(c, settings.templates[n]);
          again();
        }),
        button(
          'New charts',
          () => {
            settings.usual = settings.usual === n ? '' : n;
            persist();
            again();
          },
          { title: 'Use this template whenever a chart is added', ariaPressed: settings.usual === n },
        ),
        small('trash', `Delete ${n}`, () => {
          delete settings.templates[n];
          if (settings.usual === n) settings.usual = '';
          persist();
          again();
        }),
      ),
    ),
    nameForm('Save this chart as…', '', v => {
      settings.templates[v] = { o: { ...options }, inds: strip(chart.inds) };
      persist();
      toast(true, 'Template saved', v);
      again();
    }),
    button(
      'Back to the standard settings',
      () => {
        wearChart(c, { o: { view: options.view, frame: options.frame }, inds: [] });
        again();
      },
      { className: 'wide' },
    ),
  ];
}
