/* Every topic and its settings. */

import { setMute } from '../alerts/sound.js';
import { syncTime } from '../app/clock.js';
import { persist } from '../app/saved.js';
import { resetView } from '../app/toolbar.js';
import { $, button, make } from '../common/dom.js';
import { SIDES, check, choice, dashes, num, number, paint, pick, range, seg3, slider } from '../common/fields.js';
import { part } from '../drawings/settings.js';
import { setLeast } from '../heatmap/size-filter.js';
import { habit } from '../market/absorption.js';
import { rebuild } from '../market/bars.js';
import { leastOf } from '../options.js';
import { lookMenu } from './colors.js';
import { bigRow, volumeRow } from './rows.js';
import { chartTemplates } from './templates.js';
import { renderSettings } from './window.js';
import { options, settings } from '../state.js';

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

export const TOPICS = [
  { id: 'looks', name: 'Heatmap style', icon: 'colors', in: ['flow'], rows: () => lookMenu() },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    id: 'bars',
    name: 'Candles',
    icon: 'chart',
    in: ['bars'],
    rows: () => [
      choice('Style', 'style', [
        ['candles', 'Candles'],
        ['hollow', 'Hollow candles'],
        ['bars', 'OHLC bars'],
        ['line', 'Line'],
      ]),
      choice('Color by', 'colorBy', [
        ['direction', 'Up or down'],
        ['delta', 'Delta'],
      ]),
      range('barWide', 'Width', 2),
      paint(
        ['upBody', 'Up'],
        ['downBody', 'Down'],
        ['upWick', 'Up wick'],
        ['downWick', 'Down wick'],
        ['upEdge', 'Up border'],
        ['downEdge', 'Down border'],
        ['closeLine', 'Line'],
      ),
    ],
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
      choice('Of', 'profFrom', [
        ['screen', 'What is on screen'],
        ['day', 'The last day on screen'],
        ['prior', 'The day before it'],
      ]),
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
      range('profAlpha', 'Strength', 0.05),
      part(
        'profile',
        'Rows',
        num('profRow', 'Ticks per row (0 = auto)'),
        num('profMin', 'Only trades from (contracts)'),
        check('profNums', 'Numbers in the rows'),
        check('sideColor', 'Color the volume by the stronger side'),
        check('profLine', 'Outline'),
        check('profNodes', 'Mark busy and thin prices (HVN, LVN)'),
      ),
      part(
        'profile',
        'POC and value area',
        check('profPoc', 'POC line'),
        range('profPocW', 'POC thickness', 1),
        check('profArea', 'Value area lines'),
        num('profVa', 'Value area in %'),
        check('profBox', 'Shade the value area'),
        check('profExtend', 'Carry the lines across the chart'),
        dashes('profDash', 'Carried lines'),
        check('profTag', 'Prices at POC, VAH and VAL'),
        check('profSum', 'Total volume and delta'),
      ),
      paint(
        ['profValue', 'Value area'],
        ['profOut', 'Outside it'],
        ['profPoc', 'POC'],
        ['profBuy', 'Delta, bought'],
        ['profSell', 'Delta, sold'],
      ),
    ],
  },
  {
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
        ['solid', 'Filled'],
        ['soft', 'Transparent'],
        ['ring', 'Ring'],
      ]),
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    id: 'levels',
    name: 'Key levels',
    icon: 'levels',
    on: () => (options.view === 'flow' ? 'flowLevels' : 'levels'),
    in: ['bars', 'flow'],
    ind: true,
    rows: levelRows,
  },
  {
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
  },
  {
    id: 'heat',
    name: 'Heatmap behind the bars',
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
  },
  {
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
  },
  {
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
  },
  {
    id: 'cvd',
    name: 'CVD (cumulative delta)',
    icon: 'cvd',
    on: 'cvd',
    in: ['bars', 'flow'],
    ind: true,
    help: 'Everything bought minus everything sold. If price makes a new high and CVD does not, buyers are getting weaker.',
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
  },
  {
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
  },
  {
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
  },
  {
    id: 'news',
    name: 'News events',
    icon: 'news',
    on: 'news',
    in: ['bars', 'flow'],
    rows: () => [
      check('newsText', 'Name beside the line'),
      paint(['newsHigh', 'High importance'], ['newsOther', 'Others']),
    ],
  },
  {
    id: 'scale',
    name: 'Price line and scales',
    icon: 'dom',
    in: ['bars', 'flow', 'tpo'],
    rows: () => [
      check('nameTag', 'Symbol name at the last price'),
      ...(options.view === 'bars' ? [check('countdown', 'Time left in the bar')] : []),
      options.view === 'flow' ? check('flowGrid', 'Grid lines') : check('grid', 'Grid lines'),
      paint(
        ['tagUp', 'Last price, bought'],
        ['tagDown', 'Last price, sold'],
        ['crossTag', 'Crosshair labels'],
        ['bg', 'Background'],
      ),
    ],
  },
  {
    id: 'sound',
    name: 'Sound',
    icon: 'sound',
    on: { get: () => !settings.alerts.mute, set: v => setMute(!v) },
    in: ['bars', 'flow', 'tpo'],
    rows: () => [
      pick(
        'Plays for',
        () => (settings.alerts.sound === 'all' ? 'all' : 'price'),
        v => {
          settings.alerts.sound = v;
        },
        [
          ['price', 'Price and data only'],
          ['all', 'Every alert'],
        ],
      ),
      volumeRow(),
      make(
        'label',
        { className: 'row' },
        make('input', {
          type: 'checkbox',
          checked: settings.alerts.show,
          onchange(e) {
            settings.alerts.show = e.target.checked;
            persist();
          },
        }),
        'Show messages on the screen',
      ),
      button('Choose the alerts…', () => $('alertButton').click()),
    ],
  },
  {
    id: 'keep',
    name: 'Chart templates',
    icon: 'bookmark',
    in: ['bars', 'flow', 'tpo'],
    rows: () => chartTemplates(() => renderSettings()),
  },
];

export const topicsHere = () => TOPICS.filter(t => t.in.includes(options.view));

export const keyOf = t => (typeof t.on === 'function' ? t.on() : t.on);
