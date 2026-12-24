/* Ready-made arrangements of charts, and reading how older versions saved theirs. */

import { MODULES } from './modules.js';
import { branch, cleanTree } from './tree.js';

const row = (...kids) => branch('row', kids);
const col = (...kids) => branch('col', kids);

export const ARRANGEMENTS = {
  one: { name: 'One chart', count: 1, tree: 'c0' },
  cols: { name: 'Side by side', count: 2, tree: row('c0', 'c1') },
  rows: { name: 'One above the other', count: 2, tree: col('c0', 'c1') },
  left: { name: 'One large, two small', count: 3, tree: row('c0', col('c1', 'c2')) },
  three: { name: 'Three across', count: 3, tree: row('c0', 'c1', 'c2') },
  four: { name: 'Four charts', count: 4, tree: row(col('c0', 'c2'), col('c1', 'c3')) },
};

/* A preset with the named panels at its right. */
export const withPanels = (tree, panels) =>
  panels.length ? branch('row', [tree, ...panels], [1000, ...panels.map(k => MODULES[k].w)]) : tree;

/* Up to version 1.3 the charts stood on a grid and the panels in one row beside it. */
export function fromOld(t) {
  const { count, tree } = ARRANGEMENTS[t?.layout] || ARRANGEMENTS.one,
    old = ['charts', 'dom', 'news', 'tape', 'events', 'journal'],
    saved = Array.isArray(t?.row) ? t.row : [],
    order = [...saved, ...old.filter(k => !saved.includes(k))],
    isOn = k => k === 'charts' || (old.includes(k) && (t?.panels?.[k]?.on ?? (k === 'dom' || k === 'tape'))),
    list = order.filter(isOn),
    kid = k =>
      k === 'charts' ? sized(tree, t) : k === 'journal' ? branch('col', ['orders', 'journal'], [330, 500]) : k,
    width = k => (k === 'charts' ? 1000 : +t?.panels?.[k]?.w || MODULES[k].w);
  return { count, tree: branch('row', list.map(kid), list.map(width)) };
}

/* The grid had one list of widths and one of heights for all its charts. */
function sized(tree, t) {
  const good = (list, n) => (Array.isArray(list) && list.length === n && list.every(v => v > 0) ? list : null),
    set = n =>
      typeof n === 'string'
        ? n
        : {
            ...n,
            kids: n.kids.map(set),
            px: (good(n.dir === 'row' ? t?.cols : t?.rows, n.kids.length) || n.px).map(v => v * (v < 20 ? 100 : 1)),
          };
  return set(tree);
}

export const goodTree = (raw, count) =>
  cleanTree(raw, [...Array(count).keys()].map(i => 'c' + i).concat(Object.keys(MODULES)));
