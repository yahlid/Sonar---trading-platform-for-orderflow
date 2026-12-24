/* The settings window. */

import { VIEWS } from '../app/workspaces.js';
import { $, make } from '../common/dom.js';
import { floatIn, keepIn } from '../common/floating.js';
import { topicRow } from './rows.js';
import { topicsHere } from './topics.js';
import { active, options } from '../state.js';

/* ---- the panel ---- */
let openTopic = null;
let find = '';
export function renderSettings() {
  if ($('sets').hidden || !active) return;
  const box = $('setsBody'),
    y = box.scrollTop,
    had = document.activeElement?.closest?.('#setsBody') && document.activeElement.ariaLabel;
  $('setsName').textContent =
    `Settings, ${VIEWS[options.view].toLowerCase()}${options.view === 'bars' ? ' ' + options.frame : ''}`;
  const q = find.trim().toLowerCase(),
    list = topicsHere()
      .map(t => {
        if (!q)
          return topicRow(t, openTopic === t.id, () => {
            openTopic = openTopic === t.id ? null : t.id;
            renderSettings();
          });
        const whole = t.name.toLowerCase().includes(q),
          el = topicRow(t, true, () => {
            find = $('setsFind').value = '';
            openTopic = t.id;
            renderSettings();
          });
        if (whole) return el;
        let n = 0;
        const has = r => r.textContent.toLowerCase().includes(q);
        for (const r of el.querySelector('.inside').children) {
          let hit = r.tagName !== 'P' && has(r);
          if (hit && r.tagName === 'DETAILS') {
            r.open = true;
            if (!has(r.firstChild)) for (const x of r.lastChild.children) x.hidden = !has(x);
          }
          r.hidden = !hit;
          n += hit;
        }
        return n ? el : null;
      })
      .filter(Boolean);
  box.replaceChildren(...(list.length ? list : [make('small', { textContent: 'Nothing found. Try another word.' })]));
  box.scrollTop = y;
  if (had) [...box.querySelectorAll('[aria-label]')].find(e => e.ariaLabel === had)?.focus({ preventScroll: true });
  keepIn($('sets'));
}

export function openSettings(topic) {
  if (topic) {
    openTopic = topic;
    find = $('setsFind').value = '';
  }
  $('look').hidden = true;
  $('lookButton').setAttribute('aria-pressed', false);
  $('sets').hidden = false;
  $('setButton').setAttribute('aria-pressed', true);
  renderSettings();
  floatIn($('sets'), 'sets');
  if (topic) $('setsBody').querySelector('.topic.open')?.scrollIntoView({ block: 'nearest' });
}

function closeSettings() {
  $('sets').hidden = true;
  $('setButton').setAttribute('aria-pressed', false);
}

export function setUpSettingsWindow() {
  $('setButton').onclick = () => ($('sets').hidden ? openSettings() : closeSettings());
  $('setsClose').onclick = closeSettings;
  $('setsFind').oninput = e => {
    find = e.target.value;
    renderSettings();
  };
}
