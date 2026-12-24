/* The floating settings of one drawing. */

import { drawingHue } from './change.js';
import { showMini } from './mini.js';
import { fieldRow, lineRow } from './rows.js';
import { templateRows } from './templates.js';
import { part } from '../../common/controls.js';
import { make } from '../../common/dom.js';
import { fmt } from '../../common/format.js';
import { icon } from '../../common/icons.js';
import { removeDrawing } from '../edit.js';
import { FIELD, fieldsOf } from '../fields.js';
import { changed } from '../history.js';
import { TOOL } from '../tools.js';
import { fillCard, openCard } from '../../settings/card.js';
import { hueButton } from '../../settings/hue.js';
import { active, chart } from '../../state.js';
import { inZone, zoneShift } from '../../time/zones.js';

export function openDrawing(d) {
  const t = TOOL[d.type];
  openCard({
    of: d,
    icon: icon('i', { i: t.ic }),
    name: t.name,
    rows: () => rows(d),
    drop: () => removeDrawing(d),
    clear: t.clear && chart.geo?.X && d.pts.map(p => chart.geo.X(p.t)).sort((a, b) => a - b),
  });
}

function rows(d) {
  const t = TOOL[d.type],
    show = t.parts
      ? t.parts.flatMap(([name, keys]) => (name ? [part(d.type, name, ...group(d, keys))] : group(d, keys)))
      : fieldsOf(d.type)
          .filter(k => k !== 'levels' && (k !== 'dash' || t.plain))
          .map(k => row(d, k));
  if (d.levels && t.set.includes('levels')) show.push(part(d.type, 'Levels', fieldRow(d, 'levels')));
  if (d.pts.length < 8 && !d.data) show.push(part(d.type, 'Points', ...d.pts.map(point)));
  show.push(part(d.type, 'Templates', ...templateRows(d, fillCard)));
  return show;
}

/* Colors that belong to nothing else stand together at the end. */
function group(d, keys) {
  const isPaint = k => !Array.isArray(k) && FIELD[k][1] === 'color' && FIELD[k][2],
    paints = keys.filter(isPaint).map(k => {
      const name = FIELD[k][0];
      return make('div', { className: 'swatch' }, hueButton(drawingHue(d, k, name)), name);
    }),
    list = keys.filter(k => !isPaint(k) && isUsed(d, k)).map(k => row(d, k));
  return paints.length ? [...list, make('div', { className: 'paints' }, ...paints)] : list;
}

/* The row size of a profile is a number of rows or of ticks: only the one you chose is there. */
const isUsed = (d, k) => (k !== 'profCount' || d.profBy === 'rows') && (k !== 'profRow' || d.profBy === 'ticks');

function row(d, k) {
  if (Array.isArray(k)) return lineRow(d, k);
  if (k !== 'profBy') return fieldRow(d, k, () => showMini(active));
  return fieldRow(d, k, () => {
    if (d.profBy === 'ticks' && !d.profRow) d.profRow = 4;
    fillCard();
  });
}

/* Price and time of a point, typed in. */
function point(p, i) {
  const when = make('input', {
    type: 'datetime-local',
    step: 1,
    value: inZone(p.t).toISOString().slice(0, 19),
    ariaLabel: `Time of point ${i + 1}`,
    onchange() {
      const at = Date.parse(when.value + 'Z');
      if (!at) return;
      p.t = at - zoneShift(at);
      changed();
    },
  });
  const price = make('input', {
    type: 'number',
    step: chart.tick,
    value: fmt(p.p),
    ariaLabel: `Price of point ${i + 1}`,
    onchange() {
      const v = Math.round(parseFloat(price.value) / chart.tick);
      if (Number.isFinite(v)) {
        p.p = v;
        changed();
      }
      price.value = fmt(p.p);
    },
  });
  return make('div', { className: 'point' }, price, when);
}
