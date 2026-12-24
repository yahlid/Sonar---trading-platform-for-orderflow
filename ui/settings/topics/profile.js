/* The volume profile of the chart. */

import { button, make } from '../../common/dom.js';
import { check, choice, num, range, seg3 } from '../../common/fields.js';
import { part } from '../../drawings/settings.js';
import { options } from '../../state.js';
import { alone, changed, head, hue, paint, row, tick } from '../rows.js';

const USUAL = [68, 70, 80]; // shares of the volume that people use for the value area

const valueRow = () =>
  row(
    'Value area (%)',
    make(
      'span',
      { className: 'seg small' },
      ...USUAL.map(n =>
        button(
          `${n}`,
          () => {
            options.profVa = n;
            changed();
          },
          { ariaPressed: options.profVa === n, title: `${n}% of the volume` },
        ),
      ),
    ),
    alone('Value area in percent', num('profVa', 'Value area in percent')),
  );

/* Which bars it counts, and the number that goes with some of the choices. */
const spanRows = () => [
  choice(
    'Counts',
    'profFrom',
    [
      ['screen', 'What is on screen'],
      ['day', 'The last day on screen'],
      ['prior', 'The day before it'],
      ['last', 'The last days together'],
      ['days', 'Every day by itself'],
      ['weeks', 'Every week by itself'],
      ['bars', 'Every group of bars by itself'],
    ],
    changed,
  ),
  ...(options.profFrom === 'last' ? [num('profDays', 'How many days')] : []),
  ...(options.profFrom === 'bars' ? [num('profEvery', 'Bars in a group')] : []),
];

const rowRows = () => [
  choice(
    'Rows',
    'profBy',
    [
      ['auto', 'Automatic'],
      ['rows', 'Number of rows'],
      ['ticks', 'Ticks per row'],
    ],
    changed,
  ),
  ...(options.profBy === 'rows' ? [num('profCount', 'Number of rows')] : []),
  ...(options.profBy === 'ticks' ? [num('profRow', 'Ticks per row')] : []),
];

const lineRows = () => [
  head('Value area and POC'),
  valueRow(),
  tick('profVah', 'Value area high', hue('profVah', 'Value area high', 'profVahW', 'profVahD')),
  tick('profVal', 'Value area low', hue('profVal', 'Value area low', 'profValW', 'profValD')),
  tick('profPoc', 'POC', hue('profPoc', 'POC', 'profPocW', 'profDash')),
  choice('Lines go', 'profCarry', [
    ['own', 'As far as the profile'],
    ['all', 'Across the chart'],
    ['touch', 'Until the price comes back'],
  ]),
  check('profBox', 'Shade the value area'),
  check('profTag', 'Prices at POC, VAH and VAL'),
  check('profAxis', 'Prices on the price scale'),
  check('profDevPoc', 'How the POC moved'),
  check('profDevVa', 'How the value area moved'),
];

const profile = {
  id: 'profile',
  name: 'Volume profile',
  icon: 'profile',
  on: 'profile',
  in: ['bars'],
  ind: true,
  help: 'Volume at every price on one side of the line, delta on the other. For a stretch you choose yourself, use Fixed range volume profile on the left.',
  rows: () => [
    seg3('Show', 'profLook', [
      ['both', 'Volume and delta'],
      ['volume', 'Volume'],
      ['delta', 'Delta'],
      ['split', 'Bought and sold'],
    ]),
    ...lineRows(),
    head('Size and place'),
    ...spanRows(),
    choice('Place', 'profPlace', [
      ['left', 'Left edge'],
      ['right', 'Right edge'],
      ['start', 'Where the day starts'],
    ]),
    range('profWidth', 'Width', 1),
    choice('Delta goes', 'profSide', [
      ['left', 'Beside the volume'],
      ['over', 'On top of the volume'],
    ]),
    range('profDelta', 'Delta width', 5),
    head('Rows'),
    ...rowRows(),
    check('profNums', 'Numbers in the rows'),
    choice('Numbers as', 'profNumOf', [
      ['contracts', 'Contracts'],
      ['share', '% of all volume'],
    ]),
    check('profGap', 'Space between the rows'),
    check('profLine', 'Outline'),
    check('profNodes', 'Mark busy and thin prices (HVN, LVN)'),
    check('profSum', 'Total volume and delta'),
    range('profSoft', 'Smooth the shape', 1),
    part(
      'profile',
      'Only some trades',
      num('profMin', 'From (contracts, 0 = all)'),
      num('profMax', 'Up to (0 = no limit)'),
    ),
    head('Colors'),
    check('sideColor', 'Color the volume by the stronger side'),
    paint(
      ['profValue', 'Value area'],
      ['profOut', 'Outside it'],
      ['profBuy', 'Delta, bought'],
      ['profSell', 'Delta, sold'],
    ),
    range('profAlpha', 'Strength', 0.05),
  ],
};

export const profileTopics = [profile];
