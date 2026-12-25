/* How everything was when the settings window opened, so that Cancel can put it back. */

import { syncSound } from '../alerts/sound.js';
import { timeChanged } from '../app/clock.js';
import { syncBar } from '../app/toolbar.js';
import { rebuild } from '../market/bars.js';
import { cleanOptions } from '../options.js';
import { charts, each, settings } from '../state.js';
import { applyTheme } from '../theme/theme.js';

const SHARED = ['theme', 'themes', 'time', 'zone', 'swatches', 'alerts', 'bigBy'];
const copy = v => JSON.parse(JSON.stringify(v));

export const rememberSettings = () => ({
  shared: copy(Object.fromEntries(SHARED.map(k => [k, settings[k]]))),
  charts: charts.map(c => ({ c, o: copy(c.o), inds: c.s.inds.map(x => [x, x.on]) })),
});

/* Another workspace was opened meanwhile: what was remembered is about other charts. */
export const isAbout = was => was.charts.length === charts.length && was.charts.every(q => charts.includes(q.c));

/* The chart type and the timeframe stay as they are now: they belong to the bar at the top. */
export function putBack(was) {
  Object.assign(settings, copy(was.shared));
  for (const { c, o, inds } of was.charts) {
    if (!charts.includes(c)) continue;
    c.o = cleanOptions({ ...o, view: c.o.view, frame: c.o.frame });
    for (const [x, on] of inds) x.on = on;
    c.s.inds = inds.map(q => q[0]);
    c.s.indsDue = true;
  }
  each(rebuild);
  applyTheme();
  timeChanged();
  syncSound();
  each(syncBar);
}
