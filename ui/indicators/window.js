/* The window with all indicators: the built-in ones, your own, and examples to start from. */

import { VIEWS } from '../options.js';
import { inputRows } from './inputs.js';
import { persist } from '../app/saved.js';
import { small, switchBox } from '../common/controls.js';
import { $, button, make } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { addIndicator, engine, removeIndicator, runIndicator, turnIndicator } from './engine.js';
import { BLANK, PRESETS } from './presets.js';
import { isOn, turn } from '../settings/rows.js';
import { allTopics } from '../settings/topics.js';
import { chart, options } from '../state.js';

/* What is open on the right: the id of a built-in topic, or one of your own indicators. */
let picked = 'big';

const isOwn = () => typeof picked !== 'string';

function choose(x) {
  picked = x;
  renderLists();
  renderEditor();
}

/* id: a built-in one; without it the one from last time. */
export function openIndicators(id) {
  if (isOwn() && !chart.inds.includes(picked)) picked = 'big';
  choose(id || picked);
  $('indicators').showModal();
}

/* Opens the window at one of your own indicators. */
export function showIndicator(x) {
  picked = x;
  openIndicators();
}

/* ---- the lists on the left ---- */
const nameButton = (name, props, ...inside) => {
  const b = button(name, () => {}, { className: 'pick', ...props });
  b.append(...inside);
  return b;
};

function renderLists() {
  const words = $('indFind').value.trim().toLowerCase(),
    found = name => name.toLowerCase().includes(words);
  $('builtList').replaceChildren(
    ...allTopics()
      .filter(t => t.ind && found(t.name))
      .map(builtRow),
  );
  $('indList').replaceChildren(...chart.inds.filter(x => found(x.name)).map(ownRow));
  $('presetList').replaceChildren(...Object.keys(PRESETS).filter(found).map(presetRow));
  $('indEmpty').hidden = !!chart.inds.length || !!words;
}

function builtRow(t) {
  const here = t.in.includes(options.view),
    name = nameButton(
      '',
      { onclick: () => choose(t.id), ariaPressed: picked === t.id },
      icon(t.icon),
      make('span', { textContent: t.name }),
    );
  const flip = v => {
    turn(t, v);
    choose(t.id);
  };
  const on = switchBox(here && isOn(t), flip, {
    disabled: !here,
    ariaLabel: `Show ${t.name}`,
    title: here ? '' : `Not on the ${VIEWS[options.view]} view`,
  });
  return make('li', { className: here ? '' : 'away' }, name, on);
}

function ownRow(x) {
  const remove = () => {
    removeIndicator(x);
    choose(picked === x ? chart.inds[0] || 'big' : picked);
  };
  return make(
    'li',
    {},
    nameButton(x.name, {
      onclick: () => choose(x),
      className: 'pick' + (x.error ? ' bad' : ''),
      ariaPressed: x === picked,
    }),
    small('trash', `Remove ${x.name}`, remove),
    switchBox(x.on, v => turnIndicator(x, v), { ariaLabel: `Show ${x.name}` }),
  );
}

function presetRow(name) {
  const add = () => choose(addIndicator(name, PRESETS[name]));
  return make('li', {}, nameButton(name, { onclick: add }), small('plus', `Add ${name}`, add));
}

/* ---- the right side ---- */
const renderInputs = () => $('indInputs').replaceChildren(...inputRows(picked));

function renderEditor() {
  $('builtBox').hidden = isOwn();
  $('editor').hidden = !isOwn();
  if (!isOwn()) return renderBuilt(allTopics().find(t => t.id === picked));
  $('indName').value = picked.name;
  $('code').value = picked.code;
  $('indError').textContent = picked.error;
  renderInputs();
}

function renderBuilt(t) {
  const here = t.in.includes(options.view),
    views = t.in.map(v => VIEWS[v]).join(' or ');
  $('builtBox').replaceChildren(
    make('h2', { textContent: t.name }),
    make('p', { textContent: here ? t.help || '' : `Switch this chart to ${views} to use it.` }),
    ...(here ? t.rows() : []),
  );
}

function run(e) {
  e.preventDefault();
  Object.assign(picked, {
    name: $('indName').value.trim() || 'My indicator',
    code: $('code').value,
    on: true,
    error: '',
  });
  $('indError').textContent = 'Running…';
  persist();
  renderLists();
  runIndicator(picked);
}

export function setUpIndicatorsWindow() {
  $('blank').onclick = () => {
    choose(addIndicator('My indicator', BLANK));
    $('indName').select();
  };
  $('indFind').oninput = renderLists;
  $('editor').onsubmit = run;
  engine.done = x => {
    if (!$('indicators').open || x !== picked) return;
    if ($('indError').textContent !== x.error) {
      $('indError').textContent = x.error;
      renderLists();
    }
    if (!$('indInputs').contains(document.activeElement)) renderInputs();
  };
}
