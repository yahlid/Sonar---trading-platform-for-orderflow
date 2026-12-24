/* The window with all indicators. */

import { persist } from '../app/saved.js';
import { syncBar } from '../app/toolbar.js';
import { VIEWS } from '../app/workspaces.js';
import { $, button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { small } from '../drawings/settings.js';
import { addIndicator, engine, runIndicator } from './engine.js';
import { BLANK, PRESETS } from './presets.js';
import { isOn, turn } from '../settings/rows.js';
import { TOPICS } from '../settings/topics.js';
import { active, chart, options } from '../state.js';
import { COLOUR, palette } from '../theme/palettes.js';

export const picked = {
  id: null, // ---- indicators window ----
  built: 'big', // ---- indicators window ----
};

export function openIndicators(id) {
  if (!chart.inds.includes(picked.id)) picked.id = null;
  if (id) {
    picked.built = id;
    picked.id = null;
  }
  picked.built = picked.id ? null : picked.built || 'big';
  renderInds();
  renderEditor();
  $('indicators').showModal();
}

/* Opens the window at one of your own indicators. */
export function showIndicator(x) {
  picked.id = x;
  openIndicators();
}

const addPreset = n => {
  picked.built = null;
  picked.id = addIndicator(n, PRESETS[n]);
  renderInds();
  renderEditor();
  syncBar(active);
};

function renderInds() {
  const q = $('indFind').value.trim().toLowerCase(),
    has = n => n.toLowerCase().includes(q),
    all = TOPICS.filter(t => t.ind);
  $('builtList').replaceChildren(
    ...all
      .filter(t => has(t.name))
      .map(t => {
        const here = t.in.includes(options.view),
          b = button(
            '',
            () => {
              picked.built = t.id;
              picked.id = null;
              renderInds();
              renderEditor();
            },
            { className: 'pick', ariaPressed: picked.built === t.id },
          );
        b.append(icon(t.icon), make('span', { textContent: t.name }));
        return make(
          'li',
          { className: here ? '' : 'away' },
          b,
          make('input', {
            type: 'checkbox',
            className: 'switch',
            checked: here && isOn(t),
            disabled: !here,
            ariaLabel: `Show ${t.name}`,
            title: here ? '' : `Not on the ${VIEWS[options.view]} view`,
            onchange(e) {
              turn(t, e.target.checked);
              picked.built = t.id;
              picked.id = null;
              renderInds();
              renderEditor();
            },
          }),
        );
      }),
  );
  $('indList').replaceChildren(
    ...chart.inds
      .filter(x => has(x.name))
      .map(x => {
        const b = button(
          x.name,
          () => {
            picked.id = x;
            picked.built = null;
            renderInds();
            renderEditor();
          },
          { className: 'pick' + (x.error ? ' bad' : ''), ariaPressed: x === picked.id },
        );
        return make(
          'li',
          {},
          b,
          small('trash', `Remove ${x.name}`, () => {
            chart.inds = chart.inds.filter(y => y !== x);
            if (picked.id === x) {
              picked.id = chart.inds[0] || null;
              if (!picked.id) picked.built = 'big';
            }
            persist();
            renderInds();
            renderEditor();
            chart.dirty = true;
          }),
          make('input', {
            type: 'checkbox',
            className: 'switch',
            checked: x.on,
            ariaLabel: `Show ${x.name}`,
            onchange(e) {
              x.on = e.target.checked;
              persist();
              if (x.on) runIndicator(x);
              chart.dirty = true;
            },
          }),
        );
      }),
  );
  $('presetList').replaceChildren(
    ...Object.keys(PRESETS)
      .filter(has)
      .map(n =>
        make(
          'li',
          {},
          make('button', {
            type: 'button',
            className: 'pick',
            textContent: n,
            onclick() {
              addPreset(n);
            },
          }),
          small('plus', `Add ${n}`, () => addPreset(n)),
        ),
      ),
  );
  $('indEmpty').hidden = !!chart.inds.length || !!q;
}

export function inputRows(x) {
  const inputs = (x?.out?.inputs || []).map(i => {
    const b = make('input', {
      type: 'number',
      step: 'any',
      value: i.value,
      onchange() {
        const v = parseFloat(b.value);
        if (Number.isFinite(v)) {
          x.values[i.name] = v;
          persist();
          runIndicator(x);
        }
      },
    });
    return make('label', {}, i.name + ' ', b);
  });
  const colors = (x?.out?.series || []).map(s => {
    const own = x.colors[s.name] || s.color || s.up || palette.accent,
      b = make('input', {
        type: 'color',
        value: COLOUR.test(own) ? own : '#8fb4e0',
        oninput() {
          x.colors[s.name] = b.value;
          persist();
          chart.dirty = true;
        },
      });
    return make('label', { className: 'swatch' }, b, s.name + ' color');
  });
  return [...inputs, ...colors];
}

const renderInputs = () => $('indInputs').replaceChildren(...(picked.id ? inputRows(picked.id) : []));

function renderEditor() {
  $('builtBox').hidden = !picked.built;
  if (picked.built) {
    const t = TOPICS.find(q => q.id === picked.built),
      here = t.in.includes(options.view);
    $('builtBox').replaceChildren(
      make('h2', { textContent: t.name }),
      make('p', {
        textContent: here ? t.help || '' : `Switch this chart to ${t.in.map(v => VIEWS[v]).join(' or ')} to use it.`,
      }),
      ...(here ? t.rows() : []),
    );
  }
  $('editor').hidden = !picked.id;
  if (!picked.id) return;
  $('indName').value = picked.id.name;
  $('code').value = picked.id.code;
  $('indError').textContent = picked.id.error;
  renderInputs();
}

export function setUpIndicatorsWindow() {
  $('blank').onclick = () => {
    picked.built = null;
    picked.id = addIndicator('My indicator', BLANK);
    renderInds();
    renderEditor();
    $('indName').select();
  };
  $('indFind').oninput = () => renderInds();
  $('editor').onsubmit = e => {
    e.preventDefault();
    picked.id.name = $('indName').value.trim() || 'My indicator';
    picked.id.code = $('code').value;
    picked.id.on = true;
    picked.id.error = '';
    $('indError').textContent = 'Running…';
    persist();
    renderInds();
    runIndicator(picked.id);
  };
  engine.done = x => {
    if (!$('indicators').open || x !== picked.id) return;
    if ($('indError').textContent !== x.error) {
      $('indError').textContent = x.error;
      renderInds();
    }
    if (!$('indInputs').contains(document.activeElement)) renderInputs();
  };
}
