/* The menu of the right mouse button on a chart. */

import { addPrice } from '../alerts/alerts.js';
import { toast } from '../common/toasts.js';
import { activate } from '../tiles/cell.js';
import { persist } from '../app/saved.js';
import { resetView, savePicture, syncBar } from '../app/toolbar.js';
import { isOpen } from '../tiles/modules.js';
import { heldAt, setHeldAt } from '../chart/crosshair.js';
import { $, button, make } from '../common/dom.js';
import { download } from '../common/files.js';
import { fmt, signed } from '../common/format.js';
import { closePop, openPop, popAt, rule, title } from '../common/popup.js';
import { addDrawing, dropDrawings, pasteDrawing } from '../drawings/edit.js';
import { mouse } from '../drawings/hand.js';
import { pointAt } from '../drawings/mouse.js';
import { drawingList } from '../drawings/saved.js';
import { line } from '../common/controls.js';
import { openTree } from '../drawings/settings/tree.js';
import { openIndicators } from '../indicators/window.js';
import { gotIn, gotOut, openTrade } from '../journal/trades.js';
import { market } from '../market/data.js';
import { playback } from '../replay/replay.js';
import { indsOn, isOn } from './rows.js';
import { chartTemplates } from './templates.js';
import { keyOf, topicsHere } from './topics.js';
import { openSettings } from './window.js';
import { active, chart, charts, options, redraw, settings } from '../state.js';
import { orderLines, tradeMenu } from '../trading/menu.js';
import { clock, dayName } from '../time/zones.js';

const counted = (what, n, thing) => `${what} ${n} ${thing}${n === 1 ? '' : 's'}`;

/* Takes every indicator off the chart. The message has a button that puts them back. */
function dropIndicators() {
  const c = active,
    n = indsOn().length,
    was = topicsHere().filter(t => t.ind && isOn(t)),
    list = chart.inds;
  for (const t of was) options[keyOf(t)] = false;
  chart.inds = [];
  persist();
  redraw();
  syncBar(c);
  const back = button('Put them back', () => {
    if (!charts.includes(c)) return;
    activate(c);
    for (const t of was) options[keyOf(t)] = true;
    chart.inds = list;
    chart.indsDue = true;
    persist();
    redraw();
    syncBar(c);
    back.closest('.toast').remove();
  });
  toast(true, `${n} ${n === 1 ? 'indicator' : 'indicators'} removed`);
  $('toasts').firstChild.append(back);
  back.className = 'back';
}

/* What can be done at one price. */
function priceLines(here) {
  const p = fmt(here.p),
    writes = isOpen('orders') || isOpen('journal');
  return [
    line('copy', `Copy price ${p}`, () => copyText(p)),
    ...(playback.now ? [] : [line('alert', `Add alert at ${p}`, () => addPrice(here.p), 'Alt+A')]),
    line('lines', `Horizontal line at ${p}`, () => addDrawing('hline', [here]), 'Alt+H'),
    ...(writes ? [rule(), ...tradeLines(here, p)] : []),
  ];
}

/* Writes a trade you made somewhere else into the journal. */
const tradeLines = (here, p) =>
  openTrade()
    ? [line('journal', `I closed at ${p}`, () => gotOut(here.t, here.p))]
    : [
        line('journal', `I bought at ${p}`, () => gotIn(1, here.t, here.p)),
        line('', `I sold at ${p}`, () => gotIn(-1, here.t, here.p)),
      ];

/* The menu of the plus button beside the price. */
export function plusMenu(at) {
  const here = pointAt(at.x, at.y, { ctrlKey: settings.tools.magnet }),
    trade = orderLines(here.p);
  return [...trade, ...(trade.length ? [rule()] : []), ...priceLines(here)];
}

/* ---- the menu on a right click ---- */
export function chartMenu(c, at) {
  const v = c.s.geo,
    here = v && at.y < v.ph ? pointAt(at.x, at.y, { ctrlKey: settings.tools.magnet }) : null,
    onChart = here && at.x < v.pw,
    n = indsOn().length,
    drawn = drawingList().length,
    spot = { x: popAt.x, y: popAt.y },
    time = onChart && v.X,
    trade = here ? tradeMenu(here.p) : [];
  return [
    line('reset', 'Reset chart view', resetView, 'Alt+R'),
    rule(),
    ...(trade.length ? [...trade, rule()] : []),
    mouse.copied && time && line('', 'Paste the drawing', pasteDrawing, 'Ctrl+V'),
    ...(here ? priceLines(here) : []),
    rule(),
    (time || heldAt !== null) &&
      line(
        heldAt === null ? 'unlock' : 'lock',
        heldAt === null ? 'Lock the vertical cursor line here' : 'Release the vertical cursor line',
        () => {
          setHeldAt(heldAt === null ? here.t : null);
          redraw();
        },
      ),
    options.view !== 'tpo' && line('stats', 'Table view', openTable),
    line('tree', 'Object tree', () => openTree(spot)),
    line(
      'bookmark',
      'Chart template',
      () => openPop(spot, [title('Chart template'), ...chartTemplates(closePop)]),
      '›',
    ),
    line('camera', 'Save a picture', savePicture),
    rule(),
    line('trash', counted('Remove', drawn, 'drawing'), dropDrawings, '', { disabled: !drawn }),
    line('', counted('Remove', n, 'indicator'), dropIndicators, '', { disabled: !n }),
    line('indicators', 'Indicators…', () => openIndicators()),
    line('settings', 'Settings…', () => openSettings()),
  ].filter(Boolean);
}

function copyText(s) {
  const done = () => toast(true, 'Copied', s, 2500),
    old = () => {
      const t = make('textarea', { value: s });
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      ok ? done() : toast(false, 'Could not copy', s);
    };
  navigator.clipboard ? navigator.clipboard.writeText(s).then(done, old) : old();
}

/* The bars as a table, newest first. */
function openTable() {
  const rows = chart.bars.slice(-400).reverse(),
    sec = chart.frame.kind !== 'time' || chart.frame.n < 6e4,
    cells = b => [
      `${dayName(b.t)} ${clock(b.t, sec)}`,
      fmt(b.o),
      fmt(b.h),
      fmt(b.l),
      fmt(b.c),
      String(b.v),
      b.known ? signed(b.d) : '',
    ],
    names = ['Time', 'Open', 'High', 'Low', 'Close', 'Volume', 'Delta'];
  $('tableName').textContent = `${market.contract} ${options.frame}, last ${rows.length} bars`;
  $('tableBody').replaceChildren(
    make(
      'table',
      {},
      make('thead', {}, make('tr', {}, ...names.map(n => make('th', { textContent: n })))),
      make(
        'tbody',
        {},
        ...rows.map(b =>
          make(
            'tr',
            {},
            ...cells(b).map((s, i) =>
              make('td', {
                textContent: s,
                className: i === 6 ? (b.d > 0 ? 'up' : 'down') : i === 4 ? (b.c >= b.o ? 'up' : 'down') : '',
              }),
            ),
          ),
        ),
      ),
    ),
  );
  $('tableSave').onclick = () =>
    download(
      `${market.root}-${options.frame}.csv`,
      new Blob(
        [
          '\ufeff' +
            [
              names,
              ...rows.map(b => [
                new Date(b.t).toISOString(),
                fmt(b.o),
                fmt(b.h),
                fmt(b.l),
                fmt(b.c),
                b.v,
                b.known ? b.d : '',
              ]),
            ]
              .map(r => r.join(','))
              .join('\r\n'),
        ],
        { type: 'text/csv' },
      ),
    );
  $('table').showModal();
}

export function setUpChartMenu() {
  $('tableClose').onclick = () => $('table').close();
}
