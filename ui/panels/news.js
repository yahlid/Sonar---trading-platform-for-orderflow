/* The economic calendar. */

import { tab } from '../app/workspaces.js';
import { newsShown } from '../chart/overlays.js';
import { $, button, make } from '../common/dom.js';
import { bare, pick } from '../common/fields.js';
import { two } from '../common/math.js';
import { store } from '../common/store.js';
import { market } from '../market/data.js';
import { redraw, settings } from '../state.js';
import { clock, dateText, zoneShift } from '../time/zones.js';

/* ---- news ---- */
let calendar = [];
let mine = store.get('events', []);
let newsSeen = false;
export const mergeNews = () => {
  market.news = [...calendar, ...mine.map(e => ({ ...e, country: 'Mine', impact: 'High', mine: true }))].sort(
    (a, b) => a.t - b.t,
  );
  redraw();
  renderNews();
};

export function countdown(ms) {
  const s = Math.max(0, Math.round(ms / 1000)),
    h = Math.floor(s / 3600);
  return h >= 24
    ? `${Math.floor(h / 24)}d ${h % 24}h`
    : h
      ? `${h}h ${two(Math.floor(s / 60) % 60)}m`
      : `${Math.floor(s / 60)}m ${two(s % 60)}s`;
}

export function renderNews() {
  const list = $('newsList'),
    now = Date.now(),
    shown = newsShown(),
    upcoming = shown.find(e => e.t > now),
    out = [];
  let day = '';
  for (const e of shown) {
    const d = dateText(e.t, { weekday: 'long', day: 'numeric', month: 'short' });
    if (d !== day) out.push(make('li', { className: 'day', textContent: (day = d) }));
    const facts = [
      e.actual && 'Actual ' + e.actual,
      e.forecast && 'forecast ' + e.forecast,
      e.previous && 'previous ' + e.previous,
    ]
      .filter(Boolean)
      .join(', ');
    const li = make(
      'li',
      { className: `${e.t < now ? 'past ' : ''}${e.impact === 'High' ? 'high' : ''}` },
      make('time', { textContent: clock(e.t) }),
      make('div', {}, make('b', { textContent: e.title }), facts ? make('small', { textContent: facts }) : ''),
    );
    if (e.mine)
      li.append(
        button('Remove', () => {
          mine = mine.filter(m => m.t !== e.t || m.title !== e.title);
          store.set('events', mine);
          mergeNews();
        }),
      );
    if (e === upcoming) li.classList.add('next');
    out.push(li);
  }
  if (!out.length)
    out.push(
      make('li', { className: 'day', textContent: 'Nothing to show. Try a lower importance, or add your own event.' }),
    );
  const y = list.scrollTop;
  list.replaceChildren(...out);
  list.scrollTop = y;
  $('newsNote').textContent = market.newsNote;
  tickNews();
  if (!newsSeen && list.clientHeight && shown.length) {
    newsSeen = true;
    list.scrollTop = upcoming
      ? Math.max(0, list.querySelector('.next').offsetTop - list.offsetTop - 60)
      : list.scrollHeight;
  }
}

function tickNews() {
  const e = newsShown().find(x => x.t > Date.now()),
    soon = e && e.t - Date.now() < 36e5;
  $('next').textContent = e ? `${e.title} in ${countdown(e.t - Date.now())}` : '';
  $('next').hidden = !e || (!soon && !tab().panels.news.on);
}

export function setCalendar(value) {
  return (calendar = value);
}

export function setUpNews() {
  $('newsForm').onsubmit = e => {
    e.preventDefault();
    const at = Date.parse($('newsWhen').value + 'Z'),
      t = at - zoneShift(at),
      name = $('newsTitle').value.trim();
    if (!t || !name) return;
    mine = [...mine, { t, title: name }];
    store.set('events', mine);
    e.target.reset();
    mergeNews();
  };
  $('newsFilter').append(
    bare(
      pick(
        'Importance',
        () => settings.impact,
        v => {
          settings.impact = v;
          renderNews();
        },
        [
          ['High', 'High only'],
          ['Medium', 'Medium and up'],
          ['Low', 'All'],
        ],
      ),
    ),
    bare(
      pick(
        'Currency',
        () => settings.country,
        v => {
          settings.country = v;
          renderNews();
        },
        ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'All'].map(c => [c, c]),
      ),
    ),
  );
  setInterval(tickNews, 1000);
  setInterval(renderNews, 60000);
  new ResizeObserver(() => {
    if (!newsSeen) renderNews();
  }).observe($('newsList'));
}
