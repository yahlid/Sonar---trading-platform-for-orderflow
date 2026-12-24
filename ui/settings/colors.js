/* Your colors, and the finished ones. */

import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { $, button, make } from '../common/dom.js';
import { floatIn } from '../common/floating.js';
import { nameForm } from '../common/popup.js';
import { active, options, redraw, settings } from '../state.js';
import { LOOKS, MAIN, PARTS, THEMES, palette } from '../theme/palettes.js';
import { applyTheme, cleanTheme, setTheme } from '../theme/theme.js';

function openLook() {
  $('sets').hidden = true;
  $('setButton').setAttribute('aria-pressed', false);
  $('look').hidden = false;
  $('lookButton').setAttribute('aria-pressed', true);
  renderLook();
  floatIn($('look'), 'look');
}

export function renderLook(open = [...document.querySelectorAll('#lookBody details[open]')].map(d => d.dataset.k)) {
  const t = settings.theme,
    all = { ...THEMES },
    names = [...Object.keys(THEMES), ...Object.keys(settings.themes)],
    theme = make(
      'select',
      {
        ariaLabel: 'Theme',
        onchange() {
          setTheme(theme.value);
        },
      },
      ...names.map(n => make('option', { textContent: n, value: n })),
    );
  theme.value = t.name;
  const swatch = (label, get, set, undo) => {
    const b = make('input', {
        type: 'color',
        value: get(),
        oninput() {
          set(b.value);
          applyTheme();
          persist();
          if (!undo) refresh();
          else reset.hidden = false;
        },
      }),
      reset =
        undo &&
        button('Reset', () => {
          undo();
          applyTheme();
          persist();
          b.value = get();
          reset.hidden = true;
        });
    if (reset) reset.hidden = !undo.changed();
    const l = make('label', { className: 'swatch' }, b, label),
      row = make('div', { className: 'sw' }, l, reset || '');
    row.update = () => {
      b.value = get();
    };
    return row;
  };
  const rows = [],
    refresh = () => rows.forEach(r => r.update()),
    scale = make('input', {
      type: 'range',
      min: 0.9,
      max: 1.25,
      step: 0.05,
      value: t.scale,
      oninput() {
        t.scale = +scale.value;
        redraw();
        persist();
      },
    });
  const groups = Object.entries(PARTS).map(([name, list]) => {
    const d = make('details', { open: open.includes(name) }, make('summary', { textContent: name }));
    d.dataset.k = name;
    for (const [k, label] of list) {
      const undo = () => {
        delete t.own[k];
      };
      undo.changed = () => k in t.own;
      const r = swatch(
        label,
        () => palette[k],
        v => (t.own[k] = v),
        undo,
      );
      rows.push(r);
      d.append(r);
    }
    return d;
  });
  const mine = !!settings.themes[t.name];
  $('lookBody').replaceChildren(
    make('label', { className: 'row field' }, 'Theme', theme),
    make('h3', { textContent: 'Main colors' }),
    make('p', { textContent: 'Change one and everything that uses it follows.' }),
    ...Object.entries(MAIN).map(([k, label]) =>
      swatch(
        label,
        () => t.main[k],
        v => (t.main[k] = v),
      ),
    ),
    make('h3', { textContent: 'Every single color' }),
    ...groups,
    make('label', { className: 'row field' }, 'Chart text size', scale),
    make('h3', { textContent: 'Keep it' }),
    nameForm('Theme name', mine ? t.name : '', v => {
      const n = THEMES[v] ? v + ' (mine)' : v;
      t.name = n;
      settings.themes[n] = JSON.parse(JSON.stringify(t));
      persist();
      renderLook();
    }),
    make(
      'div',
      { className: 'group' },
      button('Undo all changes', () => {
        settings.theme = mine
          ? cleanTheme(settings.themes[t.name])
          : cleanTheme({ name: t.name, base: t.name, main: THEMES[t.name] });
        applyTheme();
        persist();
        renderLook();
      }),
      mine
        ? button('Delete theme', () => {
            delete settings.themes[t.name];
            settings.theme = cleanTheme({ name: 'Tidemark' });
            applyTheme();
            persist();
            renderLook();
          })
        : '',
    ),
  );
}

/* ---- heatmap styles ---- */
function setLook(k) {
  options.look = k;
  Object.assign(options, LOOKS[k].set);
  persist();
  syncBar(active);
}

export function lookMenu() {
  const everywhere = { bookmap: 'Bookmap colors', atas: 'ATAS colors', deep: 'DeepCharts colors' }[options.look];
  return [
    make(
      'div',
      { className: 'looks' },
      ...Object.entries(LOOKS).map(([k, l]) => {
        const bar = make(
          'span',
          { className: 'strip' },
          ...(l.pre
            ? l.heat
              ? l.heat.map((_, i) => palette[`${l.pre}_heat${i}`])
              : [
                  ...l.bids.map((_, i) => palette[`${l.pre}_bid${3 - i}`]),
                  ...l.asks.map((_, i) => palette[`${l.pre}_ask${i}`]),
                ]
            : [palette.heat0, palette.heat1, palette.heat2, palette.heat3]
          ).map(c => {
            const i = make('i');
            i.style.background = c;
            return i;
          }),
        );
        const b = button('', () => setLook(k), { ariaPressed: options.look === k });
        b.append(bar, l.name);
        return b;
      }),
    ),
    button(
      'Change these colors…',
      () => {
        const name = LOOKS[options.look].pre ? 'Heatmap, ' + LOOKS[options.look].name : 'Heatmap, my theme colors';
        openLook();
        renderLook([name]);
        document.querySelector('#lookBody details[open]')?.scrollIntoView({ block: 'start' });
      },
      { className: 'wide' },
    ),
    ...(everywhere
      ? [button('Use these colors in the whole app', () => setTheme(everywhere), { className: 'wide' })]
      : []),
  ];
}

export function setUpColors() {
  $('lookButton').onclick = () => {
    if ($('look').hidden) return openLook();
    $('look').hidden = true;
    $('lookButton').setAttribute('aria-pressed', false);
  };
  $('lookClose').onclick = () => $('lookButton').click();
}
