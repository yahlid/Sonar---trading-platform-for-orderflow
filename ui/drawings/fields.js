/* What can be set on a drawing. */

import { clamp } from '../common/math.js';
import { TOOL } from './tools.js';
import { newProfile } from '../options.js';
import { COLOUR, palette } from '../theme/palettes.js';

export const HAND = new Set(['cross', 'arrowhead', 'eraser']);
export const DASH = [[], [7, 5], [1.5, 4]];
/* ---- what can be changed ---- */
export const FIELD = {
  color: ['Color', 'color'],
  fill: ['Fill color', 'color'],
  ink: ['Text color', 'color'],
  width: ['Thickness', 'range', 1, 24, 1],
  dash: [
    'Line',
    'choice',
    [
      [0, 'Solid'],
      [1, 'Dashed'],
      [2, 'Dotted'],
    ],
  ],
  alpha: ['Fill strength', 'range', 0, 0.6, 0.02],
  left: ['Extend to the left', 'check'],
  right: ['Extend to the right', 'check'],
  arrow: ['Arrow at the end', 'check'],
  label: ['Show the value', 'check'],
  prices: ['Show prices', 'check'],
  flip: ['Turn around', 'check'],
  middle: ['Middle line', 'check'],
  grid: ['Grid', 'check'],
  fan: ['Fan', 'check'],
  arcs: ['Arcs', 'check'],
  closed: ['Close the shape', 'check'],
  bold: ['Bold', 'check'],
  back: ['Background', 'check'],
  bands: ['Bands', 'check'],
  money: ['Show the money', 'check'],
  profPoc: ['POC', 'check'],
  profVah: ['Value area high', 'check'],
  profVal: ['Value area low', 'check'],
  profPeaks: ['Color very busy and very thin rows', 'check'],
  profFrame: ['Box around it', 'check'],
  profLine: ['Lighter ends', 'check'],
  text: ['Text', 'text'],
  table: ['Rows, with a comma between columns', 'text'],
  size: ['Text size', 'number', 8, 60, 1],
  lots: ['Contracts', 'number', 1, 1000, 1],
  dev: ['Deviations', 'number', 0.1, 10, 0.1],
  share: ['Width in %', 'range', 5, 100, 1],
  soft: ['Strength', 'range', 0.1, 1, 0.05],
  swing: ['Swing in ticks', 'number', 0, 1000, 1],
  levels: ['Levels', 'levels'],
  profMain: [
    'Main side',
    'choice',
    [
      ['volume', 'Total volume'],
      ['trades', 'Total trades'],
      ['split', 'Bought and sold'],
      ['delta', 'Delta'],
    ],
  ],
  profOther: [
    'Other side',
    'choice',
    [
      ['delta', 'Delta'],
      ['trades', 'Total trades'],
      ['volume', 'Total volume'],
      ['none', 'Nothing'],
    ],
  ],
  profFace: [
    'Starts at',
    'choice',
    [
      ['start', 'The first line'],
      ['end', 'The second line'],
    ],
  ],
  profSide: [
    'Other side goes',
    'choice',
    [
      ['left', 'Beside the line'],
      ['over', 'On top of the main side'],
    ],
  ],
  profDelta: ['Other side width in %', 'range', 5, 200, 5],
  profVa: ['Value area in %', 'number', 10, 99, 1],
  profBy: [
    'Rows',
    'choice',
    [
      ['auto', 'Automatic'],
      ['rows', 'Number of rows'],
      ['ticks', 'Ticks per row'],
    ],
  ],
  profCount: ['Number of rows', 'number', 4, 1000, 1],
  profRow: ['Ticks per row', 'number', 0, 1000, 1],
  profMin: ['Trades from (contracts, 0 = all)', 'number', 0, 100000, 1],
  profMax: ['Trades up to (0 = no limit)', 'number', 0, 100000, 1],
  profAlpha: ['Strength', 'range', 0.1, 1, 0.05],
  profPocW: ['POC thickness', 'range', 1, 8, 1],
  profDash: [
    'Carried POC',
    'choice',
    [
      [0, 'Solid'],
      [1, 'Dashed'],
      [2, 'Dotted'],
    ],
  ],
  profVahW: ['Thickness', 'range', 1, 8, 1],
  profVahD: [
    'Line',
    'choice',
    [
      [0, 'Solid'],
      [1, 'Dashed'],
      [2, 'Dotted'],
    ],
  ],
  profValW: ['Thickness', 'range', 1, 8, 1],
  profValD: [
    'Line',
    'choice',
    [
      [0, 'Solid'],
      [1, 'Dashed'],
      [2, 'Dotted'],
    ],
  ],
  profAxis: ['Prices on the price scale', 'check'],
  profDevPoc: ['How the POC moved', 'check'],
  profDevVa: ['How the value area moved', 'check'],
  profGap: ['Space between the rows', 'check'],
  profSoft: ['Smooth the shape', 'range', 0, 8, 1],
  profNumOf: [
    'Numbers as',
    'choice',
    [
      ['contracts', 'Contracts'],
      ['share', '% of all volume'],
    ],
  ],
  profTouch: ['Carry the POC until the price comes back', 'check'],
  profBox: ['Shade the value area', 'check'],
  profNodes: ['Mark busy and thin prices (HVN, LVN)', 'check'],
  profNums: ['Numbers in the rows', 'check'],
  profTag: ['Prices at POC, VAH and VAL', 'check'],
  profSum: ['Totals below it', 'check'],
  profEdge: ['Lines at the start and end', 'check'],
  profLive: ['Keep the end at the last bar', 'check'],
  sideColor: ['Color the volume by the stronger side', 'check'],
  cValue: ['Value area', 'color', 'profValue'],
  cOut: ['Outside it', 'color', 'profOut'],
  cPoc: ['POC', 'color', 'profPoc'],
  cVah: ['Value area high', 'color', 'profVah'],
  cVal: ['Value area low', 'color', 'profVal'],
  cPeak: ['Very busy rows', 'color', 'profPeak'],
  cThin: ['Very thin rows', 'color', 'profThin'],
  cSecond: ['Other side, volume or trades', 'color', 'profSecond'],
  cBuy: ['Delta, bought', 'color', 'profBuy'],
  cSell: ['Delta, sold', 'color', 'profSell'],
  bandN: ['How many bands', 'number', 1, 3, 1],
};

const ZERO = { color: '', range: 0.14, check: false, choice: 0, number: 12, text: '', levels: [] };
export const fieldsOf = type => [...(TOOL[type].plain ? [] : ['color']), ...TOOL[type].set];

export function plainStyle(type) {
  const t = TOOL[type],
    out = { color: palette.draw || '#8fb4e0' };
  for (const k of t.set) out[k === 'table' ? 'text' : k] = ZERO[FIELD[k][1]];
  return Object.assign(out, JSON.parse(JSON.stringify(t.def)));
}

export function cleanStyle(type, s) {
  const out = plainStyle(type);
  if (!s || typeof s !== 'object') return out;
  if (type === 'range') s = newProfile(s);
  for (const k of [...fieldsOf(type), ...Object.keys(out)]) {
    const v = s[k],
      f = FIELD[k];
    if (v === undefined || (!f && k !== 'text')) continue;
    const [, kind, a, b] = f || ['', 'text'];
    if (kind === 'color') {
      if (COLOUR.test(v) || ((k === 'fill' || a) && v === '')) out[k] = v;
    } else if (kind === 'check') out[k] = !!v;
    else if (kind === 'range' || kind === 'number') {
      if (Number.isFinite(v)) out[k] = clamp(v, a, b);
    } else if (kind === 'choice') {
      if (a.some(q => q[0] === v)) out[k] = v;
    } else if (kind === 'text') out.text = String(v).slice(0, 600);
    else if (kind === 'levels' && Array.isArray(v))
      out[k] = v
        .slice(0, 30)
        .filter(l => Number.isFinite(l?.[0]) && COLOUR.test(l[1]))
        .map(l => [l[0], l[1], !!l[2]]);
  }
  return out;
}
