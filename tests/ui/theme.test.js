/* The dark and the light theme. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawn, open, useApp } from './app.js';

useApp();

test('a theme is chosen in the settings, and keeps the colors changed in it', async t => {
  const page = await open(t),
    choose = name => page.click(`.looks button:has-text("${name}")`),
    now = () =>
      page.evaluate(() => [app.state.settings.theme.name, app.palettes.palette.bg, app.palettes.palette.upBody]);
  const first = await now();
  assert.deepEqual(first.slice(0, 2), ['Dark theme', '#0c0c0d']);
  await page.click('#setButton');
  await page.click('.topic .name:has-text("Theme")');
  assert.equal(await page.locator('.looks button').count(), 2);
  await page.evaluate(() => {
    app.state.settings.theme.own.upBody = '#ff0000';
    app.theme.applyTheme();
  });
  await choose('Light theme');
  const light = await now();
  assert.deepEqual(light.slice(0, 2), ['Light theme', '#ffffff']);
  assert.notEqual(light[2], '#ff0000');
  await choose('Dark theme');
  assert.equal((await now())[2], '#ff0000');
  await page.click('#setsBody button:has-text("Undo all color changes")');
  assert.deepEqual(await now(), first);
});

test('themes of older versions become one of the two', async t => {
  const page = await open(t);
  const names = await page.evaluate(() => {
    const old = [
      undefined,
      { name: 'DeepCharts colors', main: { bg: '#0c0c0d' }, own: { upBody: '#ff0000' }, scale: 1.1 },
      { name: 'Paper', main: { bg: '#f4f2ec' } },
      { name: 'My own', main: { bg: '#123456' } },
    ];
    return old.map(q => app.theme.cleanTheme(q)).map(q => [q.name, q.own.upBody, q.scale]);
  });
  assert.deepEqual(
    names,
    [
      ['Dark theme', null, 1],
      ['Dark theme', '#ff0000', 1.1],
      ['Light theme', null, 1],
      ['Dark theme', null, 1],
    ].map(q => q.map(v => v ?? undefined)),
  );
});

test('the Bookmap heatmap is as dark as the chart, and its filters stay above it', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    Object.assign(app.state.options, { view: 'flow', look: 'bookmap' }, app.palettes.LOOKS.bookmap.set);
    app.toolbar.syncBar(app.state.active);
    app.toolbar.resetView();
  });
  await drawn(page);
  const { bg, chart, heights } = await page.evaluate(() => ({
    bg: app.palettes.palette.bk_bg,
    chart: app.palettes.palette.bg,
    heights: [...document.querySelectorAll('.size input')].map(e => e.getBoundingClientRect().bottom),
  }));
  assert.equal(bg, chart);
  assert.ok(heights.length && heights.every(y => y < 90), `${heights}`);
});
