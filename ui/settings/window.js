/* The settings window: topics at the left, the settings of one topic at the right. It floats on the chart. */

import { VIEWS } from '../app/workspaces.js';
import { isAbout, putBack, rememberSettings } from './before.js';
import { $, button, make } from '../common/dom.js';
import { floatIn, keepIn } from '../common/floating.js';
import { icon } from '../common/icons.js';
import { openPop, title } from '../common/popup.js';
import { isOn, topicSwitch } from './rows.js';
import { chartTemplates } from './templates.js';
import { groupsHere, topicsHere } from './topics.js';
import { active, options } from '../state.js';

let open = 'bars', // the topic at the right
  find = '',
  was = null; // for Cancel

/* ---- the list at the left ---- */
function topicItem(t) {
  const b = button('', () => show(t.id), { className: 'name', title: t.name });
  b.append(icon(t.icon), make('span', { textContent: t.name }));
  if (t.id === open && !find) b.setAttribute('aria-current', 'true');
  return make(
    'div',
    { className: 'topic' + (t.id === open && !find ? ' open' : '') },
    b,
    ...(isOn(t) === null ? [] : [topicSwitch(t)]),
  );
}

function fillList() {
  const box = $('setsList'),
    y = box.scrollTop;
  box.replaceChildren(
    ...groupsHere().flatMap(([name, list]) => [
      ...(name ? [make('h3', { textContent: name })] : []),
      ...list.map(topicItem),
    ]),
  );
  box.scrollTop = y;
}

/* ---- the settings at the right ---- */
const page = t =>
  make(
    'div',
    { className: 'inside' },
    ...(t.help ? [make('p', { textContent: t.help })] : []),
    ...t.rows(),
  );

/* Hides what does not have the word in it. Says whether anything is left. */
function sift(el, word) {
  const has = r => r.textContent.toLowerCase().includes(word);
  let n = 0;
  for (const r of el.children) {
    let hit = !['P', 'H4'].includes(r.tagName) && has(r);
    if (hit && r.tagName === 'DETAILS') {
      r.open = true;
      if (!has(r.firstChild)) for (const x of r.lastChild.children) x.hidden = !has(x);
    }
    r.hidden = !hit;
    n += hit;
  }
  return n > 0;
}

function found(word) {
  const out = [];
  for (const t of topicsHere()) {
    const el = page(t);
    if (!t.name.toLowerCase().includes(word) && !sift(el, word)) continue;
    out.push(button(t.name, () => show(t.id), { className: 'from', title: `Open ${t.name}` }), el);
  }
  return out.length ? out : [make('small', { textContent: 'Nothing found. Try another word.' })];
}

export function renderSettings() {
  if ($('sets').hidden || !active) return;
  if (!isAbout(was)) was = rememberSettings();
  const box = $('setsBody'),
    y = box.scrollTop,
    had = document.activeElement?.closest?.('#sets') && document.activeElement.ariaLabel,
    word = find.trim().toLowerCase(),
    list = topicsHere();
  if (!list.some(t => t.id === open)) open = list[0].id;
  $('setsName').textContent =
    `Settings, ${VIEWS[options.view].toLowerCase()}${options.view === 'bars' ? ' ' + options.frame : ''}`;
  fillList();
  box.replaceChildren(...(word ? found(word) : [page(list.find(t => t.id === open))]));
  box.scrollTop = y;
  if (had) [...$('sets').querySelectorAll('[aria-label]')].find(e => e.ariaLabel === had)?.focus({ preventScroll: true });
  keepIn($('sets'));
}

function show(topic) {
  open = topic;
  find = $('setsFind').value = '';
  $('setsBody').scrollTop = 0;
  renderSettings();
}

/* ---- opening and closing ---- */
export function openSettings(topic) {
  if ($('sets').hidden) {
    was = rememberSettings();
    $('sets').hidden = false;
    $('setButton').setAttribute('aria-pressed', true);
    floatIn($('sets'), 'sets');
  }
  topic ? show(topic) : renderSettings();
  $('setsList').querySelector('.open')?.scrollIntoView({ block: 'nearest' });
}

export function closeSettings() {
  $('sets').hidden = true;
  $('setButton').setAttribute('aria-pressed', false);
}

function cancel() {
  putBack(was);
  closeSettings();
}

const templates = from => openPop(from, [title('Chart template'), ...chartTemplates(() => templates(from))]);

export function setUpSettingsWindow() {
  $('setsClose').append(icon('close'));
  $('setButton').onclick = () => ($('sets').hidden ? openSettings() : closeSettings());
  $('setsClose').onclick = $('setsOk').onclick = closeSettings;
  $('setsCancel').onclick = cancel;
  $('setsTemplate').onclick = e => templates(e.currentTarget);
  $('setsFind').oninput = e => {
    find = e.target.value;
    $('setsBody').scrollTop = 0;
    renderSettings();
  };
}
