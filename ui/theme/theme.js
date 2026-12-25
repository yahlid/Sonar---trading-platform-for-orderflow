/* The colors in use now. */

import { persist } from '../app/saved.js';
import { ink, light } from '../common/colors.js';
import { DESK, askProgram } from '../common/files.js';
import { renderSettings } from '../settings/window.js';
import { charts, options, redraw, settings } from '../state.js';
import { COLORS, COLOUR, FRAME, LOOKS, THEMES, palette } from './palettes.js';

const DARK = 'Dark theme',
  LIGHT = 'Light theme';

/* Which colors can be made see-through. Backgrounds, the colors of the program itself and colors that are blended with others cannot. */
export const seeThrough = k =>
  !/(^|_)(bg2?|heat\d|bid\d|ask\d|dot\w+|volUp|volDown|profValue|profOut|profPeak|profThin)$/.test(k) && !(k in FRAME);

/* Older versions had more themes and themes of your own. The light ones become the light theme, all others the dark one. */
const nameOf = t =>
  Object.hasOwn(THEMES, t?.name ?? '') ? t.name : COLOUR.test(t?.main?.bg) && light(t.main.bg) ? LIGHT : DARK;

/* Accept only known keys with real color values, wherever a theme came from. */
export function cleanTheme(t) {
  const own = {};
  for (const k in COLORS) if (COLOUR.test(t?.own?.[k])) own[k] = seeThrough(k) ? t.own[k] : t.own[k].slice(0, 7);
  for (const p of ['', 'bk_', 'at_', 'dc_'])
    if (COLOUR.test(t?.own?.[p + 'cvd'])) for (const k of ['cvdUp', 'cvdDown']) own[p + k] ||= t.own[p + 'cvd']; // one color in older versions
  return { name: nameOf(t), own, scale: Math.min(1.25, Math.max(0.9, +t?.scale || 1)) };
}

/* The colors you changed in the theme that is not in use now. */
export const cleanThemes = all =>
  Object.fromEntries(
    Object.keys(THEMES)
      .filter(n => all?.[n])
      .map(n => [n, cleanTheme({ ...all[n], name: n })]),
  );

export function applyTheme() {
  const t = settings.theme;
  for (const k in COLORS) palette[k] = t.own[k] || COLORS[k](THEMES[t.name]);
  const css = document.documentElement.style;
  for (const [v, k] of [
    ['bg', 'app'],
    ['chart', 'bg'],
    ['panel', 'panel'],
    ['line', 'edge'],
    ['text', 'uiText'],
    ['dim', 'uiDim'],
    ['mark', 'accent'],
    ['buy', 'tagUp'],
    ['sell', 'tagDown'],
    ['news', 'newsHigh'],
    ['notice', 'notice'],
  ])
    css.setProperty('--' + v, palette[k]);
  css.setProperty('--ink', ink(palette.uiText));
  css.setProperty('color-scheme', light(palette.app) ? 'light' : 'dark');
  for (const c of charts) skin(c);
  if (DESK) askProgram('title', { light: light(palette.app) }).catch(() => {}); // the bar above the page belongs to Windows
  redraw();
}

/* A heatmap style has its own background, so everything set into that chart takes it too. */
export function skin(c) {
  const pre = c.o.view === 'flow' && LOOKS[c.o.look].pre;
  for (const [v, k] of [
    ['chart', 'bg'],
    ['dim', 'dim'],
    ['text', 'text'],
  ])
    c.el?.cell.style[pre ? 'setProperty' : 'removeProperty'](
      v === 'chart' ? '--chart' : '--on' + v,
      pre ? palette[`${pre}_${k}`] : undefined,
    );
  if (!c.el) return;
  const o = c.o,
    plot = c.el.plot.style,
    fade = o.view !== 'flow' && o.backFill === 'gradient' ? `linear-gradient(${palette.bg}, ${palette.bg2})` : '';
  if (plot.backgroundImage !== fade) plot.backgroundImage = fade;
  c.el.cell.classList.toggle('leftScale', o.side === 'left');
}

/* A color of the theme. The heatmap styles have colors of their own, so there the same thing is another color. */
export const themeKey = key => {
  const pre = options.view === 'flow' && LOOKS[options.look].pre;
  return pre && `${pre}_${key}` in palette ? `${pre}_${key}` : key;
};

/* ---- choosing ---- */
function wear(theme) {
  settings.theme = theme;
  applyTheme();
  persist();
  renderSettings();
}

/* Each theme keeps the colors you changed in it. */
export function setTheme(name) {
  const now = settings.theme;
  if (name === now.name) return;
  settings.themes[now.name] = now;
  wear(cleanTheme({ ...settings.themes[name], name, scale: now.scale }));
}

export const resetColors = () => wear({ ...settings.theme, own: {} });
