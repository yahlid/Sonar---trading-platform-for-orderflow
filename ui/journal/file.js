/* The journal as a file for Excel. */

import { at, money, ticksOf, trades } from './trades.js';
import { download } from '../common/files.js';
import { two } from '../common/math.js';
import { clock, inZone } from '../time/zones.js';

function day(ms) {
  const d = inZone(ms);
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${clock(ms, true)}`;
}

const closed = f => t => (t.t2 ? f(t) : ''); // empty while the trade is open

const COLUMNS = {
  kind: t => (t.kind === 'live' ? 'live' : t.sim ? 'practice, simulated' : 'practice'),
  market: t => t.root,
  contract: t => t.contract,
  side: t => (t.side > 0 ? 'long' : 'short'),
  contracts: t => t.n,
  in: t => day(t.t1),
  'price in': t => at(t, t.p1),
  out: closed(t => day(t.t2)),
  'price out': closed(t => at(t, t.p2)),
  ticks: closed(t => ticksOf(t)),
  dollars: closed(t => money(t).toFixed(2)),
  'best ticks': t => t.best ?? '',
  'worst ticks': t => t.worst ?? '',
  note: t => t.note,
};

/* In quotes, and nothing in it can start a formula. */
const cell = v =>
  `"${String(v)
    .replace(/^([=+@]|-(?![\d.]))/, "'$1")
    .replace(/"/g, '""')}"`;

export function journalFile() {
  const rows = [Object.keys(COLUMNS), ...trades.map(t => Object.values(COLUMNS).map(f => f(t)))],
    text = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  download('flowdex-journal.csv', new Blob([text], { type: 'text/csv' }));
}
