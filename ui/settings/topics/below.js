/* The parts below the chart. */

import { check, choice, num, number, range } from '../fields.js';
import { part } from '../../common/controls.js';
import { options } from '../../state.js';
import { paint } from '../rows.js';

const volume = {
  id: 'volume',
  name: 'Volume',
  icon: 'volume',
  on: 'volume',
  in: ['bars'],
  ind: true,
  rows: () => [
    choice('Color by', 'volBy', [
      ['direction', 'Up or down bar'],
      ['delta', 'Stronger side'],
      ['split', 'Bought and sold'],
    ]),
    num('volAvg', 'Average of bars (0 = off)'),
    check('volNums', 'Numbers when zoomed in'),
    range('volSize', 'Height', 0.1),
    paint(['volUp', 'Up bar'], ['volDown', 'Down bar']),
  ],
};

const delta = {
  id: 'delta',
  name: 'Delta',
  icon: 'delta',
  on: 'delta',
  in: ['bars'],
  ind: true,
  help: 'Bought minus sold in each bar.',
  rows: () => [
    choice('Look', 'deltaLook', [
      ['bars', 'Bars'],
      ['range', 'Bars with highest and lowest'],
    ]),
    choice('Shown as', 'deltaOf', [
      ['contracts', 'Contracts'],
      ['share', '% of the volume'],
    ]),
    check('deltaNums', 'Numbers when zoomed in'),
    range('deltaSize', 'Height', 0.1),
    paint(['deltaUp', 'Positive'], ['deltaDown', 'Negative']),
  ],
};

const cvd = {
  id: 'cvd',
  name: 'CVD',
  icon: 'cvd',
  on: 'cvd',
  in: ['bars', 'flow'],
  ind: true,
  help: 'Cumulative delta: everything bought minus everything sold. If price makes a new high and CVD does not, buyers are getting weaker.',
  rows: () => [
    choice('Start from zero at', 'cvdFrom', [
      ['full', 'Session, 18:00 NY'],
      ['day', 'Day open'],
      ['screen', 'Left edge'],
    ]),
    choice('Look', 'cvdLook', [
      ['line', 'Line'],
      ['area', 'Filled'],
    ]),
    check(
      'cvdRing',
      'Ring with the value',
      'Fills to the right when more was bought, to the left when more was sold. Full is the highest or lowest CVD on screen',
    ),
    number(
      'Smallest trade counted',
      () => options.cvdMin,
      v => (options.cvdMin = Math.round(v)),
      0,
    ),
    range('cvdWidth', 'Thickness', 0.1),
    range('cvdSize', 'Height', 0.1),
    part(
      'cvd',
      'Where price and CVD disagree',
      check('cvdSplit', 'Mark it', 'Price makes a higher high but CVD a lower one, or the reverse at lows'),
      check('cvdPrice', 'Also on the price'),
      check('cvdWords', 'In words'),
      number(
        'Minutes each side of a swing',
        () => options.splitMin,
        v => (options.splitMin = v),
        1,
        1,
        60,
      ),
    ),
    paint(['cvdUp', 'Above zero'], ['cvdDown', 'Below zero'], ['cvdSplit', 'Disagreement']),
  ],
};

const stats = {
  id: 'stats',
  name: 'Bar statistics',
  icon: 'stats',
  on: 'stats',
  in: ['bars'],
  ind: true,
  help: 'A table under the bars. Zoom in to read it.',
  rows: () => [
    check('stVol', 'Volume'),
    check('stBuy', 'Bought'),
    check('stSell', 'Sold'),
    check('stDelta', 'Delta'),
    check('stPct', 'Delta in % of the volume'),
    check('stMax', 'Highest delta'),
    check('stMin', 'Lowest delta'),
    check('stCvd', 'CVD'),
    check('stTrades', 'Number of trades'),
    check('stColor', 'Color the delta'),
    num('statNum', 'Number size'),
    range('statSize', 'Height', 0.1),
  ],
};

export const belowTopics = [volume, delta, cvd, stats];
