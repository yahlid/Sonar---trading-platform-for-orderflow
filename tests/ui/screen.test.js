/* The parts of the screen, the settings window, and that everything is still there after closing. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawn, open, useApp, written } from './app.js';

useApp();

const boxes = page =>
  page.evaluate(() =>
    Object.fromEntries([...app.arrange.areas()].map(([id, b]) => [id, [b.x, b.y, b.w, b.h].map(Math.round)])),
  );

function apart(all) {
  const list = Object.entries(all);
  for (const [i, [a, [x, y, w, h]]] of list.entries())
    for (const [b, [x2, y2, w2, h2]] of list.slice(i + 1))
      assert.ok(x >= x2 + w2 - 1 || x2 >= x + w - 1 || y >= y2 + h2 - 1 || y2 >= y + h - 1, `${a} lies over ${b}`);
}

async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 20, from[1] + 20, { steps: 3 });
  await page.mouse.move(...to, { steps: 6 });
  await page.mouse.up();
}

test('every part can be opened and closed, and none lies over another', async t => {
  const page = await open(t, { width: 1900, height: 1000 }),
    parts = await page.evaluate(() => Object.keys(app.tiles.MODULES));
  for (const id of parts) {
    if (!(id in (await boxes(page)))) await page.click(`#${id}Button`);
    const all = await boxes(page);
    assert.ok(id in all, `${id} is not there`);
    apart(all);
  }
  for (const id of parts) {
    await page.click(`#${id}Button`);
    assert.ok(!(id in (await boxes(page))), `${id} is still there`);
  }
});

test('a part is dragged to another place and stays there', async t => {
  const page = await open(t),
    tiles = await page.locator('#tiles').boundingBox(),
    start = await boxes(page),
    [x, y] = start.dom,
    [cx, cy, cw, ch] = start.c0;
  await drag(page, [tiles.x + x + 18, tiles.y + y + 14], [tiles.x + cx + cw / 2, tiles.y + cy + ch * 0.92]);
  const moved = await boxes(page);
  apart(moved);
  assert.equal(moved.dom[0], moved.c0[0]);
  assert.ok(moved.dom[1] > moved.c0[1]);
  await page.evaluate(() => app.saved.flush());
  const tree = await page.evaluate(() => JSON.stringify(app.state.settings.tabs[0].tree));
  await written(s => JSON.stringify(s.tabs[0].tree) === tree);
  const again = await open(t, { keep: true });
  assert.deepEqual(await boxes(again), moved);
});

test('charts are added next to each other, up to six', async t => {
  const page = await open(t, { width: 1900, height: 1000 });
  for (const name of ['Heatmap', 'TPO', 'Chart', 'Heatmap', 'Chart']) {
    await page.click('#addButton');
    await page.click(`#pop button:has-text("${name}")`);
    await drawn(page);
    apart(await boxes(page));
  }
  assert.equal(await page.evaluate(() => app.state.charts.length), 6);
});

test('Cancel in the settings puts everything back, Ok keeps it', async t => {
  const page = await open(t),
    now = () => page.evaluate(() => JSON.stringify([app.state.options, app.state.settings.theme])),
    before = await now();
  const change = async () => {
    await page.click('#setButton');
    await page.click('.topic .name:has-text("Volume profile")');
    await page.click('.seg.small button:text-is("80")');
    await page.click('.topic .name:has-text("Canvas")');
    await page.click('.inside .row:has-text("Crosshair labels") .hue');
    await page.click('#hue .cell[title="#f0374c"]');
    await page.keyboard.press('Escape'); // closes only the color window
    assert.ok(await page.isVisible('#sets'));
  };
  await change();
  assert.notEqual(await now(), before);
  await page.click('#setsCancel');
  assert.equal(await now(), before);
  await change();
  await page.click('#setsOk');
  assert.equal(await page.evaluate(() => app.state.options.profVa), 80);
});

test('a change made while closing is still there at the next start', async t => {
  const page = await open(t),
    context = page.context(),
    change = by =>
      page.evaluate(by => {
        app.state.settings.theme.scale = by;
        app.saved.flush();
      }, by);
  await change(1.05);
  await written(s => s.theme.scale === 1.05);
  await context.route(/\/settings\?/, () => {}); // sent, but it never arrives
  await change(1.1);
  await page.close();
  await context.unroute(/\/settings\?/);
  const again = await open(t, { keep: true, context });
  assert.equal(await again.evaluate(() => app.state.settings.theme.scale), 1.1);
  await written(s => s.theme.scale === 1.1);
});
