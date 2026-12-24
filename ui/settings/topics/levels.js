/* Prices that matter: VWAP, key levels, open single prints, TPO. */

import { syncTime } from '../../app/clock.js';
import { resetView } from '../../app/toolbar.js';
import { check, choice, dashes, num, number, range } from '../../common/fields.js';
import { part } from '../../drawings/settings.js';
import { rebuild } from '../../market/bars.js';
import { options } from '../../state.js';
import { paint } from '../rows.js';

const levelRows = () => [
  check('lvPrior', 'Prior day high, low and close'),
  check(
    'lvValue',
    'Prior day value area and POC',
    'From the TPO profile of the day session: where 70% of the time was spent',
  ),
  check('lvNight', 'Overnight high and low', 'From 18:00 New York time until the day session opens'),
  check('lvOpen', 'Open and first hour'),
  ...(options.view === 'flow' ? [check('lvVwap', 'VWAP', 'Average price paid since 18:00 New York time')] : []),
  check('lvNext', 'Name the next one off screen'),
  part(
    'levels',
    'Look',
    check('lvNames', 'Names'),
    check('lvPrice', 'Price behind the name'),
    range('lvWidth', 'Thickness', 0.5),
    dashes('lvDash', 'Line'),
  ),
  paint(['levels', 'Lines']),
];

const vwap = {
  id: 'vwap',
  name: 'VWAP',
  icon: 'vwap',
  on: 'vwap',
  in: ['bars'],
  ind: true,
  help: 'The average price paid, weighted by contracts.',
  rows: () => [
    choice(
      'Starts at',
      'vwapFrom',
      [
        ['full', 'Session, 18:00 NY'],
        ['day', 'Day open, 9:30 NY'],
        ['week', 'Start of the week'],
      ],
      () => rebuild(),
    ),
    range('vwapWidth', 'Thickness', 0.1),
    dashes('vwapDash', 'Line'),
    check('vwapTag', 'Price on the scale'),
    part(
      'vwap',
      'Bands',
      check('bands', 'Show bands'),
      num('bandN', 'How many on each side'),
      num('bandDev', 'Deviations for each', 0.1),
      check('bandFill', 'Fill them'),
    ),
    paint(['vwap', 'Line']),
  ],
};

const levels = {
  id: 'levels',
  name: 'Key levels',
  icon: 'levels',
  on: () => (options.view === 'flow' ? 'flowLevels' : 'levels'),
  in: ['bars', 'flow'],
  ind: true,
  rows: levelRows,
};

const singles = {
  id: 'singles',
  name: 'Open single prints',
  icon: 'prints',
  on: 'singles',
  in: ['bars'],
  ind: true,
  help: 'Prices where only one 30-minute period traded on an earlier day, as far as later trading has left them open.',
  rows: () => [
    check('singOld', 'Also those closed later'),
    num('tpoRow', 'Ticks per row (0 = auto)'),
    range('singAlpha', 'Strength', 0.01),
    paint(['singles', 'Zones']),
  ],
};

const tpo = {
  id: 'tpo',
  name: 'TPO profile',
  icon: 'tpo',
  in: ['tpo'],
  rows: () => [
    choice(
      'Session',
      'tpoDay',
      [
        ['rth', 'Day session'],
        ['full', 'Full 23 hours'],
      ],
      () => {
        resetView();
        syncTime();
      },
    ),
    number(
      'Ticks per row (0 = auto)',
      () => options.tpoRow,
      v => {
        options.tpoRow = Math.round(v);
        resetView();
      },
      0,
    ),
    choice('Look', 'tpoLook', [
      ['auto', 'Letters when they fit'],
      ['letters', 'Letters'],
      ['blocks', 'Blocks'],
    ]),
    check('tpoSplit', 'Spread letters by time'),
    check('tpoExtend', 'Extend single prints until traded'),
    part(
      'tpo',
      'POC and value area',
      num('tpoVa', 'Value area in %'),
      check('tpoBox', 'Shade the value area'),
      check('tpoLine', 'Carry the POC until traded'),
    ),
    part('tpo', 'Marks beside it', check('tpoHour', 'First hour'), check('tpoEnds', 'Open and close')),
    paint(
      ['tpoIn', 'In value'],
      ['tpoOut', 'Outside value'],
      ['tpoSingle', 'Single prints'],
      ['tpoPoc', 'POC'],
      ['tpoTail', 'Tails'],
      ['tpoValue', 'Value area'],
    ),
  ],
};

export const levelTopics = [vwap, levels, singles, tpo];
