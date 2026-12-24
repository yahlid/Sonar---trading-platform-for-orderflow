/* Draws one chart: picks the view and puts its parts together. */

import { drawBars } from './bars-view.js';
import { moveScale, onLeft, scaleAt } from './scale.js';
import { drawTpo } from './tpo.js';
import { drawFlow } from '../heatmap/view.js';
import { chart, options } from '../state.js';

const DRAW = { bars: drawBars, flow: () => drawFlow(), tpo: drawTpo };

export const drawView = () => {
  const was = chart.geo;
  chart.spots = [];
  chart.tags = [];
  chart.panes = [];
  DRAW[options.view]();
  if (onLeft() && chart.geo !== was) moveScale(chart.cv, scaleAt());
};
