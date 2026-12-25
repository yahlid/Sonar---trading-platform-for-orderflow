/* The three chart types with all their settings, and your own indicators. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawn, open, useApp } from './app.js';

useApp();

for (const view of ['bars', 'flow', 'tpo'])
  test(`${view}: every setting, turned the other way, still draws`, async t => {
    const page = await open(t);
    await page.evaluate(view => {
      app.state.options.view = view;
      app.toolbar.resetView();
    }, view);
    await drawn(page);
    const tried = await page.evaluate(async view => {
      const { state, options: all } = app,
        next = () => new Promise(requestAnimationFrame),
        start = JSON.stringify(state.options);
      const others = k => {
        const now = JSON.parse(start)[k];
        if (k === 'view') return [];
        if (typeof now === 'boolean') return [!now];
        if (all.ALLOWED[k]) return all.ALLOWED[k].filter(v => v !== now);
        return typeof now === 'number' ? [now * 2 || 1] : [];
      };
      let n = 0;
      for (const k in all.DEFAULTS)
        for (const v of others(k)) {
          Object.assign(state.options, all.cleanOptions({ ...JSON.parse(start), view, [k]: v }));
          state.chart.mouse = { x: 500, y: 300 };
          state.redraw();
          await next();
          n++;
        }
      return n;
    }, view);
    assert.ok(tried > 200, `only ${tried} tried`);
  });

test('a double-click opens the settings of what is there', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    document.getElementById('toasts').style.display = 'none'; // a message may lie over the place
    Object.assign(app.state.options, { view: 'bars', volume: true, delta: true, cvd: true, stats: true, vwap: true });
    app.toolbar.resetView();
  });
  await drawn(page);
  for (const id of ['volume', 'delta', 'cvd', 'stats']) {
    const at = await page.evaluate(id => {
      const pane = app.state.chart.panes.find(p => p.id === id),
        box = app.state.chart.cv.getBoundingClientRect();
      return [box.x + 200, box.y + pane.y + pane.h / 2];
    }, id);
    await page.mouse.dblclick(...at);
    await page.waitForFunction(id => app.card.card?.of === id, id);
    await page.evaluate(() => app.card.closeCard());
  }
});

test('what is on the chart is not found in the panes below it', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    Object.assign(app.state.options, { view: 'bars', volume: true, delta: true, cvd: true, stats: true });
    app.toolbar.resetView();
  });
  await drawn(page);
  const found = await page.evaluate(async () => {
    const { spot, spotAt } = await import('/ui/common/canvas.js'),
      { chart } = app.state;
    spot('everywhere', 0, () => true);
    return [chart.panes.map(p => p.id), chart.panes.map(p => spotAt(200, p.y + p.h / 2)?.id), spotAt(200, 100).id];
  });
  assert.deepEqual(found[1], found[0]);
  assert.equal(found[2], 'everywhere');
});

test('the ready-made indicators run', async t => {
  const page = await open(t),
    names = await page.evaluate(() => {
      const all = Object.entries(app.presets.PRESETS);
      for (const [name, code] of all) app.engine.addIndicator(name, code);
      return all.map(([name]) => name);
    });
  await page.waitForFunction(n => app.state.chart.inds.filter(x => x.out).length === n, names.length);
  assert.deepEqual(await page.evaluate(() => app.state.chart.inds.map(x => x.error).filter(Boolean)), []);
  await drawn(page);
});

test('an indicator that never ends is stopped', async t => {
  const page = await open(t);
  await page.evaluate(() => app.engine.addIndicator('Endless', 'for (;;);'));
  await page.waitForFunction(() => app.state.chart.inds[0].error.startsWith('Stopped'));
  assert.equal(await page.evaluate(() => app.state.chart.inds[0].on), false);
});
