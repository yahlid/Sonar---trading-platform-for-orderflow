/* The journal panel. */

import { persist } from '../app/saved.js';
import { resetView } from '../app/toolbar.js';
import { $, button, make } from '../common/dom.js';
import { download } from '../common/files.js';
import { two } from '../common/math.js';
import { renderLimits } from './limits.js';
import {
  TICK_VALUE,
  at,
  bookPick,
  bookSay,
  bookSend,
  dollars,
  gain,
  gotIn,
  gotOut,
  groupOf,
  inTicks,
  money,
  openTrade,
  setBookPick,
  setBookSay,
  ticksOf,
  trades,
  travel,
} from './trades.js';
import { market } from '../market/data.js';
import { lasted } from '../market/order-events.js';
import { jump, playback, replayLoaded, startReplay, stopReplay } from '../replay/replay.js';
import { active, chart, charts, redraw, settings, use } from '../state.js';
import { clock, dateText, inZone } from '../time/zones.js';

let bookOpen = '';
/* ---- the panel ---- */
export function renderJournal() {
  if (!$('journalList')) return;
  renderLimits();
  const B = settings.book,
    t = openTrade();
  bookOpen = t?.id || '';
  const n = make('input', {
    type: 'number',
    min: 1,
    max: 9999,
    value: B.n,
    ariaLabel: 'Contracts',
    title: 'Contracts',
    onchange() {
      const v = Math.round(+n.value);
      if (v > 0 && v < 1e4) {
        B.n = v;
        persist();
      }
      n.value = B.n;
    },
  });
  $('journalNow').replaceChildren(
    ...(t
      ? [make('p', { id: 'journalOpen' }), button('I closed it', () => gotOut(), { className: 'wide' })]
      : [
          n,
          button('I bought', () => gotIn(1), { title: 'Writes it down at the last price' }),
          button('I sold', () => gotIn(-1), { title: 'Writes it down at the last price' }),
        ]),
    make('small', {
      textContent:
        bookSay ||
        (t
          ? 'Or right-click the chart where you got out.'
          : 'Only a note to yourself. No order is sent. Or right-click the chart where you got in.'),
      className: bookSay ? 'warn' : '',
    }),
  );
  const list = trades.filter(q => groupOf(q) === B.kind),
    done = list.filter(q => q.t2),
    won = done.filter(q => money(q) > 0),
    sum = done.reduce((a, q) => a + money(q), 0),
    avg = l => (l.length ? l.reduce((a, q) => a + money(q), 0) / l.length : 0),
    lost = done.filter(q => money(q) < 0);
  $('journalSum').replaceChildren(
    ...(done.length
      ? [
          make('b', { textContent: gain(sum), className: sum < 0 ? 'down' : 'up' }),
          ` in ${done.length} trade${done.length === 1 ? '' : 's'}, ${Math.round((won.length / done.length) * 100)}% won. `,
          won.length && lost.length ? `Average win ${dollars(avg(won))}, loss ${dollars(-avg(lost))}.` : '',
          settings.limits.fees ? '' : ' Before fees.',
        ]
      : ['']),
  );
  const rows = [];
  let day = '';
  for (const q of [...list].reverse().slice(0, 300)) {
    const d = dateText(q.t1, { weekday: 'long', day: 'numeric', month: 'short' });
    if (d !== day) rows.push(make('li', { className: 'day', textContent: (day = d) }));
    const m = money(q),
      open = bookPick === q.id;
    const li = make(
        'li',
        { className: q.side > 0 ? 'long' : 'short' },
        button(
          '',
          () => {
            setBookPick(open ? null : q.id);
            renderJournal();
          },
          { ariaExpanded: open, className: 'line' },
        ),
      ),
      b = li.firstChild;
    b.append(
      make('time', { textContent: clock(q.t1) }),
      make('b', { textContent: `${q.side > 0 ? 'Long' : 'Short'} ${q.n} ${q.root}` }),
      make('data', {
        textContent: q.t2 ? gain(m) : 'open',
        className: !q.t2 ? '' : m < 0 ? 'down' : m > 0 ? 'up' : '',
      }),
      make('span', { textContent: q.t2 ? `${at(q, q.p1)} to ${at(q, q.p2)}` : `at ${at(q, q.p1)}` }),
      q.note && !open ? make('small', { textContent: q.note.split('\n')[0] }) : '',
    );
    if (open) li.append(tradeForm(q));
    rows.push(li);
  }
  if (!rows.length)
    rows.push(
      make('li', {
        className: 'day',
        textContent: {
          live: 'No live trades yet.',
          practice: 'No practice trades yet. Replay a recorded day and write down what you would do.',
          sim: 'No trades on simulated prices yet.',
        }[B.kind],
      }),
    );
  if (!$('journalList').contains(document.activeElement) || !/INPUT|TEXTAREA/.test(document.activeElement.tagName))
    $('journalList').replaceChildren(...rows);
  $('journalKind').value = B.kind;
  tickJournal();
}

function tradeForm(q) {
  const save = more => bookSend({ put: { ...q, ...more } }),
    num = (label, value, step, set) => {
      const b = make('input', {
        type: 'number',
        step,
        value,
        onchange() {
          const v = +b.value;
          b.blur();
          if (b.value !== '' && Number.isFinite(v)) save(set(v));
        },
      });
      return make('label', {}, label, b);
    };
  const note = make('textarea', {
    value: q.note,
    placeholder: 'Why did you take it? What did you see?',
    ariaLabel: 'Note',
    onchange() {
      save({ note: note.value });
    },
  });
  let sure = false;
  const go = button('Go to this moment', () => goTo(q));
  const gone = button('Remove', () => {
    if (!sure) {
      sure = true;
      gone.textContent = 'Really remove?';
      return;
    }
    setBookPick(null);
    bookSend({ remove: q.id });
  });
  return make(
    'div',
    { className: 'trade' },
    ...(q.t2
      ? [
          make('p', {
            textContent: `${inTicks(ticksOf(q))} after ${lasted(q.t2 - q.t1)}.${q.best !== null ? ` It went ${q.best} tick${q.best === 1 ? '' : 's'} for you and ${q.worst} against you.` : ''}${q.sim ? ' Simulated prices.' : ''}`,
          }),
        ]
      : []),
    make(
      'div',
      { className: 'nums' },
      num('Contracts', q.n, 1, v => ({ n: Math.max(1, Math.round(v)) })),
      num('In at', at(q, q.p1), q.tick, v => {
        const p1 = Math.round(v / q.tick);
        return { p1, ...(q.t2 ? travel({ ...q, p1 }, q.t2, q.p2) : {}) };
      }),
      ...(q.t2
        ? [
            num('Out at', at(q, q.p2), q.tick, v => {
              const p2 = Math.round(v / q.tick);
              return { p2, ...travel(q, q.t2, p2) };
            }),
          ]
        : []),
    ),
    note,
    make('div', { className: 'group' }, go, gone),
  );
}

export function tickJournal() {
  const t = openTrade(),
    e = $('journalOpen');
  if ((t?.id || '') !== bookOpen) return renderJournal();
  if (!t || !e || !chart.last) return;
  const n = (chart.last[1] - t.p1) * t.side,
    m = n * (TICK_VALUE[t.root] || 0) * t.n;
  e.replaceChildren(
    make('b', { textContent: `${t.side > 0 ? 'Long' : 'Short'} ${t.n} at ${at(t, t.p1)}` }),
    `, now ${inTicks(n)}, ${gain(m)}`,
  );
}

/* ---- back to the moment ---- */
async function goTo(q) {
  const t = q.t1 - 3e4,
    say = s => {
      setBookSay(s);
      renderJournal();
    },
    show = () => {
      for (const c of charts) {
        use(c);
        resetView();
      }
      use(active);
      say('');
    };
  if (
    playback.now &&
    playback.now.src.contract === q.contract &&
    !!playback.now.src.simulated === q.sim &&
    (playback.now.of || '') === q.of &&
    t >= playback.now.from &&
    t <= playback.now.to
  ) {
    playback.now.play = false;
    jump(t);
    return show();
  }
  const list = await fetch('/recordings')
      .then(r => r.json())
      .catch(() => []),
    h = Math.floor(q.t1 / 36e5),
    r = list.find(
      r => r.contract === q.contract && (q.of ? r.id === q.of : !!r.simulated === q.sim) && r.hours.includes(h),
    );
  if (r) {
    say('Loading…');
    const early = Math.floor((q.t1 - 9e5) / 36e5),
      from = r.hours.includes(early) ? early : h;
    try {
      const a = await fetch(`/recording?of=${encodeURIComponent(r.id)}&hour=${from}&count=4`);
      if (!a.ok) throw 0;
      const src = await a.json();
      if (playback.now) stopReplay();
      if (startReplay(src, `${r.contract}${r.simulated ? ', simulated' : ''}`, r.id) && t <= playback.now.to) {
        jump(t);
        return show();
      }
    } catch {
      /* said below */
    }
  } else if (
    !playback.now &&
    !q.of &&
    market.contract === q.contract &&
    q.sim === (market.status === 'demo') &&
    market.book.length &&
    market.book[0].t <= t &&
    t <= market.ms
  ) {
    replayLoaded();
    jump(t);
    return show();
  }
  say(
    q.of || q.kind === 'live'
      ? 'This moment is not in your recordings.'
      : 'This moment is gone. Practice on simulated prices is only kept while the app is open.',
  );
}

function journalFile() {
  const cell = v =>
      `"${String(v)
        .replace(/^([=+@]|-(?![\d.]))/, "'$1")
        .replace(/"/g, '""')}"`,
    day = ms => {
      const d = inZone(ms);
      return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${clock(ms, true)}`;
    };
  const rows = trades.map(t => [
    t.kind === 'live' ? 'live' : t.sim ? 'practice, simulated' : 'practice, replay',
    t.contract,
    t.side > 0 ? 'long' : 'short',
    t.n,
    day(t.t1),
    at(t, t.p1),
    t.t2 ? day(t.t2) : '',
    t.t2 ? at(t, t.p2) : '',
    t.t2 ? ticksOf(t) : '',
    t.t2 ? money(t).toFixed(2) : '',
    t.best ?? '',
    t.worst ?? '',
    t.note,
  ]);
  download(
    'tidemark-journal.csv',
    new Blob(
      [
        '\ufeff' +
          [
            [
              'kind',
              'contract',
              'side',
              'contracts',
              'in',
              'price in',
              'out',
              'price out',
              'ticks',
              'dollars',
              'best ticks',
              'worst ticks',
              'note',
            ],
            ...rows,
          ]
            .map(r => r.map(cell).join(','))
            .join('\r\n'),
      ],
      { type: 'text/csv' },
    ),
  );
}

export function setUpPanel() {
  $('journalKind').onchange = e => {
    settings.book.kind = e.target.value;
    setBookPick(null);
    persist();
    renderJournal();
  };
  $('journalShow').checked = settings.book.show;
  $('journalShow').onchange = e => {
    settings.book.show = e.target.checked;
    persist();
    redraw();
  };
  $('journalSave').onclick = journalFile;
  addEventListener('focus', () => bookSend());
}
