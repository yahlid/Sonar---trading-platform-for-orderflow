/* The colors that come with the app. */

import { light, mix } from '../common/colors.js';

export const THEMES = {
  'Dark theme': {
    bg: '#0c0c0d',
    text: '#e8e8ea',
    buy: '#1fc82c',
    sell: '#9a45e8',
    mark: '#7cf27a',
    cool: '#22d3d8',
    extra: '#e020d8',
    heat0: '#050506',
    heat1: '#2a1050',
    heat2: '#7a2be0',
    heat3: '#c99bff',
  },
  'Light theme': {
    bg: '#ffffff',
    text: '#1d2126',
    buy: '#12963a',
    sell: '#7c35d6',
    mark: '#a86f00',
    cool: '#0b7f98',
    extra: '#c01fb4',
    heat0: '#ffffff',
    heat1: '#dccff5',
    heat2: '#9a5ae6',
    heat3: '#43108f',
  },
};

/* Heatmap styles. Each has its own way of drawing and its own colors. On the light theme they get lighter ones. */
export const LOOKS = {
  bookmap: {
    name: 'Bookmap style',
    pre: 'bk',
    bend: 1,
    over: 0.2,
    set: {
      dots: 'solid',
      join: 'smart',
      show: 'all',
      best: 'filled',
      waiting: true,
      traded: true,
      pane: 'solid',
      paneIn: true,
      extend: true,
      flowGrid: true,
      dotScale: 2,
      cut: 0.86,
    },
    heat: ['#12384c', '#0f5f88', '#4fa9d6', '#f1f3e4', '#ffe733', '#ff7a0a', '#e81a0c'],
    onLight: { heat: ['#dcebf4', '#a6cfe6', '#4c9fd0', '#f2dc6a', '#f7b500', '#ff7a0a', '#d8160a'] },
    c: {
      bg: '#0c0c0d',
      line: '#8d9a9e',
      text: '#e6ebec',
      dim: '#97a4a8',
      bestBid: '#35c777',
      bestAsk: '#ee4f40',
      dotBuy: '#33c774',
      dotSell: '#e5483b',
      dotMix: '#c9b25a',
      volUp: '#3cc47c',
      volDown: '#c94a3d',
      bookBid: '#27a862',
      bookAsk: '#cf4335',
      cvdUp: '#37cf73',
      cvdDown: '#ec5140',
      cvdSplit: '#f3f0d8',
      absBuy: '#6df08e',
      absSell: '#ff85dc',
      evAdd: '#d7e3e6',
      evPull: '#ffd84a',
      evFill: '#7fe3ff',
      evIce: '#c9b8ff',
      tagUp: '#2fbf6d',
      tagDown: '#e5483b',
    },
  },
  atas: {
    name: 'ATAS style',
    pre: 'at',
    bend: 1.15,
    set: {
      dots: 'pie',
      join: 'smart',
      show: 'large',
      best: 'steps',
      waiting: false,
      traded: false,
      pane: 'none',
      paneIn: false,
      extend: false,
      flowGrid: true,
      dotScale: 1.2,
      cut: 0.5,
    },
    bids: ['#16161d', '#0c1c5c', '#1c7a55', '#4fd44c'],
    asks: ['#16161d', '#4a0f22', '#96142a', '#e01c2c'],
    onLight: {
      bids: ['#ffffff', '#cfdcf7', '#6fbf98', '#1f9a3c'],
      asks: ['#ffffff', '#f7cdd6', '#e06a80', '#c01028'],
    },
    c: {
      bg: '#16161d',
      line: '#b9bac6',
      text: '#e2e3e8',
      dim: '#9a9ba8',
      bestBid: '#5b93dd',
      bestAsk: '#f03355',
      dotBuy: '#93b4dc',
      dotSell: '#e8284a',
      dotMix: '#b98aa6',
      volUp: '#93b4dc',
      volDown: '#e8284a',
      bookBid: '#2f9c55',
      bookAsk: '#c01f35',
      cvdUp: '#1fa38a',
      cvdDown: '#e8284a',
      cvdSplit: '#f0e6b0',
      absBuy: '#5fe06a',
      absSell: '#ff7ad9',
      evAdd: '#d9dae4',
      evPull: '#ffd84a',
      evFill: '#7fd8ff',
      evIce: '#c9b8ff',
      tagUp: '#93b4dc',
      tagDown: '#e8284a',
    },
  },
  deep: {
    name: 'DeepCharts style',
    pre: 'dc',
    bend: 1.1,
    set: {
      dots: 'glossy',
      join: 'time',
      show: 'all',
      best: 'smooth',
      waiting: true,
      traded: false,
      pane: 'net',
      paneIn: false,
      extend: true,
      flowGrid: false,
      dotScale: 0.8,
      cut: 0.5,
    },
    bids: ['#000000', '#07300f', '#0fa61d', '#4dff2e'],
    asks: ['#000000', '#25104a', '#7424d8', '#cf9dff'],
    onLight: {
      bids: ['#ffffff', '#c9efcd', '#4fc85a', '#0c8a1a'],
      asks: ['#ffffff', '#e2d2fa', '#a566ec', '#5c12b8'],
    },
    c: {
      bg: '#000000',
      line: '#3a3a42',
      text: '#f0f0f2',
      dim: '#a6a6ae',
      bestBid: '#23d62c',
      bestAsk: '#8b3cf0',
      dotBuy: '#19cdd2',
      dotSell: '#df1fd6',
      dotMix: '#e9eef0',
      volUp: '#1fc82c',
      volDown: '#9a5fe0',
      bookBid: '#12b522',
      bookAsk: '#7420d4',
      cvdUp: '#23d62c',
      cvdDown: '#a35cf5',
      cvdSplit: '#f5f5f5',
      absBuy: '#f2ff3d',
      absSell: '#ff9a2e',
      evAdd: '#e4e4ea',
      evPull: '#ffd23a',
      evFill: '#59d9ff',
      evIce: '#ffffff',
      tagUp: '#1fc82c',
      tagDown: '#8b3cf0',
    },
  },
  mine: {
    name: 'Colors of the theme',
    pre: '',
    bend: 1,
    set: {
      dots: 'blend',
      join: 'price',
      show: 'all',
      best: 'steps',
      waiting: false,
      traded: false,
      pane: 'split',
      paneIn: false,
      extend: true,
      flowGrid: true,
      dotScale: 1,
      cut: 0.6,
    },
  },
};

/* Every color, and how it follows from the theme until you change it. The frame of the program first. */
export const FRAME = {
  app: q => mix(q.bg, q.text, 0.085),
  panel: q => mix(q.bg, q.text, 0.145),
  edge: q => mix(q.bg, q.text, 0.2),
  uiText: q => q.text,
  uiDim: q => mix(q.bg, q.text, 0.64),
  accent: q => mix(q.bg, q.text, 0.88),
  notice: q => q.mark,
};

export const COLORS = {
  ...FRAME,

  // Chart
  bg: q => q.bg,
  bg2: q => mix(q.bg, light(q.bg) ? '#8a8a8a' : '#000000', light(q.bg) ? 0.25 : 0.55),
  line: q => mix(q.bg, q.text, 0.09),
  gridV: q => mix(q.bg, q.text, 0.09),
  breaks: q => mix(q.bg, q.cool, 0.6),
  water: q => mix(q.bg, q.text, 0.07),
  scaleLine: q => mix(q.bg, q.text, 0.13),
  text: q => q.text,
  dim: q => mix(q.bg, q.text, 0.62),
  cross: q => mix(q.bg, q.text, 0.5),
  crossTag: q => mix(q.bg, q.text, 0.78),
  tagUp: q => q.buy,
  tagDown: q => q.sell,
  priceLine: q => mix(q.bg, q.text, 0.62),
  prevClose: q => mix(q.bg, q.text, 0.7),
  highLow: q => q.cool,
  bidLine: q => q.buy,
  askLine: q => q.sell,
  draw: q => q.cool,

  // Candles
  upBody: q => q.buy,
  downBody: q => q.sell,
  upEdge: q => q.buy,
  downEdge: q => q.sell,
  upWick: q => q.buy,
  downWick: q => q.sell,
  closeLine: q => q.cool,

  // Footprint
  footSell: q => q.sell,
  footBuy: q => q.buy,
  footSellImb: q => q.sell,
  footBuyImb: q => q.buy,
  footText: q => q.text,
  footRow: q => q.bg,
  footPoc: q => q.mark,

  // Order-flow events
  bigBuy: q => q.buy,
  bigSell: q => (light(q.bg) ? '#d42a2a' : '#f03a3a'),
  stackBuy: q => q.buy,
  stackSell: q => q.sell,
  absBuy: q => mix(q.buy, q.text, 0.25),
  absSell: q => mix(q.sell, q.text, 0.25),
  open: q => q.cool,
  alert: q => q.mark,

  // Your orders
  orderPos: () => '#187a4a',
  orderSl: () => '#c4552f',
  orderTp: () => '#b23a69',
  orderWait: () => '#3b6ea8',

  // Profile and levels
  profBuy: q => q.buy,
  profSell: q => q.sell,
  profValue: () => '#e8641e',
  profOut: q => (light(q.bg) ? '#ecc22f' : '#f3dc62'),
  profPeak: q => (light(q.bg) ? '#c01818' : '#f0281c'),
  profThin: q => (light(q.bg) ? '#a3801a' : '#a8741c'),
  profSecond: q => q.cool,
  profPoc: q => q.extra,
  profVah: q => (light(q.bg) ? '#c01818' : '#e02a2a'),
  profVal: q => (light(q.bg) ? '#a8820a' : '#e8d24a'),
  vwap: q => q.extra,
  levels: q => q.cool,
  singles: q => q.mark,

  // Heatmap in the colors of the theme
  heat0: q => q.heat0,
  heat1: q => q.heat1,
  heat2: q => q.heat2,
  heat3: q => q.heat3,
  bestBid: q => q.buy,
  bestAsk: q => q.sell,
  dotBuy: q => q.buy,
  dotSell: q => q.sell,
  dotMix: q => mix(q.buy, q.sell, 0.5),
  bookBid: q => q.buy,
  bookAsk: q => q.sell,
  evAdd: q => q.text,
  evPull: q => q.mark,
  evFill: q => q.cool,
  evIce: q => q.extra,

  // TPO
  tpoIn: q => q.text,
  tpoOut: q => mix(q.bg, q.text, 0.62),
  tpoTail: q => q.cool,
  tpoSingle: q => q.mark,
  tpoPoc: q => q.mark,
  tpoValue: q => q.cool,
  tpoHour: q => q.extra,

  // Below the chart
  volUp: q => q.buy,
  volDown: q => q.sell,
  deltaUp: q => q.buy,
  deltaDown: q => q.sell,
  cvdUp: q => q.buy,
  cvdDown: q => q.sell,
  cvdSplit: q => q.text,

  // DOM and tape
  domBid: q => q.buy,
  domAsk: q => q.sell,
  domBought: q => q.buy,
  domSold: q => q.sell,
  domPrice: q => mix(q.bg, q.text, 0.62),
  domLast: q => q.text,
  tapeBuy: q => q.buy,
  tapeSell: q => q.sell,

  // News
  newsHigh: q => q.mark,
  newsOther: q => q.cool,
};

/* What the heatmap styles have in common on the light theme. Their other colors only change a little there. */
const ON_LIGHT = {
  bg: '#ffffff',
  line: '#8a949a',
  text: '#1d2126',
  dim: '#5d666c',
  dotMix: '#a8925a',
  cvdSplit: '#55503c',
  absBuy: '#0f8a38',
  absSell: '#b8258c',
  evAdd: '#46545a',
  evPull: '#a87400',
  evFill: '#0b7ca6',
  evIce: '#6a4bd0',
};

for (const l of Object.values(LOOKS))
  if (l.pre) {
    const has = (key, dark, onLight) => (COLORS[`${l.pre}_${key}`] = q => (light(q.bg) ? onLight : dark));
    for (const ramp of ['heat', 'bids', 'asks'])
      l[ramp]?.forEach((v, i) => has((ramp === 'heat' ? ramp : ramp.slice(0, 3)) + i, v, l.onLight[ramp][i]));
    for (const [k, v] of Object.entries(l.c))
      has(k, v, ON_LIGHT[k] || (/^book/.test(k) ? mix(v, '#ffffff', 0.4) : mix(v, '#000000', 0.12)));
  }
COLORS.bk_bg = () => palette.bg; // the same as the charts beside it

export const COLOUR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
/* The colors in use now, by name. */
export const palette = {};

/* The color of a side: up for bought, down for sold. */
export const tint = (side, up, down) => (side > 0 ? palette[up] : side < 0 ? palette[down] : palette.dim);

const BRIGHT = [
  '#f0374c',
  '#ff9517',
  '#ffe43c',
  '#46b154',
  '#12997f',
  '#12bdd4',
  '#2e68fb',
  '#6b3fb8',
  '#9a2cb0',
  '#e8276a',
];

const GREYS = Array.from({ length: 10 }, (_, i) => mix('#ffffff', '#000000', i / 9));

export const PALETTE = [
  GREYS,
  BRIGHT,
  ...[0.78, 0.6, 0.4, 0.2].map(k => BRIGHT.map(c => mix(c, '#ffffff', k))),
  ...[0.24, 0.48].map(k => BRIGHT.map(c => mix(c, '#000000', k))),
];

/* The color of one line of your own indicators. */
export const hueOf = (ind, s) => ind.colors[s.name] || s.color || palette.accent;
