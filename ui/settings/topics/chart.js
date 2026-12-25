/* The chart itself: bars, status line, scales, background and the marks of your trades. */

import { ZONES, offsetName, setHours, timeChanged } from '../../app/clock.js';
import { ratioNow } from '../../app/move-chart.js';
import { $, make } from '../../common/dom.js';
import { check, choice, num, number, pick, range } from '../fields.js';
import { options, settings } from '../../state.js';
import { HOURS, hoursNow } from '../../time/session.js';
import { DATES, fullDate } from '../../time/zones.js';
import { changed, alone, head, hue, paint, row, shownAs, tick } from '../rows.js';

const EVERY = ['bars', 'flow', 'tpo'];
const BUTTONS = [
  ['hover', 'Visible on mouse over'],
  ['always', 'Always visible'],
  ['never', 'Hidden'],
];
const MONEY = [
  ['none', 'Hidden'],
  ['ticks', 'Ticks'],
  ['points', 'Points'],
  ['money', 'Money'],
];

const zoneRow = () =>
  pick(
    'Time zone',
    () => settings.zone,
    v => {
      settings.zone = v;
      timeChanged();
    },
    ZONES.map(([z, n]) => [z, `(${offsetName(z)}) ${n}`]),
  );

const sessionRow = () =>
  pick(
    'Session',
    hoursNow,
    v => setHours(v),
    Object.entries(HOURS).map(([k, [short, name]]) => [k, `${short}, ${name}`]),
  );

const digitsRow = () =>
  choice('Precision', 'digits', [
    ['auto', 'Default'],
    ...[0, 1, 2, 3, 4].map(n => [String(n), n ? `${n} ${n === 1 ? 'decimal' : 'decimals'}` : 'Whole numbers']),
  ]);

/* ---- Symbol ---- */
const candleRows = () => [
  head('Candles'),
  choice(
    'Style',
    'style',
    [
      ['candles', 'Candles'],
      ['hollow', 'Hollow candles'],
      ['bars', 'OHLC bars'],
      ['line', 'Line'],
    ],
    changed,
  ),
  ...(options.style === 'line'
    ? [row('Line', hue('closeLine', 'Line'))]
    : [
        choice('Color by', 'colorBy', [
          ['direction', 'Up or down'],
          ['delta', 'Delta, bought or sold'],
        ]),
        check('byPrev', 'Color bars based on previous close'),
        tick('bodyOn', 'Body', hue('upBody', 'Up body'), hue('downBody', 'Down body')),
        tick('edgeOn', 'Borders', hue('upEdge', 'Up border'), hue('downEdge', 'Down border')),
        tick('wickOn', 'Wick', hue('upWick', 'Up wick'), hue('downWick', 'Down wick')),
      ]),
  range('barWide', 'Bar width', 2),
];

const symbol = {
  id: 'bars',
  name: 'Symbol',
  icon: 'chart',
  in: EVERY,
  rows: () => [
    ...(options.view === 'bars' ? candleRows() : []),
    head('Data'),
    ...(options.view === 'flow' ? [] : [sessionRow()]),
    digitsRow(),
    zoneRow(),
  ],
};

/* ---- Status line ---- */
const backRow = () => {
  const strength = alone('Background strength', range('slBackA', 'Background strength', 0.02));
  return tick('slBack', 'Background', strength);
};

const status = {
  id: 'status',
  name: 'Status line',
  icon: 'status',
  in: EVERY,
  help: 'The line at the top left of the chart.',
  rows: () => [
    head('Instrument'),
    tick(
      'slTitle',
      'Title',
      alone(
        'Title',
        choice('Title', 'slName', [
          ['contract', 'Contract'],
          ['root', 'Symbol'],
          ['name', 'Name'],
          ['both', 'Contract and name'],
        ]),
      ),
    ),
    ...(options.view === 'bars'
      ? [
          check('slOhlc', 'Chart values', 'Open, high, low and close of the bar under the pointer'),
          check('slChange', 'Bar change values'),
          check('slVol', 'Volume'),
          check('slDelta', 'Delta'),
          head('Indicators'),
          check('slInds', 'Titles'),
          make('div', { className: 'deeper' }, check('slInputs', 'Inputs')),
          check('slValues', 'Values'),
        ]
      : []),
    backRow(),
  ],
};

/* ---- Scales and lines ---- */
const lockRow = () => {
  const box = number(
      'Price to bar ratio',
      () => +options.ratioN.toPrecision(7),
      v => (options.ratioN = v),
      1e-6,
      'any',
    ),
    lock = tick('lockRatio', 'Lock price to bar ratio', alone('Price to bar ratio', box)),
    on = lock.querySelector('input[type=checkbox]');
  on.onchange = () => {
    if (on.checked) options.ratioN = ratioNow();
    options.lockRatio = on.checked;
    changed();
  };
  lock.querySelector('input[type=number]').disabled = !options.lockRatio;
  return lock;
};

/* The last price: its name, its value and its line, in one list. */
const lastPrice = () => {
  const line = options.view === 'flow' ? 'lastLineF' : 'lastLine',
    parts = [
      ['nameTag', 'name'],
      ['lastTag', 'value'],
      [line, 'line'],
    ],
    say = s => s[0].toUpperCase() + s.slice(1),
    all = [7, 3, 6, 5, 2, 1, 4].map(n => parts.filter((_, i) => n & (1 << i)).map(p => p[1]));
  return pick(
    'Symbol',
    () =>
      parts
        .filter(p => options[p[0]])
        .map(p => p[1])
        .join(', '),
    v => parts.forEach(([key, word]) => (options[key] = v.split(', ').includes(word))),
    [...all.map(l => [l.join(', '), say(l.join(', '))]), ['', 'Hidden']],
  );
};

const dateRows = () => {
  const t = settings.time,
    set = (key, v) => {
      t[key] = v;
      timeChanged();
      changed();
    },
    day = make('input', { type: 'checkbox', checked: t.day, onchange: () => set('day', day.checked) }),
    now = Date.now();
  return [
    head('Time scale'),
    make('label', { className: 'row' }, day, 'Day of week on labels'),
    pick(
      'Date format',
      () => t.date,
      v => set('date', v),
      Object.keys(DATES).map(k => [k, fullDate(now, k)]),
    ),
    pick(
      'Time format',
      () => (t.h12 ? '12' : '24'),
      v => set('h12', v === '12'),
      [
        ['24', '24 hours'],
        ['12', '12 hours'],
      ],
    ),
    check('keepEdge', 'Keep the left edge when changing the timeframe'),
  ];
};

const scales = {
  id: 'scale',
  name: 'Scales and lines',
  icon: 'axes',
  in: EVERY,
  rows: () => [
    head('Price scale'),
    choice('Auto button', 'autoBtn', [['moved', 'After you moved the scale'], ...BUTTONS]),
    ...(options.view === 'bars' ? [lockRow()] : []),
    choice('Scale placement', 'side', [
      ['right', 'Right'],
      ['left', 'Left'],
    ]),
    head('Price labels and lines'),
    check('noOverlap', 'No overlapping labels'),
    check('plus', 'Plus button', 'Beside the price at the crosshair: alert, line or journal at that price'),
    ...(options.view === 'bars' ? [check('countdown', 'Countdown to bar close')] : []),
    row('Symbol', alone('Symbol', lastPrice()), hue('priceLine', 'Last price line', 'lastW', 'lastD')),
    row(
      'Its label',
      alone(
        'Its label',
        choice('Its label', 'lastShow', [
          ['value', 'Price'],
          ['both', 'Price and change of the day'],
        ]),
      ),
      hue('tagUp', 'Last price, bought'),
      hue('tagDown', 'Last price, sold'),
    ),
    row(
      'Previous day close',
      shownAs('Previous day close', 'prevTag', 'prevLine'),
      hue('prevClose', 'Previous day close', 'prevW', 'prevD'),
    ),
    ...(options.view === 'bars'
      ? [
          choice('Indicators', 'indTag', [
            ['none', 'Hidden'],
            ['value', 'Value'],
            ['both', 'Name and value'],
          ]),
        ]
      : []),
    row('High and low', shownAs('High and low', 'hlTag', 'hlLine'), hue('highLow', 'High and low', 'hlW', 'hlD')),
    row(
      'Bid and ask',
      shownAs('Bid and ask', 'baTag', 'baLine'),
      hue('bidLine', 'Bid', 'baW', 'baD'),
      hue('askLine', 'Ask', 'baW', 'baD'),
    ),
    ...dateRows(),
  ],
};

/* ---- Canvas ---- */
const backgroundRow = () =>
  options.view === 'flow'
    ? row('Background', hue('bg', 'Background'))
    : row(
        'Background',
        alone(
          'Background',
          choice(
            'Background',
            'backFill',
            [
              ['solid', 'Solid'],
              ['gradient', 'Gradient'],
            ],
            changed,
          ),
        ),
        hue('bg', 'Background'),
        ...(options.backFill === 'gradient' ? [hue('bg2', 'Bottom of the gradient')] : []),
      );

const canvas = {
  id: 'canvas',
  name: 'Canvas',
  icon: 'canvas',
  in: EVERY,
  rows: () => [
    head('Chart basic styles'),
    backgroundRow(),
    ...(options.view === 'tpo'
      ? []
      : [tick('gridV', 'Vertical grid lines', hue('gridV', 'Vertical grid lines', 'gridVW', 'gridVD'))]),
    tick(
      options.view === 'flow' ? 'flowGrid' : 'grid',
      'Horizontal grid lines',
      hue('line', 'Horizontal grid lines', 'gridW', 'gridD'),
    ),
    ...(options.view === 'bars'
      ? [tick('breaks', 'Session breaks', hue('breaks', 'Session breaks', 'breaksW', 'breaksD'))]
      : []),
    row('Crosshair', hue('cross', 'Crosshair', 'crossW', 'crossD')),
    row('Crosshair labels', hue('crossTag', 'Crosshair labels')),
    tick('water', 'Watermark', hue('water', 'Watermark')),
    head('Scales'),
    row('Text', hue('dim', 'Text of the scales'), alone('Text size', num('axisNum', 'Text size'))),
    row('Lines', hue('scaleLine', 'Lines of the scales')),
    head('Buttons'),
    choice('Navigation', 'navBtn', BUTTONS),
    choice('Parts below the chart', 'paneBtn', BUTTONS),
    head('Margins'),
    num('padTop', 'Top (%)'),
    num('padBottom', 'Bottom (%)'),
    ...(options.view === 'bars' ? [num('padRight', 'Right (bars)')] : []),
  ],
};

/* ---- Trading ---- */
const trading = {
  id: 'trading',
  name: 'Trading',
  icon: 'trade',
  in: EVERY,
  help: 'For the Trading panel and the trades in your journal. The panel is for practice: Flowdex never sends a real order.',
  rows: () => [
    check('menuOrders', 'Buy and sell in the right-click menu', 'For practice. No real order is sent'),
    head('Alerts'),
    check('alertLines', 'Alert lines'),
    head('Profit and loss'),
    choice('Open trade', 'openPl', MONEY),
    choice('Finished trades', 'donePl', MONEY),
    head('Your trades on the chart'),
    make(
      'label',
      { className: 'row' },
      make('input', {
        type: 'checkbox',
        checked: settings.book.show,
        onchange: () => $('journalShow').click(),
      }),
      'Show trades from the journal',
    ),
    check('exMarks', 'Marks where you bought and sold'),
    make('div', { className: 'deeper' }, check('exLabels', 'Labels')),
    check('exWide', 'Extended price lines across the entire chart width'),
    choice('Labels stand at the', 'exSide', [
      ['right', 'Right'],
      ['left', 'Left'],
    ]),
    paint(['orderPos', 'Position'], ['orderSl', 'SL and BE'], ['orderTp', 'TP'], ['orderWait', 'Waiting orders']),
  ],
};

export const chartTopics = [symbol, status, scales, canvas, trading];
