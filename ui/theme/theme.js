/* The colors in use now. */

import { persist } from '../app/saved.js';
import { ink, light } from '../common/colors.js';
import { renderSettings } from '../settings/window.js';
import { charts, options, redraw, settings } from '../state.js';
import { COLOUR, LOOKS, PARTS, THEMES, palette } from './palettes.js';

export const deskTheme = (scale, own) => cleanTheme({ name: 'Desk', main: THEMES.Desk, own, scale });

/* The look of version 1.2. Whoever still has the colors Tidemark came with gets the new ones. Colors changed by hand stay. */
export const newLook = t =>
  t.name === 'Tidemark' &&
  Object.keys(t.own).every(k => /^(bk|at|dc)_/.test(k)) &&
  Object.entries(THEMES.Tidemark).every(([k, v]) => t.main[k].toLowerCase() === v)
    ? deskTheme(t.scale, t.own)
    : t;

/* The same for the change before that one. */
export function newDesign(t) {
  const old = THEMES['Mint and orange'];
  if (t?.name === 'Tidemark' && t.main)
    t.main = Object.fromEntries(Object.entries(t.main).filter(([k, v]) => String(v).toLowerCase() !== old[k]));
  return t;
}

/* Which colors can be made see-through. Backgrounds, the colors of the program itself and colors that are blended with others cannot. */
export const seeThrough = k =>
  !/(^|_)(bg2?|heat\d|bid\d|ask\d|dot\w+|volUp|volDown|profValue|profOut)$/.test(k) && !PARTS.App.some(p => p[0] === k);

/* Accept only known keys with real color values, wherever a theme came from. */
export function cleanTheme(t) {
  const main = { ...THEMES.Tidemark },
    own = {},
    keys = Object.values(PARTS)
      .flat()
      .map(p => p[0]);
  for (const k in main) if (COLOUR.test(t?.main?.[k])) main[k] = t.main[k].slice(0, 7);
  for (const k of keys) if (COLOUR.test(t?.own?.[k])) own[k] = seeThrough(k) ? t.own[k] : t.own[k].slice(0, 7);
  for (const p of ['', 'bk_', 'at_', 'dc_'])
    if (COLOUR.test(t?.own?.[p + 'cvd'])) for (const k of ['cvdUp', 'cvdDown']) own[p + k] ||= t.own[p + 'cvd']; // one color in older versions
  return {
    name: String(t?.name || 'Tidemark').slice(0, 40),
    base: THEMES[t?.base] ? t.base : THEMES[t?.name] ? t.name : '',
    main,
    own,
    scale: Math.min(1.25, Math.max(0.9, +t?.scale || 1)),
  };
}

export function applyTheme() {
  const t = settings.theme,
    stock = THEMES[t.base]?.own || {};
  for (const list of Object.values(PARTS))
    for (const [k, , from] of list) palette[k] = t.own[k] || stock[k] || from(t.main);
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

/* ---- appearance ---- */
/* A new theme keeps the changes made to the heatmap styles, which have colors of their own. */
export function setTheme(n) {
  const t = settings.theme,
    kept = Object.fromEntries(Object.entries(t.own).filter(([k]) => /^(bk|at|dc)_/.test(k)));
  settings.theme = settings.themes[n]
    ? cleanTheme(settings.themes[n])
    : cleanTheme({ name: n, base: n, main: THEMES[n], own: kept, scale: t.scale });
  applyTheme();
  persist();
  renderSettings();
}
