/* The workspaces at the bottom. */

import { setStatus } from './connection.js';
import { flush, persist } from './saved.js';
import { NEXT, syncBar } from './toolbar.js';
import { $, button } from '../common/dom.js';
import { download } from '../common/files.js';
import { clamp } from '../common/math.js';
import { item, nameForm, openPop, rule, title } from '../common/popup.js';
import { mouse } from '../drawings/hand.js';
import { engine } from '../indicators/engine.js';
import { rebuild } from '../market/bars.js';
import { market } from '../market/data.js';
import { cleanInds, cleanOptions } from '../options.js';
import { closeCard } from '../settings/card.js';
import { active, charts, each, newChart, setActive, setCharts, settings, use } from '../state.js';
import { LOOKS } from '../theme/palettes.js';
import { arrange } from '../tiles/arrange.js';
import { makeCell } from '../tiles/cell.js';
import { MODULES } from '../tiles/modules.js';
import { ARRANGEMENTS, fromOld, goodTree, withPanels } from '../tiles/presets.js';
import { cleanTheme } from '../theme/theme.js';

export const VIEWS = { bars: 'Chart', flow: 'Heatmap', tpo: 'TPO' };
export const FRAMES = ['1s', '5s', '15s', '30s', '1m', '5m', '15m', '30m', '1h', '4h'];
const STARTERS = {
  'One chart': ['one', {}],
  'Order flow': ['cols', { frame: '1m' }, { view: 'flow' }],
  'Day overview': [
    'left',
    { frame: '5m', levels: true },
    { view: 'tpo' },
    { frame: '1h', big: false, stacked: false, cvd: false, absorb: false },
  ],
  'Fast trading': [
    'left',
    { frame: '15s', stats: true, delta: false },
    { view: 'flow' },
    { frame: '1m', delta: false },
  ],
  'Four charts': [
    'four',
    { frame: '1m', delta: false },
    { view: 'flow' },
    { frame: '15m', delta: false },
    { view: 'tpo' },
  ],
  'Heatmap styles': ['three', ...['bookmap', 'atas', 'deep'].map(look => ({ view: 'flow', look, ...LOOKS[look].set }))],
};

/* ---- saved state ---- */
export const goodZone = z => {
  try {
    return !!new Intl.DateTimeFormat('en', { timeZone: z });
  } catch {
    return false;
  }
};

/* How a new chart starts: like your usual template, or else each one shows something different. */
export const usualChart = i => {
  const usual = settings?.templates?.[settings.usual];
  return cleanChart({ o: usual?.o || NEXT[i % NEXT.length], inds: usual?.inds });
};
const cleanChart = c => ({ o: cleanOptions(c?.o), inds: strip(cleanInds(c?.inds)) });

export function cleanTab(t) {
  const old = t?.tree ? null : fromOld(t),
    list = (Array.isArray(t?.charts) ? t.charts : []).map(cleanChart),
    count = clamp(old ? old.count : list.length, 1, 6);
  while (list.length < count) list.push(usualChart(list.length));
  return {
    name: String(t?.name || 'Workspace').slice(0, 30),
    tree: goodTree(old ? old.tree : t.tree, count),
    max: null,
    charts: list.slice(0, count),
    spare: [...list.slice(count), ...(Array.isArray(t?.spare) ? t.spare.map(cleanChart) : [])].slice(0, 6),
    was: Object.fromEntries(Object.entries(t?.was || {}).filter(([k, w]) => k in MODULES && w && w.target && w.side)),
  };
}

export const strip = list => list.map(({ name, code, on, values, colors }) => ({ name, code, on, values, colors }));

export const starter = name => {
  const [preset, ...o] = STARTERS[name],
    panels = { 'Heatmap styles': [], 'Order flow': ['dom', 'events'] }[name] || ['dom', 'tape'];
  return cleanTab({ name, tree: withPanels(ARRANGEMENTS[preset].tree, panels), charts: o.map(o => ({ o })) });
};

export const tab = () => settings.tabs[settings.tab];

/* ---- workspaces ---- */
function renderTabs() {
  $('tabs').replaceChildren(
    ...settings.tabs.map((t, i) =>
      button(t.name, e => (i === settings.tab ? openPop(e.currentTarget, tabMenu()) : openTab(i)), {
        ariaPressed: i === settings.tab,
        title: i === settings.tab ? 'Rename, copy or delete' : '',
      }),
    ),
    button('+', e => openPop(e.currentTarget, addMenu()), { ariaLabel: 'New workspace', title: 'New workspace' }),
  );
}

function tabMenu() {
  const t = tab(),
    i = settings.tab,
    shift = d => {
      const [x] = settings.tabs.splice(i, 1);
      settings.tabs.splice(i + d, 0, x);
      settings.tab = i + d;
      persist();
      renderTabs();
    };
  return [
    title('Workspace'),
    nameForm('Workspace name', t.name, v => {
      t.name = v;
      persist();
      renderTabs();
    }),
    item('Make a copy', () => {
      flush();
      settings.tabs.splice(i + 1, 0, cleanTab({ ...JSON.parse(JSON.stringify(t)), name: t.name + ' copy' }));
      openTab(i + 1);
    }),
    item('Move left', () => shift(-1), { disabled: !i }),
    item('Move right', () => shift(1), { disabled: i === settings.tabs.length - 1 }),
    item('Save to a file', () => {
      flush();
      download(
        `${t.name}.tidemark.json`,
        new Blob([JSON.stringify({ tidemark: 1, workspace: t, theme: settings.theme })], { type: 'application/json' }),
      );
    }),
    rule(),
    item(
      'Delete workspace',
      () => {
        flush();
        settings.tabs.splice(i, 1);
        setCharts([]);
        openTab(Math.max(0, i - 1));
      },
      { disabled: settings.tabs.length < 2 },
    ),
  ];
}

const addMenu = () => [
  title('New workspace'),
  ...Object.keys(STARTERS).map(n =>
    item(n, () => {
      flush();
      settings.tabs.push(starter(n));
      openTab(settings.tabs.length - 1);
    }),
  ),
  rule(),
  item('Open a file…', () => $('file').click()),
];

export function openTab(i) {
  if (charts.length) flush();
  settings.tab = i;
  const t = tab();
  mouse.picked = mouse.draft = mouse.measured = mouse.hover = mouse.over = mouse.moving = null;
  mouse.tool = null;
  closeCard();
  engine.queue = [];
  setCharts(t.charts.map(c => newChart(c.o, c.inds)));
  setActive(charts[0]);
  use(active);
  document.querySelectorAll('#tiles > .cell').forEach(e => e.remove());
  $('tiles').append(...charts.map(makeCell));
  syncBar(active);
  each(() => {
    if (market.trades.length || market.minutes.length) rebuild();
  });
  renderTabs();
  arrange();
  persist();
}

export function setUpWorkspaces() {
  $('file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const m = JSON.parse(await f.text());
      if (!m.tidemark || !m.workspace) throw 0;
      flush();
      settings.tabs.push(cleanTab(m.workspace));
      if (m.theme) {
        const t = cleanTheme(m.theme),
          n = `From ${f.name.replace(/\.tidemark\.json$|\.json$/, '')}`.slice(0, 40);
        settings.themes[n] = { ...t, name: n };
      }
      openTab(settings.tabs.length - 1);
    } catch {
      setStatus('offline', 'That file is not a Tidemark workspace');
    }
  };
}
