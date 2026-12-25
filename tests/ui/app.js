/* Starts Flowdex for a test file and opens its pages in a browser. Everything it saves goes to a folder that is thrown away. */

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before } from 'node:test';
import { chromium } from 'playwright';

const ROOT = new URL('../../', import.meta.url).pathname;
const PROGRAM = process.env.FLOWDEX || join(ROOT, 'target/debug/flowdex-server');

/* The modules that tests look into: app.state.chart, app.tiles.closeModule(…) and so on, inside the page. */
const PARTS = {
  state: 'state.js',
  options: 'options.js',
  saved: 'app/saved.js',
  toolbar: 'app/toolbar.js',
  tiles: 'tiles/modules.js',
  arrange: 'tiles/arrange.js',
  hand: 'drawings/hand.js',
  drawings: 'drawings/saved.js',
  tools: 'drawings/tools.js',
  toolsBar: 'drawings/toolbar.js',
  touch: 'drawings/touch.js',
  card: 'settings/card.js',
  canvas: 'common/canvas.js',
  engine: 'indicators/engine.js',
  presets: 'indicators/presets.js',
  market: 'market/data.js',
  palettes: 'theme/palettes.js',
  theme: 'theme/theme.js',
  desk: 'trading/account.js',
  fills: 'trading/fills.js',
  setup: 'trading/setup.js',
};

export let address = '';
export let browser = null;
let program, folder;

export function useApp() {
  before(async () => {
    folder = mkdtempSync(join(tmpdir(), 'flowdex-'));
    program = spawn(PROGRAM, ['--no-news', '--port', '0', '--folder', folder], { cwd: ROOT });
    address = await new Promise((found, failed) => {
      let said = '';
      const read = data => {
        said += data;
        const at = said.match(/http:\/\/localhost:\d+/);
        if (at) found(at[0]);
      };
      program.stdout.on('data', read);
      program.on('error', failed);
      program.on('exit', code => failed(new Error(`Flowdex ended with ${code}: ${said}`)));
    });
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    program?.kill();
    rmSync(folder, { recursive: true, force: true });
  });
}

/* A page as at the first start. Any error in it makes the test fail. keep: with the settings saved so far.
   context: in the same browser as another page. */
export async function open(t, { keep, context, width = 1500, height = 900 } = {}) {
  if (!keep) rmSync(join(folder, 'settings'), { recursive: true, force: true });
  context ||= await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.stack));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  t.after(async () => {
    for (const p of context.pages()) await settled(p);
    await context.close();
    if (errors.length) throw new Error('Errors in the page:\n' + errors.join('\n'));
  });
  await page.goto(address);
  await page.waitForSelector('.plot canvas');
  await page.evaluate(async parts => {
    const load = async ([name, path]) => [name, await import('/ui/' + path)];
    window.app = Object.fromEntries(await Promise.all(Object.entries(parts).map(load)));
  }, PARTS);
  await page.waitForFunction(() => app.state.chart.last && app.state.chart.bars.length);
  return page;
}

/* Otherwise its last settings could arrive while the next test is already running. */
const settled = async page => {
  await page.evaluate(() => app.saved.flush());
  await page.waitForFunction(() => !localStorage.getItem('tidemark.unsent.state'));
};

/* Waits until the program has written the settings to its folder, and they are what the test expects. */
export async function written(good) {
  for (let i = 0; i < 100; i++) {
    try {
      if (good(JSON.parse(readFileSync(join(folder, 'settings/state.json'), 'utf8')))) return;
    } catch {} // not there yet
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error('The settings were not written');
}

/* Waits until everything has been drawn once more. */
export const drawn = page =>
  page.evaluate(async () => {
    const next = () => new Promise(requestAnimationFrame);
    app.state.redraw();
    await next();
    await next();
  });
