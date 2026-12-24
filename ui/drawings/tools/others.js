/* Emojis and the quick measure. What stands in a tool is explained in ../tools.js. */

import { ICONS } from '../../common/icons.js';
import { measured2 } from '../measure.js';
import { palette } from '../../theme/palettes.js';

export const others = {
  sign: {
    name: 'Sign',
    on: 0,
    n: 1,
    ic: ICONS.smile,
    set: ['size'],
    plain: true,
    def: { size: 26, text: '👍' },
    draw(k) {
      const [x, y] = k.p[0];
      k.say(k.d.text, x, y, { pad: 3 });
    },
  },
  ruler: {
    name: 'Measure',
    n: 2,
    ic: ICONS.ruler,
    set: [],
    def: { width: 1, alpha: 0.16 },
    draw(k) {
      const [a, b] = k.d.pts,
        up = b.p >= a.p;
      k.d.color = up ? palette.tagUp : palette.tagDown;
      measured2(true, true)(k);
    },
  },
};
