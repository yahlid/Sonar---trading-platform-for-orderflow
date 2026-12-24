/* The workspaces at the bottom. */

import { setStatus } from './connection.js';
import { arrange, makeCell } from './layout.js';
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
import { PANELS } from '../panels/panels.js';
import { closeCard } from '../settings/card.js';
import { active, charts, each, newChart, setActive, setCharts, settings, use } from '../state.js';
import { LOOKS } from '../theme/palettes.js';
import { cleanTheme } from '../theme/theme.js';

export const VIEWS = { bars: 'Chart', flow: 'Heatmap', tpo: 'TPO' };
export const FRAMES = ['1s', '5s', '15s', '30s', '1m', '5m', '15m', '30m', '1h', '4h'];
/* cells: row / column / row end / column end */
export const LAYOUTS = {
  one: { name: 'One chart', cols: 1, rows: 1, cells: ['1/1/2/2'] },
  cols: { name: 'Side by side', cols: 2, rows: 1, cells: ['1/1/2/2', '1/2/2/3'] },
  rows: { name: 'One above the other', cols: 1, rows: 2, cells: ['1/1/2/2', '2/1/3/2'] },
  left: { name: 'One large, two small', cols: 2, rows: 2, cells: ['1/1/3/2', '1/2/2/3', '2/2/3/3'] },
  three: { name: 'Three across', cols: 3, rows: 1, cells: ['1/1/2/2', '1/2/2/3', '1/3/2/4'] },
  four: { name: 'Four charts', cols: 2, rows: 2, cells: ['1/1/2/2', '1/2/2/3', '2/1/3/2', '2/2/3/3'] },
};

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

export function cleanTab(t) {
  const layout = LAYOUTS[t?.layout] ? t.layout : 'one',
    L = LAYOUTS[layout],
    size = (a, n) => (Array.isArray(a) && a.length === n && a.every(v => v > 0.05 && v < 20) ? a : Array(n).fill(1));
  const row = ['charts', 'dom', 'news', 'tape', 'events', 'journal'],
    saved = Array.isArray(t?.row) ? t.row.filter((v, i, a) => row.includes(v) && a.indexOf(v) === i) : [];
  const list = (Array.isArray(t?.charts) ? t.charts : [])
    .slice(0, 4)
    .map(c => ({ o: cleanOptions(c?.o), inds: strip(cleanInds(c?.inds)) }));
  while (list.length < L.cells.length)
    list.push({
      o: cleanOptions(settings?.templates?.[settings.usual]?.o || NEXT[list.length]),
      inds: strip(cleanInds(settings?.templates?.[settings?.usual]?.inds)),
    });
  return {
    name: String(t?.name || 'Workspace').slice(0, 30),
    layout,
    cols: size(t?.cols, L.cols),
    rows: size(t?.rows, L.rows),
    max: null,
    charts: list,
    row: [...saved, ...row.filter(v => !saved.includes(v))],
    panels: Object.fromEntries(
      Object.entries(PANELS).map(([k, w]) => [
        k,
        {
          on: t?.panels?.[k]?.on ?? !['news', 'events', 'journal'].includes(k),
          w: clamp(+t?.panels?.[k]?.w || w, 130, 560),
        },
      ]),
    ),
  };
}

export const strip = list => list.map(({ name, code, on, values, colors }) => ({ name, code, on, values, colors }));

export const starter = name => {
  const [layout, ...o] = STARTERS[name];
  return cleanTab({
    name,
    layout,
    charts: o.map(o => ({ o })),
    panels:
      {
        'Heatmap styles': { dom: { on: false }, tape: { on: false } },
        'Order flow': { tape: { on: false }, events: { on: true } },
      }[name] || {},
  });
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
  setCharts(LAYOUTS[t.layout].cells.map((_, k) => newChart(t.charts[k].o, t.charts[k].inds)));
  setActive(charts[0]);
  use(active);
  $('charts').replaceChildren(...charts.map(makeCell));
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
