/* Loads and saves your settings. */

import { cleanAlerts, cleanPrices } from '../alerts/alerts.js';
import { FRAMES, cleanTab, goodZone, starter, strip, tab } from './workspaces.js';
import { clamp } from '../common/math.js';
import { store } from '../common/store.js';
import { cleanDrawings, cleanTools } from '../drawings/saved.js';
import { cleanBook, cleanLimits } from '../journal/trades.js';
import { KINDS } from '../market/order-events.js';
import { cleanInds, cleanOptions } from '../options.js';
import { charts, setSettings, settings } from '../state.js';
import { cleanDesk } from '../trading/setup.js';
import { cleanStudy } from '../study/measure.js';
import { cleanTheme, cleanThemes } from '../theme/theme.js';
import { MODULES } from '../tiles/modules.js';
import { joined, leaves } from '../tiles/tree.js';
import { COLOUR } from '../theme/palettes.js';
import { DATES } from '../time/zones.js';

/* ---- dates and times, the same for the whole program ---- */
const cleanTime = t => ({ h12: !!t?.h12, day: t?.day !== false, date: Object.hasOwn(DATES, t?.date) ? t.date : 'dMy' });

/* The trading panel stands at the right of the workspace you used last, the first time there is one. */
function withDesk(t) {
  if (!leaves(t.tree).includes('desk')) t.tree = joined(t.tree, 'desk', MODULES.desk.w);
}

export function loadState() {
  const raw = store.get('state', null),
    g = {
      tab: 0,
      bigBy: {},
      impact: 'Medium',
      country: 'USD',
      sync: true,
      zone: 'local',
      frames: ['15s', '1m', '5m', '15m', '1h'],
      usual: '',
      depth: 20,
      ...(raw || {}),
    };
  g.alerts = cleanAlerts(g.alerts);
  g.prices = cleanPrices(g.prices);
  if (![10, 20, 40, 60].includes(g.depth)) g.depth = 20;
  g.events = {
    kind: ['all', 'main', ...Object.keys(KINDS)].includes(g.events?.kind) ? g.events.kind : 'main',
    least: Math.max(0, +g.events?.least || 0),
  };
  if (typeof g.zone !== 'string' || (g.zone !== 'local' && !goodZone(g.zone))) g.zone = 'local';
  g.time = cleanTime(g.time);
  g.swatches = (Array.isArray(g.swatches) ? g.swatches : []).filter(c => COLOUR.test(c)).slice(-19);
  g.frames = (Array.isArray(g.frames) ? g.frames : []).filter(f => FRAMES.includes(f));
  g.study = cleanStudy(g.study);
  g.limits = cleanLimits(g.limits);
  g.book = cleanBook(g.book);
  setSettings(g);
  g.templates = Object.fromEntries(
    Object.entries(g.templates || {})
      .slice(0, 60)
      .map(([k, v]) => [k, { o: cleanOptions(v?.o), inds: strip(cleanInds(v?.inds)) }]),
  );
  g.theme = cleanTheme(g.theme);
  g.themes = cleanThemes(g.themes);
  delete g.design;
  delete g.style;
  g.drawings = cleanDrawings(g.drawings);
  g.tools = cleanTools(g.tools);
  if (raw?.tabs?.length) g.tabs = raw.tabs.map(cleanTab);
  else {
    // first start, or an upgrade from the single-chart version
    const o = store.get('options', {}),
      main = cleanTab({
        name: 'Main',
        charts: [{ o, inds: store.get('indicators', []) }],
        panels: { dom: { on: o.dom ?? true }, tape: { on: o.tape ?? true }, news: { on: o.newsPanel ?? false } },
      });
    g.bigBy = o.bigBy || {};
    g.tabs = [main, starter('Order flow'), starter('Heatmap styles'), starter('Day overview')];
  }
  if (!raw?.desk) withDesk(g.tabs[clamp(g.tab | 0, 0, g.tabs.length - 1)]);
  g.desk = cleanDesk(g.desk);
  g.tab = clamp(g.tab | 0, 0, g.tabs.length - 1);
}

let saving = null;
export function flush() {
  clearTimeout(saving);
  saving = null;
  charts.forEach((c, i) => (tab().charts[i] = { o: c.o, inds: strip(c.s.inds) }));
  store.set('state', settings);
}

export function persist() {
  clearTimeout(saving);
  saving = setTimeout(flush, 250);
}
export function setUpSaved() {
  addEventListener('pagehide', () => saving && flush());
}
