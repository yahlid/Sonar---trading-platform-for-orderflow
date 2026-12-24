/* The top bar: market, time frame and chart type. */

import { VIEWS } from '../options.js';
import { parseFrame } from '../market/frames.js';
import { syncTime } from './clock.js';
import { leftEdge, putLeftEdge } from './move-chart.js';
import { persist } from './saved.js';
import { FRAMES } from './workspaces.js';
import { $, button, make } from '../common/dom.js';
import { download } from '../common/files.js';
import { icon, iconButton } from '../common/icons.js';
import { closePop, item, openPop, title } from '../common/popup.js';
import { openIndicators } from '../indicators/window.js';
import { barAt, rebuild } from '../market/bars.js';
import { market } from '../market/data.js';
import { syncCard } from '../settings/card.js';
import { renderSettings } from '../settings/window.js';
import { active, chart, options, settings } from '../state.js';
import { palette } from '../theme/palettes.js';
import { skin } from '../theme/theme.js';

export const NEXT = [{}, { view: 'flow' }, { view: 'tpo' }, { frame: '5m' }];
/* The bars around the charts always show and change the chart you used last. */
export function syncBar(c) {
  c.el.filter.hidden = c.o.view !== 'flow';
  skin(c);
  c.s.dirty = true;
  if (c !== active) return;
  const o = c.o;
  $('views').replaceChildren(
    ...Object.entries(VIEWS).map(([k, n]) =>
      iconButton({ bars: 'chart', flow: 'heat', tpo: 'tpo' }[k], n, () => setView(k), { ariaPressed: o.view === k }),
    ),
  );
  const pinned = settings.frames.includes(o.frame),
    own = button('', e => openPop(e.currentTarget, frameMenu()), {
      ariaHasPopup: 'true',
      title: 'Timeframe',
      className: 'now',
      ariaPressed: !pinned,
    });
  own.append(make('span', { textContent: o.frame, className: pinned ? 'known' : '' }), icon('more'));
  $('frames').hidden = o.view !== 'bars';
  $('frames').replaceChildren(
    ...settings.frames.map(f => button(f, () => setFrame(f), { ariaPressed: o.frame === f })),
    own,
  );
  syncTime();
  renderSettings();
  syncCard();
}

export function resetView() {
  Object.assign(chart, { off: options.padRight, end: null, ahead: 0, tx: 0, auto: true, refit: true, dirty: true });
}

function setView(v) {
  options.view = v;
  persist();
  syncBar(active);
  resetView();
}
function setFrame(text) {
  const f = parseFrame(text),
    from = options.keepEdge ? leftEdge() : null;
  if (!f) return false;
  chart.frame = f;
  options.frame = f.id;
  persist();
  syncBar(active);
  rebuild();
  resetView();
  putLeftEdge(from, barAt);
  return true;
}

function frameMenu() {
  const box = make('input', {
      placeholder: '10s, 3m, 500t',
      ariaLabel: 'Your own timeframe',
      value: FRAMES.includes(options.frame) ? '' : options.frame,
    }),
    say = make('small', { textContent: 's, m, h = time   t = trades   v = volume   r = range in ticks' }),
    pin = f => {
      settings.frames = settings.frames.includes(f)
        ? settings.frames.filter(q => q !== f)
        : [...settings.frames, f].sort((a, b) => FRAMES.indexOf(a) - FRAMES.indexOf(b));
      persist();
      syncBar(active);
      const from = $('frames').lastChild;
      closePop();
      openPop(from, frameMenu());
    };
  return [
    title('Timeframe'),
    ...FRAMES.map(f =>
      make(
        'div',
        { className: 'pair' },
        item(f, () => setFrame(f), { ariaPressed: f === options.frame }),
        starButton(settings.frames.includes(f), () => pin(f), 'Keep in the bar'),
      ),
    ),
    make(
      'form',
      {
        className: 'name',
        onsubmit(e) {
          e.preventDefault();
          if (setFrame(box.value)) closePop();
          else {
            box.setAttribute('aria-invalid', true);
            say.textContent = 'Use a number and one letter, like 10s or 500t. Time goes up to 12h.';
          }
        },
      },
      box,
      make('button', { textContent: 'Use' }),
    ),
    say,
  ];
}

export const starButton = (on, f, label) => {
  const b = button('', f, { className: 'star', ariaPressed: on, title: label, ariaLabel: label });
  b.append(icon('star'));
  return b;
};

/* The background is not part of the drawing, so the picture gets its own. */
function background(g, height) {
  if (options.view === 'flow' || options.backFill !== 'gradient') return palette.bg;
  const fade = g.createLinearGradient(0, 0, 0, height);
  fade.addColorStop(0, palette.bg);
  fade.addColorStop(1, palette.bg2);
  return fade;
}

export function savePicture() {
  const p = make('canvas', { width: chart.cv.width, height: chart.cv.height }),
    g = p.getContext('2d');
  g.fillStyle = background(g, p.height);
  g.fillRect(0, 0, p.width, p.height);
  g.drawImage(chart.cv, 0, 0);
  p.toBlob(b => download(`${market.root}-${options.view === 'bars' ? options.frame : options.view}.png`, b));
}

export function setUpAppToolbar() {
  $('pictureButton').onclick = savePicture;
  $('indButton').onclick = () => openIndicators();
}
