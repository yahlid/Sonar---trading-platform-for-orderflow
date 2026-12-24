/* The window of the signal check. */

import { persist } from '../app/saved.js';
import { $, make } from '../common/dom.js';
import { seek } from '../common/math.js';
import { market } from '../market/data.js';
import { playback } from '../replay/replay.js';
import { active, charts, settings, use } from '../state.js';
import { SIGNALS, judge, newStudy, studyPart } from './measure.js';
import { fullDay } from '../time/session.js';

/* ---- the window ---- */
let studyRun = 0;
export async function openStudy() {
  const list = await fetch('/recordings')
      .then(r => r.json())
      .catch(() => []),
    groups = new Map();
  studyRun++;
  for (const r of list) {
    const k = `${r.root}${r.simulated ? ', simulated' : ''}`;
    if (!groups.has(k)) groups.set(k, { name: k, root: r.root, simulated: r.simulated, parts: [] });
    groups.get(k).parts.push(r);
  }
  const real = [...groups.values()].sort(
      (a, b) => a.simulated - b.simulated || (b.root === market.root) - (a.root === market.root),
    ),
    days = g => new Set(g.parts.flatMap(r => r.hours.map(h => fullDay(h * 36e5)))).size;
  const from = make(
    'select',
    { ariaLabel: 'Data' },
    ...real.map((g, i) =>
      make('option', { value: i, textContent: `${g.name}, ${days(g)} recorded day${days(g) === 1 ? '' : 's'}` }),
    ),
    make('option', {
      value: 'now',
      textContent: `${market.root}, what is loaded now${market.status === 'demo' ? ' (simulated)' : ''}`,
    }),
  );
  const set = settings.study,
    field = (label, k, min) => {
      const b = make('input', {
        type: 'number',
        min,
        value: set[k],
        onchange() {
          const v = +b.value;
          if (b.value !== '' && v >= min && v <= 1e4) {
            set[k] = k === 'cost' ? v : Math.round(v);
            persist();
          }
          b.value = set[k];
        },
      });
      return make('label', {}, label, b);
    };
  const go = make('button', { textContent: 'Check' }),
    say = make('p', { role: 'status' }),
    out = make('div');
  say.textContent = 'What would have happened if you had entered every time one of these marks appeared?';
  const form = make(
    'form',
    {
      onsubmit(e) {
        e.preventDefault();
        const v = from.value;
        runStudy(v === 'now' ? null : real[v], say, out, go);
      },
    },
    from,
    field('Target, ticks', 'target', 1),
    field('Stop, ticks', 'stop', 1),
    field('Minutes at most', 'minutes', 1),
    field('Costs, ticks', 'cost', 0),
    go,
  );
  $('studyBody').replaceChildren(form, say, out);
  $('study').showModal();
}

async function runStudy(group, say, out, go) {
  const run = ++studyRun,
    set = { ...settings.study },
    res = newStudy(),
    c = charts.find(q => q.o.view === 'flow') || active,
    wait = () => new Promise(r => setTimeout(r)),
    root = group ? group.root : market.root,
    sim = group ? group.simulated : market.status === 'demo' || !!playback.now?.src.simulated;
  go.disabled = true;
  out.replaceChildren();
  try {
    const jobs = group
      ? group.parts.flatMap(r => {
          const by = new Map();
          for (const h of r.hours) {
            const d = fullDay(h * 36e5);
            if (!by.has(d)) by.set(d, []);
            by.get(d).push(h);
          }
          return [...by.values()].map((hours, i) => ({ r, hours, first: !i }));
        })
      : [null];
    let before = [];
    for (let i = 0; i < jobs.length; i++) {
      say.textContent = jobs.length > 1 ? `Working on day ${i + 1} of ${jobs.length}…` : 'Working…';
      await wait();
      let t, events;
      const j = jobs[i];
      if (!j) {
        t = [...market.trades];
        events = [...market.log];
      } else {
        t = [];
        events = [];
        for (let h = j.hours[0]; h <= j.hours[j.hours.length - 1]; h += 4) {
          if (!j.hours.some(q => q >= h && q < h + 4)) continue;
          const a = await fetch(`/recording?marks=1&of=${encodeURIComponent(j.r.id)}&hour=${h}&count=4`);
          if (!a.ok) throw Error('A recording could not be read.');
          const m = await a.json();
          for (const x of m.trades) t.push(x);
          for (const x of m.events) events.push(x);
        }
        if (j.first) before = [];
      }
      if (run !== studyRun || !$('study').open) return;
      if (t.length < 100) continue;
      const alone = before.length < 2000,
        from = alone ? t[0][0] + 36e5 : t[0][0],
        ref = alone ? t.slice(0, seek(t, from)) : before; // without an earlier day, the first hour sets the sizes and is not counted
      use(c);
      try {
        if (t[t.length - 1][0] > from) studyPart(res, t, events, ref, root, from, set);
      } finally {
        use(active);
      }
      before = t;
    }
    showStudy(res, set, sim, say, out);
  } catch (e) {
    say.textContent = `This did not work. ${e.message || ''}`;
  } finally {
    go.disabled = false;
  }
}

function showStudy(res, set, sim, say, out) {
  const pct = v => `${Math.round(v * 100)}%`,
    one = v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`,
    [n, win, sum] = res.any;
  if (!n) {
    say.textContent =
      'There is too little data. It needs more than an hour, and the first hour only sets the automatic sizes.';
    return;
  }
  say.textContent = `${res.days.size} day${res.days.size === 1 ? '' : 's'}. Entering at any moment reached the target first ${pct(win / n)} of the time and made ${one(sum / n - set.cost)} ticks on average.`;
  const row = (tag, ...cells) =>
    make(
      'tr',
      {},
      ...cells.map((c, i) => (c instanceof Node ? c : make(tag, { textContent: c, className: i ? 'num' : '' }))),
    );
  const body = Object.entries(SIGNALS).map(([k, [name, way]]) => {
    const q = judge(res.by[k], set),
      td = (s, c = 'num') => make('td', { textContent: s, className: c });
    return make(
      'tr',
      { title: q.more || '' },
      make('td', {}, make('b', { textContent: name }), make('small', { textContent: way })),
      td(q.n),
      td(q.n ? pct(q.win) : ''),
      td(q.n ? pct(q.usual) : ''),
      td(q.n ? one(q.avg) : ''),
      td(q.says, q.tone),
    );
  });
  out.replaceChildren(
    ...(sim
      ? [
          make('p', {
            className: 'sim',
            textContent: 'Simulated market. These results say nothing about the real one.',
          }),
        ]
      : []),
    make(
      'table',
      {},
      make(
        'thead',
        {},
        row(
          'th',
          'After this mark',
          'Entries',
          'Target first',
          'Any moment',
          'Ticks each',
          make('th', { textContent: 'What it says' }),
        ),
      ),
      make('tbody', {}, ...body),
    ),
    make('p', {
      className: 'fine',
      textContent: `Target ${set.target}, stop ${set.stop}, at most ${set.minutes} minutes. Ticks each: the average per entry after ${set.cost} ticks of costs. One entry at a time per kind of mark. "Any moment" is the same direction in the same hour, without a mark. It uses the sizes set on your heatmap. What worked before may not work again, and trying many targets until one looks good proves nothing.`,
    }),
  );
}

export function setUpStudyWindow() {
  $('studyClose').onclick = () => $('study').close();
}
