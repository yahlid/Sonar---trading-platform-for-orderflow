/* The bar and menu of the replay. */

import { $, button, make } from '../common/dom.js';
import { closePop, item, openPop, popFrom, rule, title } from '../common/popup.js';
import { market } from '../market/data.js';
import {
  SPEEDS,
  jump,
  play,
  playback,
  replayLoaded,
  startReplay,
  stepBack,
  stepOn,
  stopReplay,
  syncReplay,
} from './replay.js';
import { openStudy } from '../study/window.js';
import { clock, dateText } from '../time/zones.js';

/* ---- choosing what to replay ---- */
async function replayMenu(from) {
  const say = make('small', { role: 'status' }),
    hours = h => `${clock(h * 36e5)}`,
    list = await fetch('/recordings')
      .then(r => r.json())
      .catch(() => []);
  const days = new Map();
  for (const r of list)
    for (const h of r.hours) {
      const d = dateText(h * 36e5, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
        k = `${r.id}|${d}`;
      if (!days.has(k)) days.set(k, { r, d, hours: [] });
      days.get(k).hours.push(h);
    }
  const all = [...days.values()].sort((a, b) => b.hours[0] - a.hours[0]),
    day = make(
      'select',
      { ariaLabel: 'Day' },
      ...all.map((x, i) =>
        make('option', { value: i, textContent: `${x.d}, ${x.r.contract}${x.r.simulated ? ' (simulated)' : ''}` }),
      ),
    ),
    hour = make('select', { ariaLabel: 'From' }),
    size = list.reduce((a, r) => a + r.bytes, 0);
  const fill = () =>
    hour.replaceChildren(
      ...all[day.value].hours.map(h => make('option', { value: h, textContent: 'from ' + hours(h) })),
    );
  if (all.length) {
    day.onchange = fill;
    fill();
  }
  const go = async () => {
    const { r } = all[day.value];
    say.textContent = 'Loading…';
    try {
      const a = await fetch(`/recording?of=${encodeURIComponent(r.id)}&hour=${hour.value}&count=4`);
      if (!a.ok) throw 0;
      const src = await a.json();
      if (!startReplay(src, `${r.contract}${r.simulated ? ', simulated' : ''}`, r.id)) throw 0;
      closePop();
    } catch {
      say.textContent = 'This recording could not be opened.';
    }
  };
  openPop(from, [
    title('Replay'),
    ...(all.length
      ? [
          make('div', { className: 'name' }, day, hour, button('Open', go)),
          make('small', {
            textContent: `Loads up to 4 hours. All recordings together: ${(size / 1e6).toFixed(1)} MB, in the folder "recordings".`,
          }),
        ]
      : [
          make('small', {
            textContent:
              market.status === 'demo'
                ? 'Nothing recorded yet. Rithmic data is recorded by itself. The simulated market is only recorded if you start the app with --record.'
                : 'Nothing recorded yet. The first minute is saved after about a minute.',
          }),
        ]),
    rule(),
    item(`Replay what is loaded now${market.book.length ? `, from ${clock(market.book[0].t)}` : ''}`, replayLoaded, {
      disabled: !market.book.length,
    }),
    item('Check how well the marks work…', openStudy),
    say,
  ]);
}

export function setUpControls() {
  $('replayPlay').onclick = play;
  $('replayOn').onclick = stepOn;
  $('replayBack').onclick = stepBack;
  $('replayEnd').onclick = stopReplay;
  $('replaySpeed').append(...SPEEDS.map(v => make('option', { value: v, textContent: v + '×' })));
  $('replaySpeed').value = 1;
  $('replaySpeed').onchange = e => {
    playback.now.speed = +e.target.value;
    syncReplay();
  };
  $('replayAt').oninput = e => {
    const R = playback.now;
    R.play = false;
    R.drag = true;
    $('replayClock').textContent = clock(+e.target.value, true);
  };
  $('replayAt').onchange = e => {
    playback.now.drag = false;
    jump(+e.target.value);
  };
  addEventListener('keydown', e => {
    if (!playback.now || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) || $('indicators').open) return;
    const f = { ' ': play, ArrowRight: stepOn, ArrowLeft: stepBack }[e.key];
    if (f) {
      e.preventDefault();
      f();
    }
  });
  $('replayButton').onclick = e => {
    const b = e.currentTarget;
    if (popFrom === b) return closePop();
    if (playback.now) return stopReplay();
    replayMenu(b);
  };
}
