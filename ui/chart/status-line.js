/* The words at the top left of a chart. */

import { VIEWS } from '../app/workspaces.js';
import { putTag } from './scale.js';
import { boxed, font, rect, text } from '../common/canvas.js';
import { mix, tint } from '../common/colors.js';
import { fmt, short, signed } from '../common/format.js';
import { clamp } from '../common/math.js';
import { market } from '../market/data.js';
import { MARKETS } from '../panels/dom.js';
import { hueOf } from '../settings/hue.js';
import { chart, options } from '../state.js';
import { palette } from '../theme/palettes.js';

export function note(g, s, W, H) {
  font(g, 14);
  text(g, s, W / 2, H / 2, palette.dim, 'center');
}
/* The heatmap colors from least to most, for a share between 0 and 1. */
export const warm = k => {
  const at = clamp(k, 0, 1) * 2.999,
    i = at | 0;
  return mix(palette['heat' + i], palette['heat' + (i + 1)], at - i);
};

export const inParts = () => ['days', 'weeks', 'bars'].includes(options.profFrom);

/* A price the way this chart shows it. fmt() in draw.js always gives the exact price, for everything you can copy or type. */
export const shownAs = p => (options.digits === 'auto' ? fmt(p) : (p * chart.tick).toFixed(+options.digits));

/* ---- the status line ----
   Which market and bars this is, and the numbers under the pointer. Each part is a text or [text, color]. Details are dropped from the end when the chart is narrow.
   rows: the indicators, one below the other: {id, name, inputs, values}. more: an extra line, for a mark you point at. */
function titleHere() {
  const c = market.contract || market.root,
    n = MARKETS[market.root] || market.root;
  return `${{ contract: c, root: market.root, name: n, both: `${c}, ${n}` }[options.slName]}  ${options.view === 'bars' ? options.frame : VIEWS[options.view]}`;
}

export function legend(g, parts, w, more, rows = []) {
  const gap = 12,
    room = w - 60,
    back = options.slBack ? options.slBackA : 0;
  let x = 12,
    y = 16.5;
  parts = parts.map(p => [p].flat());
  font(g, 13, 600);
  const name = options.slTitle ? titleHere() : '',
    wide = name ? g.measureText(name).width + gap : 0;
  font(g, 12.5);
  const ws = parts.map(([s]) => g.measureText(s).width);
  while (parts.length && wide + ws.reduce((a, b) => a + b + gap, 0) > room) {
    parts.pop();
    ws.pop();
  }
  const long = wide + ws.reduce((a, b) => a + b + gap, 0);
  if (long) {
    rect(g, palette.bg, back, 6, 5, long, 22);
    font(g, 13, 600);
    text(g, name, x, y);
    x += wide;
    font(g, 12.5);
    parts.forEach(([s, col], i) => {
      text(g, s, x, y, col || palette.dim);
      x += ws[i] + gap;
    });
  } else y -= 21;
  for (const r of rows) {
    const say = [
      ...(options.slInds
        ? [[r.name, palette.text], ...(options.slInputs && r.inputs ? [[r.inputs, palette.dim]] : [])]
        : []),
      ...(options.slValues ? r.values : []),
    ];
    if (!say.length) continue;
    font(g, 11.5);
    const wide = say.map(([s]) => g.measureText(s).width);
    while (say.length > 1 && wide.reduce((a, b) => a + b + 8, 0) > room) {
      say.pop();
      wide.pop();
    }
    y += 20;
    const box = { x: 6, y: y - 10, w: wide.reduce((a, b) => a + b + 8, 4), h: 20 };
    rect(g, palette.bg, back, box.x, box.y, box.w, box.h);
    let at = 12;
    say.forEach(([s, c], i) => {
      text(g, s, at, y, c);
      at += wide[i] + 8;
    });
    chart.spots.push({ id: r.id, rank: -1, hit: (a, b) => boxed(box, a, b) });
  }
  if (more) {
    const s = more.join('   ');
    font(g, 12.5);
    y += 24;
    rect(g, palette.bg, 0.92, 6, y - 11, g.measureText(s).width + 14, 22);
    text(g, s, 12, y);
  }
}

/* The indicators on the chart that have a value to show at bar i. */
function statusRows(i) {
  if ((!options.slInds && !options.slValues) || chart.pw < 420) return [];
  const rows = [],
    b = chart.bars[i];
  if (options.vwap && chart.vwapVals && b) {
    const v = chart.vwapVals.list[i - chart.vwapVals.from];
    if (v)
      rows.push({
        id: 'vwap',
        name: 'VWAP',
        inputs: { full: 'session', day: 'day', week: 'week' }[options.vwapFrom],
        values: [[shownAs(v), palette.vwap]],
      });
  }
  if (options.profile && options.profLook !== 'delta' && chart.profNow) {
    const p = chart.profNow;
    rows.push({
      id: 'profile',
      name: 'Volume profile',
      inputs: options.profVa + '%',
      values: [
        ['POC ' + shownAs(p.poc), palette.profPoc],
        ['VAH ' + shownAs(p.vah), palette.profVah],
        ['VAL ' + shownAs(p.val), palette.profVal],
      ],
    });
  }
  for (const x of chart.inds)
    if (x.on && x.out?.pane === 'chart')
      rows.push({
        id: x,
        name: x.name,
        inputs: (x.out.inputs || []).map(q => q.value).join(' '),
        values: x.out.series
          .map(s => {
            const v = s.data[i - x.out.from];
            return (
              Number.isFinite(v) && [options.digits === 'auto' ? v.toFixed(2) : v.toFixed(+options.digits), hueOf(x, s)]
            );
          })
          .filter(Boolean),
      });
  return rows;
}

export function barLegend(g, i, w, more) {
  const b = chart.bars[i],
    up = b.c >= b.o,
    col = up ? palette.upWick : palette.downWick,
    v = (k, p) => [`${k} ${shownAs(p)}`, col],
    was = chart.bars[i - 1],
    d = was ? b.c - was.c : null;
  legend(
    g,
    [
      ...(options.slOhlc ? [v('O', b.o), v('H', b.h), v('L', b.l), v('C', b.c)] : []),
      ...(options.slChange && d !== null
        ? [
            [
              `${d > 0 ? '+' : ''}${shownAs(d)} (${d > 0 ? '+' : ''}${((d / was.c) * 100).toFixed(2)}%)`,
              d >= 0 ? palette.upWick : palette.downWick,
            ],
          ]
        : []),
      ...(options.slVol ? [[`Vol ${short(b.v)}`, palette.text]] : []),
      ...(options.slDelta
        ? [b.known ? [`Delta ${signed(b.d)}`, tint(b.d, 'deltaUp', 'deltaDown')] : ['Delta not available']]
        : []),
    ],
    w,
    more,
    statusRows(i),
  );
}

export function watermark(g, w, h) {
  if (!options.water) return;
  const px = clamp(w / 14, 18, 74);
  g.save();
  font(g, px, 600);
  text(
    g,
    `${market.contract || market.root}, ${options.view === 'bars' ? options.frame : VIEWS[options.view]}`,
    w / 2,
    h / 2 - px * 0.3,
    palette.water,
    'center',
  );
  font(g, px * 0.36);
  text(g, MARKETS[market.root] || '', w / 2, h / 2 + px * 0.55, palette.water, 'center');
  g.restore();
}

/* Values of the indicators on the scale. */
export function indicatorTags(Y) {
  if (options.vwap && (options.vwapTag || options.indTag !== 'none') && chart.vwapNow)
    putTag({
      y: Y(chart.vwapNow),
      text: shownAs(Math.round(chart.vwapNow)),
      bg: palette.vwap,
      name: options.indTag === 'both' ? 'VWAP' : '',
    });
  if (options.indTag === 'none') return;
  for (const x of chart.inds)
    if (x.on && x.out?.pane === 'chart')
      for (const s of x.out.series) {
        const v = s.data[s.data.length - 1];
        if (Number.isFinite(v))
          putTag({
            y: Y(v / chart.tick),
            text: v.toFixed(options.digits === 'auto' ? 2 : +options.digits),
            bg: hueOf(x, s),
            name: options.indTag === 'both' ? x.name : '',
          });
      }
}
