/* The window that picks a color. */

import { persist } from '../app/saved.js';
import { clearness, fromHsv, plain, toHsv, withClear } from '../common/colors.js';
import { $, button, make } from '../common/dom.js';
import { keepIn, moveTo } from '../common/floating.js';
import { clamp } from '../common/math.js';
import { small } from '../drawings/settings.js';
import { settings } from '../state.js';
import { PALETTE, palette } from '../theme/palettes.js';
import { applyTheme, seeThrough, themeKey } from '../theme/theme.js';

export const hueOf = (ind, s) => ind.colors[s.name] || s.color || palette.accent;

let hueFrom = null; // the square it was opened from; the color being mixed, while its own page is open

let hueMix = null;
export function closeHue() {
  if ($('hue').hidden) return false;
  $('hue').hidden = true;
  $('hue').replaceChildren();
  hueFrom?.setAttribute('aria-expanded', false);
  hueFrom = hueMix = null;
  return true;
}

function openHue(from, m) {
  if (hueFrom === from) return closeHue();
  closeHue();
  hueFrom = from;
  from.setAttribute('aria-expanded', true);
  $('hue').hidden = false;
  fillHue(m);
  const r = from.getBoundingClientRect(),
    el = $('hue'),
    below = r.bottom + 6 + el.offsetHeight < innerHeight;
  moveTo(el, r.left, below || r.top - 6 - el.offsetHeight < 6 ? r.bottom + 6 : r.top - 6 - el.offsetHeight);
  el.querySelector('[aria-pressed=true],button')?.focus({ preventScroll: true });
}

function fillHue(m) {
  const put = c => {
      m.set(m.clear ? withClear(c, clearness(m.get())) : plain(c));
      hueFrom?.paint?.();
    },
    again = () => {
      fillHue(m);
      keepIn($('hue'));
    };
  if (hueMix) return mixHue(m, put, again);
  const now = plain(m.get()),
    cell = (c, more) => {
      const b = button(
        '',
        () => {
          put(c);
          again();
        },
        { className: 'cell', title: c, ariaLabel: `Color ${c}`, ariaPressed: c === now, ...more },
      );
      b.style.background = c;
      return b;
    };
  const out = [
    make('div', { className: 'grid10' }, ...PALETTE.flatMap(row => row.map(c => cell(c)))),
    make('hr'),
    make(
      'div',
      { className: 'grid10' },
      ...settings.swatches.map(c =>
        cell(c, {
          title: `${c}. Right-click removes it from here`,
          oncontextmenu(e) {
            e.preventDefault();
            settings.swatches = settings.swatches.filter(q => q !== c);
            persist();
            again();
          },
        }),
      ),
      small(
        'plus',
        'Your own color',
        () => {
          hueMix = { hsv: toHsv(now), was: m.get() };
          again();
        },
        { className: 'cell add' },
      ),
    ),
  ];
  if (m.clear) {
    const at = make('input', {
        type: 'range',
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(clearness(m.get()) * 100),
        ariaLabel: 'Opacity',
        oninput() {
          set(+at.value);
        },
      }),
      box = make('input', {
        type: 'number',
        min: 0,
        max: 100,
        value: at.value,
        ariaLabel: 'Opacity in percent',
        onchange() {
          set(clamp(Math.round(+box.value) || 0, 0, 100));
        },
      }),
      set = v => {
        at.value = box.value = v;
        m.set(withClear(m.get(), v / 100));
        hueFrom?.paint?.();
      };
    at.style.setProperty('--hue', now);
    out.push(
      make('small', { textContent: 'Opacity' }),
      make('div', { className: 'clear' }, at, make('label', {}, box, '%')),
    );
  }
  const row = (name, list, get, set, look) => {
    out.push(
      make('small', { textContent: name }),
      make(
        'div',
        { className: 'kinds', role: 'group', ariaLabel: name },
        ...list.map(([v, n]) => {
          const i = make('i'),
            b = button(
              '',
              () => {
                set(v);
                hueFrom?.paint?.();
                again();
              },
              { title: n, ariaLabel: n, ariaPressed: Math.round(get()) === v },
            );
          i.style.borderTop = look(v);
          b.append(i);
          return b;
        }),
      ),
    );
  };
  if (m.width)
    row(
      'Thickness',
      [1, 2, 3, 4].map(n => [n, `${n} px`]),
      m.width.get,
      m.width.set,
      v => `${v}px solid`,
    );
  if (m.dash)
    row(
      'Line style',
      [
        [0, 'Solid'],
        [1, 'Dashed'],
        [2, 'Dotted'],
      ],
      m.dash.get,
      m.dash.set,
      v => `2px ${['solid', 'dashed', 'dotted'][v]}`,
    );
  if (m.undo && m.own())
    out.push(
      button(
        'Back to the color of the theme',
        () => {
          m.undo();
          hueFrom?.paint?.();
          again();
        },
        { className: 'wide' },
      ),
    );
  $('hue').replaceChildren(...out);
}

/* Mixing a color of your own: strength and brightness in the square, the color itself in the strip. */
function mixHue(m, put, again) {
  const box = make('div', { className: 'field2', tabIndex: 0, ariaLabel: 'Strength and brightness', role: 'slider' }),
    dot = make('i'),
    strip = make('input', {
      type: 'range',
      min: 0,
      max: 359,
      className: 'rainbow',
      ariaLabel: 'Color',
      value: hueMix.hsv[0],
    }),
    code = make('input', { maxLength: 7, ariaLabel: 'Color code', spellcheck: false });
  box.append(dot);
  const show = typed => {
    const [h, s, v] = hueMix.hsv,
      c = fromHsv(h, s, v);
    box.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${fromHsv(h, 1, 1)})`;
    dot.style.left = s * 100 + '%';
    dot.style.top = (1 - v) * 100 + '%';
    dot.style.background = c;
    if (!typed) code.value = c;
    put(c);
  };
  const at = e => {
    const r = box.getBoundingClientRect();
    hueMix.hsv[1] = clamp((e.clientX - r.left) / r.width, 0, 1);
    hueMix.hsv[2] = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
    show();
  };
  box.onpointerdown = e => {
    box.setPointerCapture(e.pointerId);
    at(e);
    box.onpointermove = at;
  };
  box.onpointerup = box.onpointercancel = () => {
    box.onpointermove = null;
  };
  box.onkeydown = e => {
    const d = { ArrowLeft: [1, -0.02], ArrowRight: [1, 0.02], ArrowUp: [2, 0.02], ArrowDown: [2, -0.02] }[e.key];
    if (!d) return;
    e.preventDefault();
    hueMix.hsv[d[0]] = clamp(hueMix.hsv[d[0]] + d[1], 0, 1);
    show();
  };
  strip.oninput = () => {
    hueMix.hsv[0] = +strip.value;
    show();
  };
  code.oninput = () => {
    const c = code.value.trim().replace(/^#?/, '#'),
      good = /^#[0-9a-f]{6}$/i.test(c);
    code.setAttribute('aria-invalid', !good);
    if (good) {
      hueMix.hsv = toHsv(c);
      strip.value = hueMix.hsv[0];
      show(true);
    }
  };
  $('hue').replaceChildren(
    box,
    strip,
    code,
    make(
      'div',
      { className: 'group two' },
      button('Cancel', () => {
        m.set(hueMix.was);
        hueFrom?.paint?.();
        hueMix = null;
        again();
      }),
      button(
        'Add',
        () => {
          const c = plain(m.get());
          settings.swatches = [...settings.swatches.filter(q => q !== c), c].slice(-19);
          persist();
          hueMix = null;
          again();
        },
        { className: 'main' },
      ),
    ),
  );
  show();
}

/* The square itself. For a line it shows the line next to the color. */
export function hueButton(m) {
  const i = make('i'),
    b = button('', () => openHue(b, m), {
      className: 'hue' + (m.dash || m.width ? ' line' : ''),
      title: m.label,
      ariaLabel: m.label,
      ariaHasPopup: 'dialog',
    }),
    s = m.dash || m.width ? make('b') : null;
  b.append(i, ...(s ? [s] : []));
  b.model = m;
  b.paint = () => {
    const c = m.get();
    i.style.setProperty('--c', c);
    if (s)
      s.style.borderTop = `${m.width ? clamp(Math.round(m.width.get()), 1, 4) : 1}px ${['solid', 'dashed', 'dotted'][m.dash ? m.dash.get() : 0]} ${c}`;
  };
  b.paint();
  return b;
}

export const repaintHues = () => document.querySelectorAll('.hue').forEach(b => b.paint?.());

export function themeHue(key, label, more) {
  const own = themeKey(key),
    after = () => {
      applyTheme();
      persist();
      repaintHues();
    };
  return {
    label,
    get: () => palette[own],
    set(v) {
      settings.theme.own[own] = v;
      after();
    },
    clear: seeThrough(own),
    own: () => own in settings.theme.own,
    undo() {
      delete settings.theme.own[own];
      after();
    },
    ...more,
  };
}

export function setUpHue() {
  addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest('#hue') && !hueFrom?.contains(e.target)) closeHue();
    },
    true,
  );
}
