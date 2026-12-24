'use strict';
/* What stands around the charts: the bars, where every group of buttons goes in each style, the clock and the trading hours. */
const STYLES = {
  desk:{name:'Desk', say:'Icons above and on the left, workspaces below', top:['views', 'acts', '', 'market', 'frames', '', 'info', 'wins'], foot:['tabs', '', 'panels', 'time']},
  slate:{name:'Slate', say:'Words and icons in one row, panels on the right edge', top:['market', 'frames', 'views', 'acts', '', 'info', 'wins'], edge:['panels'], foot:['tabs', '', 'time']},
  ink:{name:'Ink', say:'Black and white. Color only shows buying and selling', top:['market', 'views', 'frames', '', 'acts', 'wins'], foot:['tabs', '', 'info', 'panels', 'time']},
  harbor:{name:'Harbor', say:'One menu on the left with everything named', top:['market', 'frames', '', 'info', 'wins'], side:['views', 'acts', 'panels'], foot:['tabs', '', 'time']},
  sheets:{name:'Sheets', say:'Every part is its own sheet, with room around it', top:['tabs', '', 'market', 'frames', 'views', '', 'acts', 'wins'], edge:['panels'], foot:['info', '', 'time']}
};
function setStyle(k) {
  const st = STYLES[k] || STYLES.slate; document.documentElement.dataset.style = STYLES[k] ? k : 'slate';
  for (const bar of ['top', 'side', 'edge', 'foot']) { $(bar).replaceChildren(...(st[bar] || []).map(id => id ? $(id) || parts[id] : make('span', {className:'gap'}))); $(bar).hidden = !st[bar]; }
  if (charts.length) arrange();
}
const parts = Object.fromEntries([...$('parts').children].map(e => [e.id, e]));
for (const b of document.querySelectorAll('[data-icon]')) { const s = make('span', {textContent:b.textContent}); if (!b.title) b.title = b.textContent; b.ariaLabel = b.textContent; b.replaceChildren(icon(b.dataset.icon), s); }
/* A button with an icon and a word. Each style shows both, or one of them. */
const iconButton = (name, label, f, props) => { const b = button('', f, {title:label, ariaLabel:label, ...props}); b.append(icon(name), make('span', {textContent:label})); return b; };
/* ---- the clock, its time zone and the trading hours, at the bottom right ---- */
const ZONES = [['local', 'This computer'], ['America/Los_Angeles', 'Los Angeles'], ['America/Denver', 'Denver'], ['America/Chicago', 'Chicago, the exchange'], ['America/New_York', 'New York'], ['America/Sao_Paulo', 'São Paulo'], ['UTC', 'UTC'], ['Europe/London', 'London'], ['Europe/Berlin', 'Berlin'], ['Europe/Athens', 'Athens'], ['Asia/Jerusalem', 'Jerusalem'], ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Mumbai'], ['Asia/Singapore', 'Singapore'], ['Asia/Tokyo', 'Tokyo'], ['Australia/Sydney', 'Sydney']];
const offsetName = zone => { const keep = G.zone; G.zone = zone; const m = Math.round(zoneShift(Date.now()) / 6e4), a = Math.abs(m); G.zone = keep; return `UTC${m ? (m < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + two(a % 60) : '') : ''}`; };
const HOURS = {eth:['ETH', 'All trading hours'], rth:['RTH', 'Day session only, 9:30 to 16:00 New York']};
const hoursNow = () => O.view === 'tpo' ? O.tpoDay === 'rth' ? 'rth' : 'eth' : O.view === 'flow' ? 'eth' : O.hours;
function syncTime() { const h = $('hours'); h.textContent = HOURS[hoursNow()][0]; h.disabled = O.view === 'flow'; h.title = O.view === 'flow' ? 'The heatmap always shows all hours' : 'Trading hours'; tickClock(); }
function tickClock() { if (G) $('zone').textContent = `${clock(replay ? replay.t : Date.now(), true)}  ${offsetName(G.zone)}`; }
$('zone').onclick = e => openPop(e.currentTarget, [title('Time zone'), ...ZONES.map(([z, n]) => { const b = item(n, () => { G.zone = z; persist(); tickClock(); redraw(); renderNews(); renderJournal(); eventsDue = true; }, {ariaPressed:G.zone === z}); b.append(make('i', {textContent:offsetName(z)})); return b; })]);
$('hours').onclick = e => openPop(e.currentTarget, [title('Trading hours'), ...Object.entries(HOURS).map(([k, [s, n]]) => item(`${s}  ${n}`, () => { if (O.view === 'tpo') O.tpoDay = k === 'rth' ? 'rth' : 'full'; else { O.hours = k; rebuild(); } resetView(); persist(); syncTime(); }, {ariaPressed:hoursNow() === k}))]);

/* ---- start ---- */
loadState(); applyTheme(); openTab(G.tab); setStyle(G.style); renderTools(); setInterval(tickClock, 1000); Promise.all([400, 500, 600].map(w => document.fonts.load(`${w} 12px "Plex Condensed"`))).then(redraw, () => {});
$('eventsFilter').append(bare(pick('Show', () => G.events.kind, v => { G.events.kind = v; renderEvents(); }, [['main', 'Most important'], ['all', 'All events'], ...Object.entries(KINDS)])), number('from', () => G.events.least, v => { G.events.least = Math.round(v); renderEvents(); }, 0));
$('dom').querySelector('.head span').after($('depth')); $('depth').append(...[10, 20, 40, 60].map(n => make('option', {value:n, textContent:n + ' prices'}))); $('depth').value = G.depth; $('depth').onchange = e => { G.depth = +e.target.value; persist(); redraw(); };
$('journalKind').onchange = e => { G.book.kind = e.target.value; bookPick = null; persist(); renderJournal(); }; $('journalShow').checked = G.book.show; $('journalShow').onchange = e => { G.book.show = e.target.checked; persist(); redraw(); }; $('journalSave').onclick = journalFile; addEventListener('focus', () => bookSend());
$('newsFilter').append(bare(pick('Importance', () => G.impact, v => { G.impact = v; renderNews(); }, [['High', 'High only'], ['Medium', 'Medium and up'], ['Low', 'All']])), bare(pick('Currency', () => G.country, v => { G.country = v; renderNews(); }, ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'All'].map(c => [c, c]))));
setInterval(tickNews, 1000); setInterval(renderNews, 60000); new ResizeObserver(() => { if (!newsSeen) renderNews(); }).observe($('newsList'));
mergeNews(); bookSend(); connect(); frame();
