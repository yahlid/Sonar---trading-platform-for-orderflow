/* The clock, time zone and trading hours at the bottom right. */

import { persist } from './saved.js';
import { resetView } from './toolbar.js';
import { $, make } from '../common/dom.js';
import { two } from '../common/math.js';
import { item, openPop, title } from '../common/popup.js';
import { renderJournal } from '../journal/panel.js';
import { rebuild } from '../market/bars.js';
import { setEventsDue } from '../market/order-events.js';
import { renderNews } from '../panels/news.js';
import { playback } from '../replay/replay.js';
import { options, redraw, settings } from '../state.js';
import { HOURS, hoursNow } from '../time/session.js';
import { clock, zoneShift } from '../time/zones.js';

/* ---- the clock, its time zone and the trading hours, at the bottom right ---- */
export const ZONES = [
  ['local', 'This computer'],
  ['America/Los_Angeles', 'Los Angeles'],
  ['America/Denver', 'Denver'],
  ['America/Chicago', 'Chicago, the exchange'],
  ['America/New_York', 'New York'],
  ['America/Sao_Paulo', 'São Paulo'],
  ['UTC', 'UTC'],
  ['Europe/London', 'London'],
  ['Europe/Berlin', 'Berlin'],
  ['Europe/Athens', 'Athens'],
  ['Asia/Jerusalem', 'Jerusalem'],
  ['Asia/Dubai', 'Dubai'],
  ['Asia/Kolkata', 'Mumbai'],
  ['Asia/Singapore', 'Singapore'],
  ['Asia/Tokyo', 'Tokyo'],
  ['Australia/Sydney', 'Sydney'],
];

export const offsetName = zone => {
  const keep = settings.zone;
  settings.zone = zone;
  const m = Math.round(zoneShift(Date.now()) / 6e4),
    a = Math.abs(m);
  settings.zone = keep;
  return `UTC${m ? (m < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + two(a % 60) : '') : ''}`;
};

export function syncTime() {
  const h = $('hours');
  h.textContent = HOURS[hoursNow()][0];
  h.disabled = options.view === 'flow';
  h.title = options.view === 'flow' ? 'The heatmap always shows all hours' : 'Trading hours';
  tickClock();
}

export function tickClock() {
  if (settings)
    $('zone').textContent = `${clock(playback.now ? playback.now.t : Date.now(), true)}  ${offsetName(settings.zone)}`;
}

/* After another time zone or another way to write dates: everything that shows a time is made again. */
export function timeChanged() {
  persist();
  tickClock();
  redraw();
  renderNews();
  renderJournal();
  setEventsDue(true);
}

export function setHours(k) {
  if (options.view === 'tpo') options.tpoDay = k === 'rth' ? 'rth' : 'full';
  else {
    options.hours = k;
    rebuild();
  }
  resetView();
  persist();
  syncTime();
}

export function setUpClock() {
  $('zone').onclick = e =>
    openPop(e.currentTarget, [
      title('Time zone'),
      ...ZONES.map(([z, n]) => {
        const b = item(
          n,
          () => {
            settings.zone = z;
            timeChanged();
          },
          { ariaPressed: settings.zone === z },
        );
        b.append(make('i', { textContent: offsetName(z) }));
        return b;
      }),
    ]);
  $('hours').onclick = e =>
    openPop(e.currentTarget, [
      title('Trading hours'),
      ...Object.entries(HOURS).map(([k, [s, n]]) =>
        item(
          `${s}  ${n}`,
          () => {
            setHours(k);
          },
          { ariaPressed: hoursNow() === k },
        ),
      ),
    ]);
}
