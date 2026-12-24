/* The parts below the chart. Each one draws itself and gives [its name, its scale]. */

import { drawCustom } from './panes/custom.js';
import { cvdOfBars } from './panes/cvd.js';
import { drawDelta } from './panes/delta.js';
import { drawStats, statNames } from './panes/stats.js';
import { drawVolume } from './panes/volume.js';
import { AXIS } from './scale.js';
import { clip, font, seg, text } from '../common/canvas.js';
import { palette } from '../theme/palettes.js';

const PANES = { volume: drawVolume, delta: drawDelta, stats: drawStats };

/* v: the picture of the bars, with y0 and h of this part. id: its name, or an indicator of your own. */
export function drawPane(v, id) {
  if (id === 'cvd') return cvdOfBars(v);
  const { g, W, pw, y0, h } = v;
  seg(g, palette.edge, [
    [0, y0 + 0.5],
    [W, y0 + 0.5],
  ]);
  let names;
  clip(g, 0, y0, pw, h, () => (names = PANES[id] ? PANES[id](v) : drawCustom(v, id)));
  if (!names) return statNames(v);
  clip(g, pw, y0, AXIS, h, () => {
    font(g, 11);
    text(g, names[0], pw + 8, y0 + 13, palette.dim);
    text(g, names[1], pw + 8, y0 + 28, palette.text);
  });
}
