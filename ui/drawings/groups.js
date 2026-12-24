/* How the tools are grouped in the toolbar. */

/* ---- the groups on the left, in the order of the bar ---- */
export const TOOL_GROUPS = [
  [
    'lines',
    'Lines',
    [
      ['Lines', ['trend', 'ray', 'info', 'extended', 'angle', 'hline', 'hray', 'vline', 'crossline']],
      ['Channels', ['channel', 'regression', 'flat', 'disjoint']],
      ['Pitchforks', ['pitchfork', 'schiff', 'schiff2', 'inside']],
    ],
  ],
  [
    'fib',
    'Fibonacci and Gann',
    [
      [
        'Fibonacci',
        [
          'fib',
          'fibext',
          'fibchannel',
          'fibtime',
          'fibfan',
          'fibtime3',
          'fibcircles',
          'fibspiral',
          'fibarcs',
          'fibwedge',
          'pitchfan',
        ],
      ],
      ['Gann', ['gannbox', 'gannfixed', 'gannsquare', 'gannfan']],
    ],
  ],
  [
    'patterns',
    'Patterns',
    [
      ['Chart patterns', ['xabcd', 'cypher', 'headshoulders', 'abcd', 'tripattern', 'drives']],
      ['Elliott waves', ['impulse', 'correction', 'wavetriangle', 'double', 'triple']],
      ['Cycles', ['cyclic', 'timecycles', 'sine']],
    ],
  ],
  [
    'forecast',
    'Forecast and measure',
    [
      ['Forecast', ['long', 'short', 'forecast', 'barspattern', 'ghost', 'sector']],
      ['Volume', ['avwap', 'range']],
      ['Measure', ['prices', 'dates', 'pricedate']],
    ],
  ],
  [
    'brush',
    'Brushes and shapes',
    [
      ['Brushes', ['brush', 'marker']],
      ['Arrows', ['arrowmark', 'arrow', 'up', 'down', 'leftmark', 'rightmark']],
      ['Shapes', ['rect', 'rotated', 'path', 'circle', 'ellipse', 'polyline', 'triangle', 'arc', 'curve', 'curve2']],
    ],
  ],
  [
    'text',
    'Text and notes',
    [
      [
        'Text and notes',
        ['note', 'sticky', 'pricenote', 'pin', 'table', 'callout', 'comment', 'pricelabel', 'signpost', 'flag'],
      ],
    ],
  ],
];

export const SIGNS = [...'👍👎✅❌⭐🔥💰🎯🚀📈📉⚠🛑💡❓❗🐂🐻👀💪🙏😀😎😬😱🤔'].filter(c => c !== '\ufe0f');

export const STARRED = ['trend', 'hline', 'hray', 'long', 'short', 'range', 'prices', 'dates', 'rect', 'path'];
