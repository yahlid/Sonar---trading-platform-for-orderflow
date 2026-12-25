/* Shows the moment of a trade again: in the replay that runs, in a recording, or in what is loaded. */

import { renderJournal } from './panel.js';
import { setBookSay } from './trades.js';
import { resetView } from '../app/toolbar.js';
import { market } from '../market/data.js';
import { jump, playback, replayLoaded, startReplay, stopReplay } from '../replay/replay.js';
import { active, charts, use } from '../state.js';

const BEFORE = 3e4; // starts half a minute before you got in
const LEAD = 9e5; // and loads a quarter of an hour before that, so the chart is not empty
const HOUR = 36e5;

export async function goTo(trade) {
  const t = trade.t1 - BEFORE;
  if (isPlaying(trade, t)) playback.now.play = false;
  else if (!(await openRecording(trade, t)) && !openLoaded(trade, t))
    return say(
      trade.of || trade.kind === 'live'
        ? 'This moment is not in your recordings.'
        : 'This moment is gone. Practice on simulated prices is only kept while the app is open.',
    );
  jump(t);
  for (const c of charts) {
    use(c);
    resetView();
  }
  use(active);
  say('');
}

function say(words) {
  setBookSay(words);
  renderJournal();
}

function isPlaying(trade, t) {
  const now = playback.now;
  return (
    now &&
    now.src.contract === trade.contract &&
    !!now.src.simulated === trade.sim &&
    (now.of || '') === trade.of &&
    t >= now.from &&
    t <= now.to
  );
}

const get = path =>
  fetch(path)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);

/* Each says whether the moment is there now. */
async function openRecording(trade, t) {
  const hour = Math.floor(trade.t1 / HOUR),
    early = Math.floor((trade.t1 - LEAD) / HOUR),
    fits = r => r.contract === trade.contract && (trade.of ? r.id === trade.of : !!r.simulated === trade.sim),
    r = (await get('/recordings'))?.find(r => fits(r) && r.hours.includes(hour));
  if (!r) return false;
  say('Loading…');
  const from = r.hours.includes(early) ? early : hour,
    src = await get(`/recording?of=${encodeURIComponent(r.id)}&hour=${from}&count=4`);
  if (!src) return false;
  if (playback.now) stopReplay();
  return startReplay(src, `${r.contract}${r.simulated ? ', simulated' : ''}`, r.id) && t <= playback.now.to;
}

function openLoaded(trade, t) {
  const here =
    !playback.now &&
    !trade.of &&
    market.contract === trade.contract &&
    trade.sim === (market.status === 'demo') &&
    trade.run === market.run &&
    market.book[0]?.t <= t &&
    t <= market.ms;
  if (here) replayLoaded();
  return here;
}
