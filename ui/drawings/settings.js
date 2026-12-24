/* The settings of one drawing, in the floating card and the small bar. */

import { toast } from '../alerts/toasts.js';
import { persist } from '../app/saved.js';
import { button, make } from '../common/dom.js';
import { fmt } from '../common/format.js';
import { icon } from '../common/icons.js';
import { closePop, item, nameForm, openPop, rule, title } from '../common/popup.js';
import { removeDrawing, twin } from './edit.js';
import { FIELD, cleanStyle, fieldsOf, plainStyle } from './fields.js';
import { mouse, pickDrawing } from './hand.js';
import { changed } from './history.js';
import { drawingList } from './saved.js';
import { TOOL } from './tools.js';
import { runIndicator } from '../indicators/engine.js';
import { openIndicators, picked } from '../indicators/window.js';
import { fillCard, openCard } from '../settings/card.js';
import { hueButton } from '../settings/hue.js';
import { active, chart, charts, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { seeThrough } from '../theme/theme.js';
import { inZone, zoneShift } from '../time/zones.js';

/* ---- changing one drawing ---- */
function setField(d, k, v) {
  d[k] = v;
  if (k !== 'text') {
    const s = (settings.tools.look[d.type] = cleanStyle(d.type, d));
    if ('text' in s) s.text = TOOL[d.type].def.text || '';
  }
  changed();
}

/* The color of a drawing for the color window. For its line the thickness and the kind of line come with it. */
function drawingHue(d, k, label, line, after = () => {}) {
  const has = q => line && TOOL[d.type].set.includes(q),
    of = q => ({
      get: () => d[q],
      set(v) {
        setField(d, q, v);
        after();
      },
    }),
    theme = FIELD[k][2];
  return {
    label,
    clear: theme ? seeThrough(theme) : true,
    get: () => d[k] || (theme ? palette[theme] : d.color),
    set(v) {
      setField(d, k, v);
      after();
    },
    width: has('width') ? of('width') : null,
    dash: has('dash') ? of('dash') : null,
    own: () => !!theme && !!d[k],
    undo() {
      setField(d, k, '');
      after();
    },
  };
}

function fieldRow(d, key, after = () => {}) {
  const [label, kind, a, b, c] = FIELD[key],
    k = key === 'table' ? 'text' : key,
    set = v => {
      setField(d, k, v);
      after();
    };
  if (kind === 'check')
    return make(
      'label',
      { className: 'row' },
      make('input', {
        type: 'checkbox',
        checked: !!d[k],
        onchange(e) {
          set(e.target.checked);
        },
      }),
      label,
    );
  if (kind === 'color')
    return make('div', { className: 'row field' }, label, hueButton(drawingHue(d, k, label, key === 'color', after)));
  if (kind === 'range')
    return make(
      'label',
      { className: 'row field' },
      label,
      make('input', {
        type: 'range',
        min: a,
        max: b,
        step: c,
        value: d[k],
        oninput(e) {
          set(+e.target.value);
        },
      }),
    );
  if (kind === 'number')
    return make(
      'label',
      { className: 'row field' },
      label,
      make('input', {
        type: 'number',
        min: a,
        max: b,
        step: c,
        value: d[k],
        onchange(e) {
          const v = +e.target.value;
          if (v >= a && v <= b) set(v);
          e.target.value = d[k];
        },
      }),
    );
  if (kind === 'choice') {
    const s = make(
      'select',
      {
        onchange() {
          set(a.find(o => String(o[0]) === s.value)[0]);
        },
      },
      ...a.map(([v, t]) => make('option', { value: v, textContent: t })),
    );
    s.value = d[k];
    return make('label', { className: 'row field' }, label, s);
  }
  if (kind === 'text')
    return make(
      'label',
      { className: 'words' },
      label,
      make('textarea', {
        value: d.text || '',
        rows: key === 'table' ? 5 : 2,
        maxLength: 600,
        spellcheck: false,
        oninput(e) {
          set(e.target.value);
        },
      }),
    );
  const list = make('div', { className: 'levels' }),
    fill = () =>
      list.replaceChildren(
        ...d.levels.map((l, i) =>
          make(
            'div',
            {},
            make('input', {
              type: 'checkbox',
              checked: l[2],
              ariaLabel: `Show ${l[0]}`,
              onchange(e) {
                l[2] = e.target.checked;
                set(d.levels);
              },
            }),
            make('input', {
              type: 'number',
              step: 'any',
              value: l[0],
              ariaLabel: 'Level',
              onchange(e) {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  l[0] = v;
                  l[2] = true;
                  set(d.levels);
                }
                fill();
              },
            }),
            hueButton({
              label: `Color of ${l[0]}`,
              clear: true,
              get: () => l[1],
              set(v) {
                l[1] = v;
                set(d.levels);
              },
            }),
            button(
              '×',
              () => {
                d.levels.splice(i, 1);
                set(d.levels);
                fill();
              },
              { ariaLabel: `Remove ${l[0]}` },
            ),
          ),
        ),
        button('Add a level', () => {
          d.levels.push([1, d.color, true]);
          set(d.levels);
          fill();
        }),
      );
  fill();
  return list;
}

/* One heading you press to open what is under it. It stays open the next time. */
const unfolded = new Set();

export function part(id, name, ...rows) {
  const key = `${id}/${name}`;
  return make(
    'details',
    {
      open: unfolded.has(key),
      className: 'fold',
      ontoggle(e) {
        e.target.open ? unfolded.add(key) : unfolded.delete(key);
      },
    },
    make('summary', { textContent: name }),
    make('div', {}, ...rows),
  );
}

export function openDrawing(d) {
  openCard({
    of: d,
    icon: icon('i', { i: TOOL[d.type].ic }),
    name: TOOL[d.type].name,
    rows: () => drawingRows(d),
    drop: () => removeDrawing(d),
    clear: TOOL[d.type].clear && chart.geo?.X && d.pts.map(p => chart.geo.X(p.t)).sort((a, b) => a - b),
  });
}

function drawingRows(d) {
  const t = TOOL[d.type],
    fields = fieldsOf(d.type).filter(k => !(k === 'dash' && !t.plain)),
    show = [],
    plain = k => FIELD[k][1] === 'color' && FIELD[k][2],
    after = () => showMini(active),
    colors = l =>
      make(
        'div',
        { className: 'paints' },
        ...l.map(k => make('div', { className: 'swatch' }, hueButton(drawingHue(d, k, FIELD[k][0])), FIELD[k][0])),
      );
  /* a line that can be switched off, with its color, thickness and kind behind one square */
  const row = k => {
    if (!Array.isArray(k))
      return (k === 'profCount' && d.profBy !== 'rows') || (k === 'profRow' && d.profBy !== 'ticks')
        ? null
        : fieldRow(
            d,
            k,
            k === 'profBy'
              ? () => {
                  if (d.profBy === 'ticks' && !d.profRow) d.profRow = 4;
                  fillCard();
                }
              : after,
          );
    const [on, name, hue, w, dash] = k,
      of = q => ({ get: () => d[q], set: v => setField(d, q, v) });
    return make(
      'div',
      { className: 'row field' },
      make(
        'label',
        { className: 'tick' },
        make('input', {
          type: 'checkbox',
          checked: !!d[on],
          onchange(e) {
            setField(d, on, e.target.checked);
          },
        }),
        name,
      ),
      hueButton({ ...drawingHue(d, hue, name), width: of(w), dash: of(dash) }),
    );
  };
  if (t.parts)
    for (const [name, list] of t.parts) {
      const rows = list.map(k => (!Array.isArray(k) && plain(k) ? null : row(k))).filter(Boolean),
        paints = list.filter(k => !Array.isArray(k) && plain(k));
      if (paints.length) rows.push(colors(paints));
      show.push(...(name ? [part(d.type, name, ...rows)] : rows));
    }
  else show.push(...fields.filter(k => k !== 'levels').map(row));
  if (d.levels && t.set.includes('levels')) show.push(part(d.type, 'Levels', fieldRow(d, 'levels')));
  if (d.pts.length < 8 && !d.data)
    show.push(
      part(
        d.type,
        'Points',
        ...d.pts.map((p, i) => {
          const when = make('input', {
              type: 'datetime-local',
              step: 1,
              value: inZone(p.t).toISOString().slice(0, 19),
              ariaLabel: `Time of point ${i + 1}`,
              onchange() {
                const at = Date.parse(when.value + 'Z');
                if (at) {
                  p.t = at - zoneShift(at);
                  changed();
                }
              },
            }),
            price = make('input', {
              type: 'number',
              step: chart.tick,
              value: fmt(p.p),
              ariaLabel: `Price of point ${i + 1}`,
              onchange() {
                const v = Math.round(parseFloat(price.value) / chart.tick);
                if (Number.isFinite(v)) {
                  p.p = v;
                  changed();
                }
                price.value = fmt(p.p);
              },
            });
          return make('div', { className: 'point' }, price, when);
        }),
      ),
    );
  show.push(part(d.type, 'Templates', ...templateRows(d, fillCard)));
  return show;
}

function templateRows(d, again) {
  const sets = (settings.tools.sets[d.type] ||= {}),
    wear = s => {
      const keep = d.text;
      Object.assign(d, cleanStyle(d.type, s));
      d.text = keep;
      settings.tools.look[d.type] = cleanStyle(d.type, s);
      changed();
      showMini(active);
    };
  return [
    ...Object.keys(sets).map(n =>
      make(
        'div',
        { className: 'pair' },
        button(n, () => {
          wear(sets[n]);
          again?.();
        }),
        button('Delete', () => {
          delete sets[n];
          persist();
          again?.();
        }),
      ),
    ),
    nameForm('Save this look as…', '', v => {
      sets[v] = { ...cleanStyle(d.type, d) };
      if (!['table', 'sign'].includes(d.type) && 'text' in sets[v]) sets[v].text = '';
      persist();
      toast(true, 'Template saved', v);
      again?.();
    }),
    button(
      'Back to the standard look',
      () => {
        wear(plainStyle(d.type));
        delete settings.tools.look[d.type];
        persist();
        again?.();
      },
      { className: 'wide' },
    ),
  ];
}

/* The small bar above the chart for the drawing you chose. */
export const small = (name, label, f, props) => {
  const b = button('', f, { title: label, ariaLabel: label, ...props });
  b.append(icon(name));
  return b;
};

export function showMini(c) {
  for (const q of charts) q.el.mini.replaceChildren();
  if (!mouse.picked || !c) return;
  const d = mouse.picked,
    t = TOOL[d.type],
    box = [],
    set = k => t.set.includes(k),
    color = (k, label) => hueButton(drawingHue(d, k, label, k === 'color'));
  box.push(
    small('bookmark', 'Templates', e => openPop(e.currentTarget, [title('Templates'), ...templateRows(d, closePop)])),
  );
  if (!t.plain) box.push(color('color', 'Color'));
  if (set('fill')) box.push(color('fill', 'Fill color'));
  if (set('ink')) box.push(color('ink', 'Text color'));
  if (set('width') && d.type !== 'marker') {
    const s = make(
      'select',
      {
        title: 'Thickness',
        ariaLabel: 'Thickness',
        onchange() {
          setField(d, 'width', +s.value);
        },
      },
      ...[1, 2, 3, 4, 6, 8]
        .concat([1, 2, 3, 4, 6, 8].includes(d.width) ? [] : d.width)
        .map(n => make('option', { value: n, textContent: n + ' px' })),
    );
    s.value = d.width;
    box.push(s);
  }
  if (set('dash')) {
    const s = make(
      'select',
      {
        title: 'Line',
        ariaLabel: 'Line',
        onchange() {
          setField(d, 'dash', +s.value);
        },
      },
      ...FIELD.dash[2].map(([v, n]) => make('option', { value: v, textContent: n })),
    );
    s.value = d.dash;
    box.push(s);
  }
  if (set('lots'))
    box.push(
      make('input', {
        type: 'number',
        min: 1,
        max: 1000,
        value: d.lots,
        title: 'Contracts',
        ariaLabel: 'Contracts',
        onchange(e) {
          const v = Math.round(+e.target.value);
          if (v >= 1 && v <= 1000) setField(d, 'lots', v);
          e.target.value = d.lots;
        },
      }),
    );
  if (set('text') && t.ask)
    box.push(
      make('input', {
        className: 'say',
        value: d.text.replace(/\n/g, ' '),
        placeholder: 'Write here',
        ariaLabel: 'Text',
        maxLength: 300,
        oninput(e) {
          setField(d, 'text', e.target.value);
        },
        onkeydown(e) {
          if (e.key === 'Enter') {
            pickDrawing(null);
          }
        },
      }),
    );
  box.push(
    small('gear', 'Settings', () => openDrawing(d)),
    small(
      d.locked ? 'lock' : 'unlock',
      d.locked ? 'Unlock' : 'Lock',
      () => {
        d.locked = !d.locked;
        changed();
        showMini(c);
      },
      { ariaPressed: !!d.locked },
    ),
    small('trash', 'Remove (Delete)', () => removeDrawing(d)),
    small('dots', 'More', e => openPop(e.currentTarget, drawingMenu(d))),
  );
  c.el.mini.replaceChildren(...box);
}

export const askText = c =>
  setTimeout(() => (c.el.mini.querySelector('.say') || c.el.mini.querySelector('[title=Settings]'))?.focus());

/* A menu line: an icon, words, and the keys that do the same. */
export const line = (name, label, f, keys = '', props) => {
  const b = item('', f, props);
  b.append(
    name ? icon(name) : make('i', { className: 'noicon' }),
    make('span', { textContent: label }),
    make('kbd', { textContent: keys }),
  );
  return b;
};

export function drawingMenu(d) {
  const l = drawingList(),
    to = i => {
      l.splice(l.indexOf(d), 1);
      l.splice(i < 0 ? l.length : i, 0, d);
      changed();
    };
  return [
    line('gear', `${TOOL[d.type].name} settings…`, () => openDrawing(d)),
    line('copy', 'Make a copy', () => twin(d), 'Ctrl+drag'),
    line(
      '',
      'Copy',
      () => {
        mouse.copied = JSON.stringify(d);
      },
      'Ctrl+C',
    ),
    rule(),
    line('front', 'Bring to the front', () => to(-1)),
    line('back', 'Send to the back', () => to(0)),
    line(d.locked ? 'unlock' : 'lock', d.locked ? 'Unlock' : 'Lock', () => {
      d.locked = !d.locked;
      changed();
      showMini(active);
    }),
    line('hide', 'Hide', () => {
      d.hidden = true;
      pickDrawing(null);
      changed();
    }),
    rule(),
    line('trash', 'Remove', () => removeDrawing(d), 'Del'),
  ];
}

/* Everything on the chart in one list. */
export function openTree(at) {
  const l = drawingList(),
    again = () => openTree(at),
    row = (ic, name, ...b) => make('li', {}, ic, name, ...b);
  const list = [...l].reverse().map(d =>
    row(
      icon('i', { i: TOOL[d.type].ic }),
      button(
        TOOL[d.type].name + (d.text && d.type !== 'table' ? `: ${d.text.slice(0, 24)}` : ''),
        () => {
          pickDrawing(d);
        },
        { ariaPressed: d === mouse.picked },
      ),
      small(d.hidden ? 'hide' : 'eye', d.hidden ? 'Show' : 'Hide', () => {
        d.hidden = !d.hidden;
        changed();
        again();
      }),
      small(d.locked ? 'lock' : 'unlock', d.locked ? 'Unlock' : 'Lock', () => {
        d.locked = !d.locked;
        changed();
        again();
      }),
      small('trash', 'Remove', () => {
        removeDrawing(d);
        again();
      }),
    ),
  );
  const inds = chart.inds.map(x =>
    row(
      icon('indicators'),
      button(x.name, () => {
        closePop();
        picked.id = x;
        openIndicators();
      }),
      small(x.on ? 'eye' : 'hide', x.on ? 'Hide' : 'Show', () => {
        x.on = !x.on;
        persist();
        if (x.on) runIndicator(x);
        chart.dirty = true;
        again();
      }),
      small('trash', 'Remove', () => {
        chart.inds = chart.inds.filter(q => q !== x);
        persist();
        chart.dirty = true;
        again();
      }),
    ),
  );
  closePop();
  openPop(
    at,
    [
      title('Drawings'),
      list.length
        ? make('ul', { className: 'tree' }, ...list)
        : make('small', { textContent: 'No drawings on this market yet.' }),
      rule(),
      title('Indicators'),
      inds.length ? make('ul', { className: 'tree' }, ...inds) : make('small', { textContent: 'No added indicators.' }),
    ],
    'sheet tool',
  );
}
