/* Marks for what large traders do: footprint, imbalances, big trades, absorption. */

import { make } from '../../common/dom.js';
import { SIDES, check, choice, num, number, range, seg3, slider } from '../fields.js';
import { part } from '../../common/controls.js';
import { habit } from '../../market/absorption.js';
import { rebuild } from '../../market/bars.js';
import { options } from '../../state.js';
import { bigRow, paint } from '../rows.js';

const foot = {
  id: 'foot',
  name: 'Footprint',
  icon: 'foot',
  on: 'footprint',
  in: ['bars'],
  help: 'Shows when you zoom in with the wheel.',
  rows: () => [
    choice('Numbers', 'footStyle', [
      ['split', 'Sold × bought'],
      ['delta', 'Delta'],
      ['total', 'Total volume'],
    ]),
    choice('Shading', 'footColor', [
      ['bars', 'Size bars'],
      ['volume', 'By volume'],
      ['delta', 'By delta'],
      ['none', 'Numbers only'],
    ]),
    range('footAlpha', 'Shading strength', 0.05),
    choice('Under each bar', 'footSum', [
      ['none', 'Nothing'],
      ['delta', 'Delta'],
      ['volume', 'Volume'],
      ['both', 'Delta and volume'],
    ]),
    part(
      'foot',
      'Rows',
      num('rows', 'Ticks per row (0 = auto)'),
      num('footSize', 'Number size'),
      range('footOpen', 'Opens at a bar width of', 2),
      check('footZero', 'Show zeros'),
    ),
    part(
      'foot',
      'Busiest price and value area',
      check('footBox', 'Box around the busiest price'),
      check('footValue', 'Value area beside each bar'),
    ),
    paint(
      ['footBuy', 'Bought'],
      ['footSell', 'Sold'],
      ['footText', 'Numbers'],
      ['footPoc', 'Busiest price'],
      ['footRow', 'Rows'],
    ),
  ],
};

const imb = {
  id: 'imb',
  name: 'Imbalances',
  icon: 'imb',
  on: 'imbalance',
  in: ['bars'],
  ind: true,
  help: 'One side is much larger than the other. Zoom in to see them in the footprint.',
  rows: () => [
    num('ratio', 'Ratio', 0.5),
    num('minLots', 'Smallest size (contracts)'),
    choice(
      'Compare',
      'imbWay',
      [
        ['diagonal', 'Diagonally, one row apart'],
        ['row', 'In the same row'],
      ],
      () => rebuild(),
    ),
    check('imbZero', 'Also against a zero', 'Off: a row only counts when something traded on the other side', true),
    choice('Look', 'imbLook', [
      ['fill', 'Filled'],
      ['text', 'Colored numbers'],
    ]),
    check('unfinished', 'Unfinished auctions', 'Both sides still traded at the high or low of a bar'),
    paint(['footBuyImb', 'Buying'], ['footSellImb', 'Selling'], ['open', 'Unfinished']),
  ],
};

const stack = {
  id: 'stack',
  name: 'Stacked imbalances',
  icon: 'stack',
  on: 'stacked',
  in: ['bars'],
  ind: true,
  help: 'Several imbalances on top of each other in one bar, carried on as a zone.',
  rows: () => [
    num('stack', 'Rows in a stack'),
    seg3('Side', 'stackSide', [
      ['both', 'Both'],
      ['buy', 'Buying'],
      ['sell', 'Selling'],
    ]),
    choice(
      'A zone ends',
      'stackEnd',
      [
        ['through', 'When price goes through it'],
        ['touch', 'At the first touch'],
      ],
      () => rebuild(),
    ),
    check('stackOld', 'Keep zones that have ended'),
    range('stackAlpha', 'Strength', 0.01),
    paint(['stackBuy', 'Buying'], ['stackSell', 'Selling']),
  ],
};

const big = {
  id: 'big',
  name: 'Big trades',
  icon: 'bubbles',
  on: 'big',
  in: ['bars'],
  ind: true,
  help: 'A bubble at every trade that is large for this market.',
  rows: () => [
    bigRow(),
    num('bigMost', 'Largest size (0 = no limit)'),
    seg3('Side', 'bigSide', SIDES),
    choice('Shape', 'bigShape', [
      ['circle', 'Circle'],
      ['square', 'Square'],
      ['diamond', 'Diamond'],
    ]),
    choice('Look', 'bigLook', [
      ['glow', 'Ring, the largest filled'],
      ['solid', 'Filled'],
      ['soft', 'Transparent'],
      ['ring', 'Ring'],
    ]),
    num('bigHot', 'Filled from how many times the smallest size'),
    slider('Bubble size', 'bigScale', 0.4, 2.5, 0.1),
    check('bigText', 'Contracts inside the bubble'),
    num('bigNum', 'Number size'),
    part(
      'big',
      'What counts as one trade',
      check('combine', 'Join fills of one order', 'Same side, right after each other', true),
      num('joinMs', 'Joined within (milliseconds)'),
    ),
    part(
      'big',
      'Lines and crowding',
      num('bigLine', 'Line to the right from (0 = off)'),
      make('small', { textContent: 'The line ends when the price has left and comes back to it.' }),
      check('bigAll', 'Show all, also when they are crowded'),
    ),
    paint(['bigBuy', 'Bought'], ['bigSell', 'Sold']),
  ],
};

const absorb = {
  id: 'absorb',
  name: 'Absorption',
  icon: 'absorb',
  on: 'absorb',
  in: ['bars', 'flow'],
  ind: true,
  help: 'The number is how many contracts traded into one price that did not give way. Buyers absorbed the selling when it sits below the price, sellers absorbed the buying when it sits above. A mark never changes once it is shown.',
  rows: () => [
    number(
      `Contracts (0 = auto, now ${habit().size})`,
      () => options.absSize,
      v => (options.absSize = Math.round(v)),
      0,
    ),
    number(
      'Within seconds',
      () => options.absTime,
      v => (options.absTime = v),
      1,
      1,
      600,
    ),
    number(
      'Ticks it may go past',
      () => options.absPast,
      v => (options.absPast = Math.round(v)),
      0,
      1,
      100,
    ),
    check('absHold', 'Only after the price held', 'Off: shows at once, also when the price then goes through'),
    seg3('Side', 'absSide', [
      ['both', 'Both'],
      ['buy', 'By buyers'],
      ['sell', 'By sellers'],
    ]),
    num('absNum', 'Number size'),
    check('absLine', 'Line until the price goes through'),
    paint(['absBuy', 'By buyers'], ['absSell', 'By sellers']),
  ],
};

export const tradeTopics = [foot, imb, stack, big, absorb];
