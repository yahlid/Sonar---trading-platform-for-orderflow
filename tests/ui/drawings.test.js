/* Every drawing tool: place it with the mouse, press it, and its settings open. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawn, open, useApp } from './app.js';

useApp();

const PLACES = [
  [0, 150],
  [60, 40],
  [120, 120],
  [190, 10],
  [250, 130],
  [300, 60],
  [340, 140],
];

async function place(page, n, x, y) {
  if (n < 0) {
    await page.mouse.move(x, y + 100); // by hand, with the button down
    await page.mouse.down();
    for (let i = 1; i < 20; i++) await page.mouse.move(x + i * 12, y + 80 + Math.sin(i / 3) * 50);
    return page.mouse.up();
  }
  for (const [dx, dy] of PLACES.slice(0, n || 4)) {
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.down();
    await page.mouse.up();
  }
  if (!n) await page.keyboard.press('Enter');
}

const HALVES = [0, 1];
for (const half of HALVES)
  test(`every tool, part ${half + 1}`, async t => {
    const page = await open(t),
      bad = [];
    const box = await page.evaluate(() => {
      const { state, toolbar } = app;
      document.getElementById('toasts').style.display = 'none';
      Object.assign(state.options, { view: 'bars', profile: false, big: false, stacked: false, absorb: false });
      state.settings.tools.keep = false;
      state.settings.tools.bar.on = false; // the bar with your favorites floats over the chart
      app.toolsBar.renderTools();
      toolbar.resetView();
      return state.chart.cv.getBoundingClientRect().toJSON();
    });
    await drawn(page);
    const tools = await page.evaluate(() => Object.entries(app.tools.TOOL).map(([id, t]) => [id, t.n])),
      mine = tools.filter(([id], i) => id !== 'ruler' && i % HALVES.length === half); // the ruler leaves nothing behind
    assert.ok(mine.length > 40);
    for (const [id, n] of mine) {
      await page.evaluate(id => app.hand.setTool(id), id);
      await place(page, n, box.x + 330, box.y + 240);
      const opens = await page.evaluate(id => {
        const d = app.drawings.drawingList().at(-1);
        app.hand.pickDrawing(null);
        document.activeElement.blur();
        return d?.type === id;
      }, id);
      if (!opens) {
        bad.push(`${id} is not on the chart`);
        continue;
      }
      await drawn(page);
      const at = await page.evaluate(() => {
        const { ph, pw } = app.state.chart.geo;
        for (let y = 60; y < ph - 6; y += 3)
          for (let x = 40; x < pw - 120; x += 4) if (app.touch.touch(x, y)) return [x, y];
        return null;
      });
      if (at) await page.mouse.dblclick(box.x + at[0], box.y + at[1]);
      const opened = await page.evaluate(() => app.card.card?.of?.type);
      if (opened !== id) bad.push(`${id}: ${at ? `${opened} opens` : 'nothing to press'}`);
      await page.evaluate(() => {
        app.card.closeCard();
        app.hand.pickDrawing(null);
        app.drawings.drawingList().length = 0;
      });
    }
    assert.deepEqual(bad, []);
  });

test('words are typed right away', async t => {
  const page = await open(t),
    box = await page.evaluate(() => app.state.chart.cv.getBoundingClientRect().toJSON()),
    list = () => page.evaluate(() => app.drawings.drawingList().map(d => d.text));
  await page.evaluate(() => app.hand.setTool('note'));
  await page.mouse.click(box.x + 300, box.y + 330);
  await page.waitForFunction(() => document.activeElement.classList.contains('say'));
  await page.keyboard.type('Buyers here');
  await page.keyboard.press('Enter');
  assert.deepEqual(await list(), ['Buyers here']);
});
