/* Every drawing tool.
   n: points to place. 0: as many as you like, ended with a double-click. -1: drawn by hand while the button is down.
   on: the point that lies under the words, which get a frame instead of a dot.
   set: what can be changed besides color. def: how it starts. only: works without a time scale, so also on TPO. */

import { fibonacci } from './tools/fibonacci.js';
import { forecast } from './tools/forecast.js';
import { lines } from './tools/lines.js';
import { notes } from './tools/notes.js';
import { others } from './tools/others.js';
import { patterns } from './tools/patterns.js';
import { shapes } from './tools/shapes.js';

export const TOOL = { ...lines, ...fibonacci, ...patterns, ...forecast, ...shapes, ...notes, ...others };

for (const [id, tool] of Object.entries(TOOL)) tool.id = id;
