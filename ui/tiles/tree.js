/* How the modules share the screen. A tree says it: a leaf is the name of a module ('dom', or 'c0' for the first chart), a branch
   puts its kids next to each other ('row') or below each other ('col'), each with its size in pixels.
   Next to a chart a panel keeps its size and the charts share the rest; among themselves all of them grow and shrink alike.
   Nothing here touches the page. */

const LEAST = { chart: { row: 340, col: 150 }, panel: { row: 180, col: 90 } };
const NARROW = { desk: 178, dom: 220, orders: 215, journal: 235, tape: 160 }; // panels that need more or less than the others
const TIGHT = 190; // how narrow charts may get for a panel you just opened
const isBranch = n => n !== null && typeof n === 'object';
const copy = tree => structuredClone(tree);

export const isChart = id => /^c\d+$/.test(id);
export const leaves = n => (isBranch(n) ? n.kids.flatMap(leaves) : [n]);
const hasChart = n => leaves(n).some(isChart);
const sum = list => list.reduce((a, b) => a + b, 0);
export const branch = (dir, kids, px) => ({ dir, kids, px: px || kids.map(() => 1000) });

/* ---- measuring ---- */
function least(n, dir, gap, tight) {
  if (!isBranch(n)) {
    if (isChart(n)) return tight && dir === 'row' ? TIGHT : LEAST.chart[dir];
    return (dir === 'row' && NARROW[n]) || LEAST.panel[dir];
  }
  const all = n.kids.map(k => least(k, dir, gap, tight));
  return n.dir === dir ? sum(all) + gap * (all.length - 1) : Math.max(...all);
}

/* Shares out room by size, but nobody gets less than their least while others have more. */
function share(px, min, room) {
  const out = px.map(() => null);
  for (;;) {
    const open = px.map((_, i) => i).filter(i => out[i] === null),
      left = room - sum(out.filter(v => v !== null)),
      total = sum(open.map(i => px[i])) || 1,
      small = open.filter(i => (px[i] / total) * left < min[i]);
    if (!small.length || small.length === open.length) {
      for (const i of open) out[i] = (px[i] / total) * left;
      return out;
    }
    for (const i of small) out[i] = min[i];
  }
}

/* The kids of a branch that fit, and their sizes. Panels leave first, the one asked for stays longest. */
function sizes(n, length, gap, asked) {
  let on = n.kids.map((_, i) => i);
  const wants = i => leaves(n.kids[i]).includes(asked),
    tight = n.kids.some((_, i) => wants(i)),
    fits = () => sum(on.map(i => least(n.kids[i], n.dir, gap, false))) + gap * (on.length - 1) <= length,
    drop = list => (on = on.filter(i => i !== list[list.length - 1]));
  for (;;) {
    const spare = on.filter(i => !hasChart(n.kids[i]) && !wants(i));
    if (fits() || !spare.length || on.length < 2) break;
    drop(spare);
  }
  const min = on.map(i => least(n.kids[i], n.dir, gap, tight)),
    room = length - gap * (on.length - 1),
    charts = on.map(i => hasChart(n.kids[i])),
    px = on.map((i, k) => (charts[k] ? n.px[i] : Math.max(n.px[i], min[k])));
  if (sum(min) > room && on.length > 1 && charts.includes(true)) {
    const panels = on.filter((_, k) => !charts[k]);
    if (panels.length) {
      drop(panels);
      return sizes(
        branch(
          n.dir,
          on.map(i => n.kids[i]),
          on.map(i => n.px[i]),
        ),
        length,
        gap,
        '',
      ).map(s => ({
        ...s,
        i: on[s.i],
      }));
    }
  }
  if (!charts.includes(true)) return share(px, min, room).map((v, k) => ({ i: on[k], px: v }));
  const only = (list, yes) => list.filter((_, k) => charts[k] === yes),
    forPanels = Math.min(sum(only(px, false)), room - sum(only(min, true))),
    a = share(only(px, false), only(min, false), forPanels),
    b = share(only(px, true), only(min, true), room - sum(a));
  return on.map((i, k) => ({ i, px: charts[k] ? b.shift() : a.shift() }));
}

/* Every module that fits with its place, and the lines between them. */
export function measure(tree, box, gap, asked = '') {
  const boxes = new Map(),
    lines = [];
  (function lay(n, x, y, w, h) {
    if (!isBranch(n)) return boxes.set(n, { x, y, w, h });
    const row = n.dir === 'row',
      list = sizes(n, row ? w : h, gap, asked);
    let at = row ? x : y;
    list.forEach((s, k) => {
      if (k) lines.push({ n, list, k, row, at: at - gap / 2, x, y, w, h });
      row ? lay(n.kids[s.i], at, y, s.px, h) : lay(n.kids[s.i], x, at, w, s.px);
      at += s.px + gap;
    });
  })(tree, 0, 0, box.w, box.h);
  return { boxes, lines };
}

/* Writes the sizes on screen into the tree, so that the next change starts from what you see. */
export const settle = lines => {
  for (const { n, list } of lines) for (const s of list) n.px[s.i] = s.px;
};

/* ---- changing: each gives a new tree ---- */

/* No branch with one kid, and no row inside a row. */
function tidy(n) {
  if (!isBranch(n)) return n;
  const kids = [],
    px = [];
  n.kids.forEach((kid, i) => {
    const k = tidy(kid);
    if (k === null) return;
    if (isBranch(k) && k.dir === n.dir) {
      const all = sum(k.px);
      kids.push(...k.kids);
      px.push(...k.px.map(v => (v / all) * n.px[i]));
    } else {
      kids.push(k);
      px.push(n.px[i]);
    }
  });
  return kids.length > 1 ? { dir: n.dir, kids, px } : (kids[0] ?? null);
}

const change = (n, f) => (isBranch(n) ? { ...n, kids: n.kids.map(k => change(k, f)) } : f(n));

export const rename = (tree, f) => tidy(change(copy(tree), f));
export const without = (tree, id) => rename(tree, k => (k === id ? null : k));

/* Two modules change places. A panel that lands next to a chart takes only the size it needs. */
export function swap(tree, a, b, sizeOf) {
  const fit = n => {
    if (!isBranch(n)) return n;
    const charts = n.kids.some(hasChart),
      px = n.px.map((v, i) =>
        charts && [a, b].includes(n.kids[i]) && !isChart(n.kids[i]) ? sizeOf(n.kids[i], n.dir) : v,
      );
    return { ...n, kids: n.kids.map(fit), px };
  };
  return fit(rename(tree, k => (k === a ? b : k === b ? a : k)));
}

/* Puts a module at one side of another one, or of everything when no target is named. */
export function insert(tree, id, { target, side }, size, span) {
  const dir = side === 'left' || side === 'right' ? 'row' : 'col',
    first = side === 'left' || side === 'top',
    join = n =>
      first
        ? branch(dir, [id, n], [size, Math.max(1, span - size)])
        : branch(dir, [n, id], [Math.max(1, span - size), size]);
  return tidy(target ? change(copy(tree), k => (k === target ? join(k) : k)) : join(copy(tree)));
}

/* A panel at the right of everything, with the size it asks for. */
export const joined = (tree, id, px) =>
  isBranch(tree) && tree.dir === 'row'
    ? { ...tree, kids: [...tree.kids, id], px: [...tree.px, px] }
    : branch('row', [tree, id], [1000, px]);

/* Who stands next to a module, so that it can come back to the same place. */
export function neighbour(tree, id) {
  if (!isBranch(tree)) return null;
  const i = tree.kids.indexOf(id);
  if (i < 0) return tree.kids.map(k => neighbour(k, id)).find(Boolean) || null;
  const next = tree.kids[i ? i - 1 : 1],
    row = tree.dir === 'row';
  if (isBranch(next)) return null;
  return { target: next, side: i ? (row ? 'right' : 'bottom') : row ? 'left' : 'top' };
}

/* A saved tree, with only the known modules, each of them once, and with every chart. */
export function cleanTree(raw, known) {
  const left = new Set(known),
    clean = (n, deep) => {
      if (typeof n === 'string') return left.delete(n) ? n : null;
      if (!n || deep > 8 || !['row', 'col'].includes(n.dir) || !Array.isArray(n.kids)) return null;
      return { dir: n.dir, kids: n.kids.map(k => clean(k, deep + 1)), px: n.kids.map((_, i) => goodSize(n.px?.[i])) };
    };
  let tree = tidy(clean(raw, 0));
  for (const id of known.filter(isChart)) if (left.has(id)) tree = tree ? tidy(branch('row', [tree, id])) : id;
  return tree;
}
const goodSize = v => (v > 0 && v < 1e4 ? +v : 300);
