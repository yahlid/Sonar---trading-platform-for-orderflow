/* The tools at the left, and your starred ones. */

import { persist } from '../app/saved.js';
import { starButton } from '../app/toolbar.js';
import { $, button, make } from '../common/dom.js';
import { icon, iconButton } from '../common/icons.js';
import { clamp } from '../common/math.js';
import { item, openPop, rule, title } from '../common/popup.js';
import { dropDrawings } from './edit.js';
import { SIGNS, TOOL_GROUPS } from './groups.js';
import { mouse, pickDrawing, setTool } from './hand.js';
import { doneList, redo, undo, undone } from './history.js';
import { drawingList } from './saved.js';
import { line, small } from '../common/controls.js';
import { TOOL } from './tools.js';
import { charts, chart, redraw, settings } from '../state.js';

/* ---- the bar of tools on the left, and the floating bar with your starred tools ---- */
const toolIcon = k => icon('i', { i: TOOL[k].ic });

const keysOf = t => (t.key ? `Alt+${t.key.replace('shift ', 'Shift+')}` : '');

export function useTool(k, group) {
  if (group) {
    settings.tools.last[group] = k;
    persist();
  }
  setTool(mouse.tool === k ? null : k);
  renderTools();
}

function toolMenu([group, , rows]) {
  const star = k => {
    const s = settings.tools.stars;
    settings.tools.stars = s.includes(k) ? s.filter(q => q !== k) : [...s, k];
    persist();
    renderFavs();
  };
  return rows.flatMap(([name, list]) => [
    title(name),
    ...list.map(k => {
      const t = TOOL[k],
        b = line('', t.name, () => useTool(k, group), keysOf(t), { ariaPressed: mouse.tool === k });
      b.firstChild.replaceWith(toolIcon(k));
      const s = starButton(
        settings.tools.stars.includes(k),
        () => {
          star(k);
          s.ariaPressed = settings.tools.stars.includes(k);
        },
        'Keep in the floating bar',
      );
      return make('div', { className: 'pair' }, b, s);
    }),
  ]);
}

export function renderTools() {
  const T = settings.tools,
    more = (b, open, name) => {
      const m = small('next', `${name}: all`, e => openPop(e.currentTarget, open(), 'menu tools'), {
        className: 'open',
        ariaHasPopup: 'true',
      });
      b.oncontextmenu = e => {
        e.preventDefault();
        m.click();
      };
      return make('div', { className: 'tool' }, b, m);
    },
    flip = (k, name, on, off) =>
      iconButton(
        name,
        T[k] ? off : on,
        () => {
          T[k] = !T[k];
          if (k === 'hide') pickDrawing(null);
          persist();
          redraw();
          renderTools();
        },
        { ariaPressed: T[k] },
      );
  const hands = { cross: ['cross', 'Cross'], arrowhead: ['arrowhead', 'Arrow'], eraser: ['eraser', 'Eraser'] },
    hand = more(
      iconButton(hands[T.hand][0], hands[T.hand][1], () => setTool(T.hand === 'eraser' ? 'eraser' : null), {
        ariaPressed: !mouse.tool || mouse.tool === 'eraser',
      }),
      () =>
        Object.entries(hands).map(([k, [ic, n]]) =>
          line(
            ic,
            n,
            () => {
              T.hand = k;
              persist();
              setTool(k === 'eraser' ? k : null);
              renderTools();
            },
            '',
            { ariaPressed: T.hand === k },
          ),
        ),
      'Pointer',
    );
  const groups = TOOL_GROUPS.map(g => {
    const k = T.last[g[0]],
      b = button('', () => useTool(k, g[0]), {
        title: `${TOOL[k].name}${keysOf(TOOL[k]) ? `  ${keysOf(TOOL[k])}` : ''}`,
        ariaLabel: TOOL[k].name,
        ariaPressed: mouse.tool === k,
      });
    b.append(toolIcon(k));
    b.dataset.tool = k;
    return more(b, () => toolMenu(g), g[1]);
  });
  const signs = more(
    iconButton('smile', 'Signs', e => openPop(e.currentTarget, signMenu(), 'signs'), {
      ariaPressed: mouse.tool === 'sign',
    }),
    signMenu,
    'Signs',
  );
  signs.lastChild.remove();
  const bin = iconButton('trash', 'Remove', e => openPop(e.currentTarget, binMenu()));
  $('tools').replaceChildren(
    hand,
    ...groups,
    signs,
    make('hr'),
    iconButton('ruler', 'Measure (Shift and drag)', () => useTool('ruler'), { ariaPressed: mouse.tool === 'ruler' }),
    iconButton('zoom', 'Zoom to a box', () => useTool('zoom'), { ariaPressed: mouse.tool === 'zoom' }),
    make('hr'),
    flip('magnet', 'magnet', 'Magnet: catch the highs and lows', 'Magnet is on'),
    flip('keep', 'keep', 'Stay in drawing mode', 'Staying in drawing mode'),
    flip('lock', T.lock ? 'lock' : 'unlock', 'Lock all drawings', 'Unlock all drawings'),
    flip('hide', T.hide ? 'hide' : 'eye', 'Hide all drawings', 'Show all drawings'),
    make('hr'),
    bin,
    make('span', { className: 'gap' }),
    iconButton(
      'star',
      T.bar.on ? 'Hide the floating bar' : 'Show the floating bar',
      () => {
        T.bar.on = !T.bar.on;
        persist();
        renderTools();
      },
      { ariaPressed: T.bar.on, className: 'favor' },
    ),
  );
  renderFavs();
}

export const syncTools = () => {
  if (settings) renderTools();
};

const signMenu = () =>
  SIGNS.map(c =>
    item(c, () => {
      mouse.sign = c;
      setTool('sign');
      renderTools();
    }),
  );

function binMenu() {
  const n = drawingList().length,
    m = chart.inds.length,
    no = (f, s) => `${f} ${s}${f === 1 ? '' : 's'}`,
    draws = dropDrawings,
    inds = () => {
      chart.inds = [];
      persist();
      chart.dirty = true;
    };
  return [
    line('trash', `Remove ${no(n, 'drawing')}`, draws, '', { disabled: !n }),
    line('', `Remove ${no(m, 'indicator')}`, inds, '', { disabled: !m }),
    line(
      '',
      `Remove ${no(n, 'drawing')} and ${no(m, 'indicator')}`,
      () => {
        draws();
        inds();
      },
      '',
      { disabled: !n || !m },
    ),
    rule(),
    line('undo', 'Undo', undo, 'Ctrl+Z', { disabled: !doneList.length }),
    line('redo', 'Redo', redo, 'Ctrl+Y', { disabled: !undone.length }),
  ];
}

function renderFavs() {
  const box = $('favs'),
    B = settings.tools.bar;
  box.hidden = !B.on || !settings.tools.stars.length;
  if (box.hidden) return;
  const grip = make('span', { className: 'hold', title: 'Drag to move' });
  grip.append(icon('grip'));
  box.replaceChildren(
    grip,
    ...settings.tools.stars.map(k => {
      const b = button(
        '',
        () => {
          useTool(k);
        },
        { title: TOOL[k].name, ariaLabel: TOOL[k].name, ariaPressed: mouse.tool === k },
      );
      b.append(toolIcon(k));
      return b;
    }),
  );
  const place = () => {
    const c = $('tiles'),
      first = charts[0]?.el.cell,
      middle = first ? first.offsetLeft + (first.offsetWidth - box.offsetWidth) / 2 : 0,
      w = c.clientWidth - box.offsetWidth,
      h = c.clientHeight - box.offsetHeight;
    box.style.left = c.offsetLeft + clamp(B.x || middle, 4, Math.max(4, w - 4)) + 'px';
    box.style.top = clamp(B.y || 34, 4, Math.max(4, h - 4)) + 'px';
  };
  place();
  box.place = place;
  grip.onpointerdown = e => {
    grip.setPointerCapture(e.pointerId);
    const x = box.offsetLeft - $('tiles').offsetLeft - e.clientX,
      y = box.offsetTop - e.clientY;
    grip.onpointermove = m => {
      B.x = Math.max(1, x + m.clientX);
      B.y = Math.max(1, y + m.clientY);
      place();
    };
    grip.onpointerup = grip.onpointercancel = () => {
      grip.onpointermove = null;
      persist();
    };
  };
}

export function setUpDrawingsToolbar() {
  new ResizeObserver(() => $('favs').place?.()).observe($('tiles'));
}
