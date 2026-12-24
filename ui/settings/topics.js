/* Every topic of the settings, in the order and groups of the list.
   id    its name in the code, also for what you double-click on the chart
   in    the chart types that have it
   on    the option that switches it on and off, or {get, set}, or a function that says which option
   ind   it counts as an indicator
   rows  makes its settings */

import { appTopics } from './topics/app.js';
import { belowTopics } from './topics/below.js';
import { chartTopics } from './topics/chart.js';
import { heatTopics } from './topics/heatmap.js';
import { levelTopics } from './topics/levels.js';
import { profileTopics } from './topics/profile.js';
import { tradeTopics } from './topics/trades.js';
import { options } from '../state.js';

export const GROUPS = [
  ['', chartTopics],
  ['Heatmap', heatTopics],
  ['Order flow', [...tradeTopics, ...profileTopics, ...levelTopics]],
  ['Below the chart', belowTopics],
  ['Tidemark', appTopics],
];

export const TOPICS = GROUPS.flatMap(g => g[1]);

const here = t => t.in.includes(options.view);

export const topicsHere = () => TOPICS.filter(here);

export const groupsHere = () => GROUPS.map(([name, list]) => [name, list.filter(here)]).filter(g => g[1].length);

export const keyOf = t => (typeof t.on === 'function' ? t.on() : t.on);
