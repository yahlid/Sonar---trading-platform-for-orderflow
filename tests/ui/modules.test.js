/* How the code is put together. */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';
import { address, browser, useApp } from './app.js';

const UI = new URL('../../ui/', import.meta.url);
const PAGES = ['main.js', 'start.js', 'indicators/worker.js']; // these start something
const modules = readdirSync(UI, { recursive: true })
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => f.endsWith('.js') && !PAGES.includes(f));

useApp();

/* Many modules use each other. That works in any order as long as none needs another one while it is being loaded. */
test('every module can be the first one to load', async () => {
  const html = readFileSync(new URL('index.html', UI), 'utf8').replace(/<script type="module".*<\/script>/, ''),
    context = await browser.newContext(),
    bad = [],
    left = [...modules];
  await context.route(address + '/', r => r.fulfill({ contentType: 'text/html', body: html }));
  const work = async () => {
    const page = await context.newPage();
    for (let m; (m = left.pop());) {
      await page.goto(address + '/');
      const error = await page.evaluate(
        path =>
          import(path).then(
            () => '',
            e => e.stack,
          ),
        '/ui/' + m,
      );
      if (error) bad.push(`${m}: ${error.split('\n').slice(0, 2).join(' ')}`);
    }
  };
  await Promise.all([work(), work(), work()]);
  await context.close();
  assert.deepEqual(bad, []);
});

test('the base code uses nothing that is built on it', () => {
  const allowed = /^(common\/|state\.js|theme\/palettes\.js)/,
    bad = [];
  for (const m of modules.filter(m => m.startsWith('common/')))
    for (const [, path] of readFileSync(new URL(m, UI), 'utf8').matchAll(/from '([^']+)'/g)) {
      const used = posix.join(posix.dirname(m), path);
      if (!allowed.test(used)) bad.push(`${m} uses ${used}`);
    }
  assert.deepEqual(bad, []);
});
