/* Draws one chart: picks the view and puts its parts together. */

import { drawBars } from './candles.js';
import { drawTpo } from './tpo.js';
import { drawFlow } from '../heatmap/view.js';

export const DRAW = { bars: drawBars, flow: () => drawFlow(), tpo: drawTpo };
