/* The heatmap: its style, the waiting orders, the bubbles and what lies around them. */

import { SIDES, check, choice, num, number, range, seg3, slider } from '../../common/fields.js';
import { part } from '../../drawings/settings.js';
import { setLeast } from '../../heatmap/size-filter.js';
import { leastOf } from '../../options.js';
import { options } from '../../state.js';
import { lookMenu } from '../colors.js';
import { paint } from '../rows.js';

const looks = { id: 'looks', name: 'Heatmap style', icon: 'colors', in: ['flow'], rows: () => lookMenu() };

const orders = {
  id: 'orders',
  name: 'Limit orders',
  icon: 'orders',
  in: ['flow'],
  rows: () => [
    slider('Brightness', 'gain', -1.5, 1.5, 0.1),
    slider('Auto hides', 'cut', 0, 0.98, 0.02, () => setLeast('orders', 0)),
    number(
      'Show from (contracts, 0 = auto)',
      () => leastOf('orders'),
      v => setLeast('orders', v),
      0,
    ),
    check('thick', 'Widen thin bands', 'Large orders stay visible when many prices are on screen'),
    check('extend', 'Carry orders past the last trade', 'Shows the orders waiting now up to the right edge'),
    check('waiting', 'Orders waiting now, by price'),
    check('traded', 'Traded on screen, by price'),
  ],
};

const dots = {
  id: 'dots',
  name: 'Bubbles',
  icon: 'bubbles',
  in: ['flow'],
  rows: () => [
    choice('Show', 'show', [
      ['all', 'All trades'],
      ['large', 'Large only'],
      ['none', 'Off'],
    ]),
    number(
      'Show from (contracts, 0 = auto)',
      () => leastOf('bubbles'),
      v => setLeast('bubbles', v),
      0,
    ),
    seg3('Side', 'dotSide', SIDES),
    choice('Look', 'dots', [
      ['solid', 'One color'],
      ['blend', 'Blended color'],
      ['split', 'Split in two'],
      ['pie', 'Pie'],
      ['glossy', 'Glossy'],
    ]),
    slider('Size', 'dotScale', 0.4, 3, 0.1),
    ...(options.dots === 'solid' ? [range('dotAlpha', 'Strength', 0.05)] : []),
    check('dotText', 'Show sizes on large bubbles'),
    num('dotNum', 'Number size'),
    part(
      'dots',
      'Grouping',
      choice(
        'Group trades',
        'join',
        [
          ['smart', 'If they overlap'],
          ['price', 'At the same price'],
          ['time', 'By time'],
          ['volume', 'By volume'],
        ],
        () => {
          options.joinSize = 0;
        },
      ),
      number(
        'Group size (0 = auto)',
        () => options.joinSize,
        v => (options.joinSize = v),
        0,
        1,
      ),
    ),
    paint(['dotBuy', 'Bought'], ['dotSell', 'Sold']),
  ],
};

const best = {
  id: 'best',
  name: 'Price line and volume',
  icon: 'indicators',
  in: ['flow'],
  rows: () => [
    choice('Best bid and ask', 'best', [
      ['filled', 'Filled'],
      ['steps', 'Steps'],
      ['smooth', 'Smooth line'],
      ['none', 'Hidden'],
    ]),
    choice('Volume', 'pane', [
      ['solid', 'Stronger side'],
      ['net', 'Shaded by side'],
      ['stack', 'Both sides'],
      ['split', 'Bought up, sold down'],
      ['none', 'Off'],
    ]),
    check('paneIn', 'Volume inside the chart'),
    paint(['bestBid', 'Best bid'], ['bestAsk', 'Best ask']),
  ],
};

const marks = {
  id: 'marks',
  name: 'Large order events',
  icon: 'events',
  on: 'marks',
  in: ['flow'],
  ind: true,
  help: 'What happened to the largest waiting orders. × pulled: gone without trading. ✓ filled: used up by trades. Tent shape: possible iceberg, the number is what traded there while the size kept coming back. The feed shows the total size per price and not who placed it, so these are estimates.',
  rows: () => [
    check('markIce', 'Possible icebergs'),
    check('markFill', 'Filled'),
    check('markPull', 'Pulled'),
    check('markAdd', 'Placed'),
    number(
      'At least (contracts, 0 = auto)',
      () => options.markSize,
      v => (options.markSize = Math.round(v)),
      0,
    ),
    number(
      'Pulled within (ticks, 0 = any)',
      () => options.markNear,
      v => (options.markNear = Math.round(v)),
      0,
    ),
    num('markNum', 'Size of the marks'),
    paint(['evIce', 'Icebergs'], ['evFill', 'Filled'], ['evPull', 'Pulled'], ['evAdd', 'Placed']),
  ],
};

const heat = {
  id: 'heat',
  name: 'Heatmap in the back',
  icon: 'heat',
  on: 'heat',
  in: ['bars'],
  ind: true,
  rows: () => [
    slider('Brightness', 'gain', -1.5, 1.5, 0.1),
    range('heatAlpha', 'Strength', 0.05),
    slider('Auto hides', 'cut', 0, 0.98, 0.02, () => setLeast('orders', 0)),
    number(
      'Limit orders from (0 = auto)',
      () => leastOf('orders'),
      v => setLeast('orders', v),
      0,
    ),
    check('thick', 'Widen thin bands'),
    paint(['heat0', 'Least'], ['heat1', 'Some'], ['heat2', 'More'], ['heat3', 'Most']),
  ],
};

export const heatTopics = [looks, orders, dots, best, marks, heat];
