/* The trading panel: what fills when, and that what you press ends up on the chart and in the journal. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawn, open, useApp, written } from './app.js';

useApp();

/* Runs f inside the page with a new account, its closed pieces and a function that lets a trade happen. */
const withAccount = (page, f) =>
  page.evaluate(
    `(() => {
      const F = app.fills, closed = [], s = F.newAccount(c => closed.push(c));
      let ms = 1000;
      const print = (p, by, n = 1, fresh) => F.onTrade(s, [++ms, p, n, by], fresh);
      return (${f})({ F, s, closed, print });
    })()`,
  );

test('a limit order waits for its turn', async t => {
  const page = await open(t),
    got = await withAccount(page, ({ F, s, print }) => {
      const out = [];
      F.addOrder(s, { kind: 'lmt', side: 1, n: 2, p: 100, ahead: 5 });
      print(100, 1, 50); // buyers at my price do not fill a buy order
      out.push(F.held(s));
      print(100, -1, 6); // five before me, one of mine: not all of it yet
      out.push(F.held(s));
      print(100, -1, 1);
      out.push(F.held(s));
      F.addOrder(s, { kind: 'lmt', side: 1, n: 1, p: 95, ahead: 500 });
      print(94, -1); // price went through it
      out.push(F.held(s), s.lots.map(l => l.p).join());
      return out;
    });
  assert.deepEqual(got, [0, 0, 2, 3, '100,95']);
});

test('a stop fills at the other side of the market, a stop limit only up to its limit', async t => {
  const page = await open(t),
    got = await withAccount(page, ({ F, s, print }) => {
      F.addOrder(s, { kind: 'stp', side: 1, n: 1, p: 105 });
      print(104, 1);
      const before = F.held(s);
      print(108, 1); // jumped past it
      const jumped = s.lots[0].p;
      F.addOrder(s, { kind: 'stplmt', side: 1, n: 1, p: 110, past: 1 });
      print(114, 1);
      const waits = [F.held(s), s.orders[0].kind, s.orders[0].p];
      print(110, -1);
      return [before, jumped, ...waits, F.held(s)];
    });
  assert.deepEqual(got, [0, 108, 1, 'lmt', 111, 2]);
});

test('the first in is the first out, and a larger order turns the position around', async t => {
  const page = await open(t),
    got = await withAccount(page, ({ F, s, closed }) => {
      F.trade(s, 1, 2, 100, 1);
      F.trade(s, 1, 1, 103, 2);
      const average = F.average(s);
      F.addOrder(s, { kind: 'stp', side: -1, p: 90, role: 'sl' });
      F.trade(s, -1, 5, 104, 3);
      return [average, closed.map(c => [c.n, c.p1, c.p2].join()), F.sideOf(s), F.held(s), s.orders.length];
    });
  assert.deepEqual(got, [101, ['2,100,104', '1,103,104'], -1, 2, 0]);
});

test('SL and TP take each other away, linked orders too', async t => {
  const page = await open(t),
    got = await withAccount(page, ({ F, s, closed, print }) => {
      s.linked = true;
      F.addOrder(s, { kind: 'lmt', side: 1, n: 1, p: 100 });
      F.addOrder(s, { kind: 'lmt', side: -1, n: 1, p: 120 });
      print(99, -1);
      const left = s.orders.length;
      F.addOrder(s, { kind: 'stp', side: -1, p: 95, role: 'sl' });
      F.addOrder(s, { kind: 'lmt', side: -1, p: 110, role: 'tp' });
      print(111, 1);
      return [left, F.held(s), s.orders.length, closed[0].p2];
    });
  assert.deepEqual(got, [0, 0, 0, 110]);
});

test('the stop goes to the entry and then follows the price, never back', async t => {
  const page = await open(t);
  for (const side of [1, -1]) {
    const got = await withAccount(
      page,
      `({ F, s, print }) => {
        const side = ${side}, at = d => 100 + side * d, stop = () => (F.attached(s, 'sl').p - 100) * side, out = [];
        F.trade(s, side, 1, 100, 1);
        F.addOrder(s, { kind: 'stp', side: -side, p: at(-10), role: 'sl' });
        s.plan = { be: { after: 5, plus: 1 }, trail: { after: 20, by: 8 } };
        for (const d of [4, 5, 3, 20, 14, 30]) { print(at(d), 0); out.push(stop()); }
        print(at(22), 0);
        return [...out, F.held(s)];
      }`,
    );
    assert.deepEqual(got, [-10, 1, 1, 12, 12, 22, 0]);
  }
});

const state = page =>
  page.evaluate(() => {
    const s = app.desk.account();
    return {
      n: app.fills.held(s),
      side: app.fills.sideOf(s),
      roles: s.orders.map(o => o.role).join(),
      say: app.desk.desk.say,
    };
  });

/* The prices are different every time. This puts the last one in the middle, with room for 100 ticks above and below it. */
const holdStill = page =>
  page.evaluate(() => {
    const c = app.state.chart;
    c.auto = false;
    c.z.bars.h = 2;
    c.mid = c.last[1];
    app.state.redraw();
    document.getElementById('toasts').style.display = 'none';
  });

test('buying in the panel shows on the chart and ends in the journal', async t => {
  const page = await open(t),
    asked = [];
  page.on('request', r => asked.push(r.url()));
  await page.evaluate(() => {
    Object.assign(app.state.settings.desk, { n: 3, oco: true });
    Object.assign(app.state.settings.desk.sl, { on: true, by: 'ticks', v: 400 });
    Object.assign(app.state.settings.desk.tp, { on: true, by: 'ticks', v: 500 });
  });
  await page.click('#deskBody .sides .buy');
  assert.deepEqual({ ...(await state(page)), say: '' }, { n: 3, side: 1, roles: 'sl,tp', say: '' });
  await drawn(page);
  assert.equal(await page.textContent('#deskQty b'), '+3');

  await holdStill(page);
  // the tag of the position has a button that closes it, and the stop can be dragged
  await page.evaluate(() => {
    const s = app.desk.account(),
      stop = s.orders.find(o => o.role === 'sl');
    stop.p = app.state.chart.last[1] - 60;
    s.orders = [stop];
  });
  await drawn(page);
  const box = await page.evaluate(() => {
      const c = app.state.chart.cv.getBoundingClientRect();
      return [c.x, c.y];
    }),
    spots = await page.evaluate(() => app.state.chart.desk.map(b => [b.act, !!b.order, b.x + 6, b.y + b.h / 2])),
    line = spots.find(([act, order]) => !act && order),
    was = await page.evaluate(() => app.desk.account().orders[0].p);
  await page.mouse.move(box[0] + line[2] + 200, box[1] + line[3]);
  await page.mouse.down();
  await page.mouse.move(box[0] + line[2] + 200, box[1] + line[3] + 30, { steps: 4 });
  await page.mouse.up();
  assert.ok((await page.evaluate(() => app.desk.account().orders[0].p)) < was, 'the stop did not move');
  const tail = await page.evaluate(() => {
    const b = app.state.chart.desk.find(b => b.act === 'flat');
    return [b.x + b.w / 2, b.y + b.h / 2];
  });
  await page.mouse.click(box[0] + tail[0], box[1] + tail[1]);
  assert.equal((await state(page)).n, 0);
  await page.waitForFunction(async () => {
    const book = await fetch('/journal').then(r => r.text());
    return book.includes('"paper":true');
  });
  const home = new URL(page.url()).origin;
  assert.deepEqual(
    asked.filter(u => !u.startsWith(home) && !u.startsWith('data:')),
    [],
    'the panel only talks to the program itself',
  );
});

test('a limit order is placed with a click on the chart, Escape forgets it', async t => {
  const page = await open(t);
  await holdStill(page);
  await drawn(page);
  const at = await page.evaluate(() => {
      const c = app.state.chart,
        box = c.cv.getBoundingClientRect();
      return [box.x + 200, box.y + c.geo.Y(c.last[1] - 40)];
    }),
    limit = page.locator('#deskBody .buy', { hasText: /^LMT$/ });
  await limit.click();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => app.desk.desk.arm), null);
  await limit.click();
  await page.mouse.click(...at);
  const s = await page.evaluate(() =>
    app.desk.account().orders.map(o => [o.kind, o.side, o.p < app.state.chart.last[1]]),
  );
  assert.deepEqual(s, [['lmt', 1, true]]);
  await page.click('text="Cancel"');
  assert.equal((await state(page)).roles, '');
});

test('size by risk counts the ticks of the stop', async t => {
  const page = await open(t),
    n = await page.evaluate(() => {
      const { settings } = app.state;
      Object.assign(settings.desk, { by: 'risk', risk: 1000, oco: true });
      settings.limits.fees = 0;
      Object.assign(settings.desk.sl, { on: true, by: 'ticks', v: 40 });
      app.desk.atMarket(-1);
      return app.fills.held(app.desk.account());
    });
  assert.equal(n, 5); // NQ: 40 ticks of 5 $
});

test('the panel comes to the right of an older workspace once', async t => {
  const page = await open(t),
    kinds = await page.evaluate(async () => {
      const { cleanOptions, newProfile } = app.options,
        old = cleanOptions({ profLook: 'both', profVahD: 1, profPocW: 2, bigLook: 'solid', bigText: true }),
        ring = cleanOptions({ profLook: 'split', bigLook: 'ring', bigText: true });
      return [
        [old.profMain, old.profOther, old.profVahD, old.profPocW, old.bigLook, old.bigText],
        [ring.profMain, ring.profOther, ring.bigLook, ring.bigText],
        newProfile({ profLook: 'side' }).sideColor,
      ];
    });
  assert.deepEqual(kinds, [['volume', 'delta', 0, 1, 'glow', false], ['split', 'none', 'ring', true], true]);
  assert.equal(await page.isVisible('#desk'), true);
  await page.click('#deskButton');
  assert.equal(await page.isVisible('#desk'), false);
  await page.evaluate(() => app.saved.flush());
  await written(s => s.desk && !JSON.stringify(s.tabs.map(q => q.tree)).includes('"desk"'));
  const next = await open(t, { keep: true, context: page.context() });
  assert.equal(await next.isVisible('#desk'), false);
});

test('the profile counts trades as well as contracts', async t => {
  const page = await open(t),
    [counted, real] = await page.evaluate(async () => {
      const { profileRows } = await import('/ui/market/value-area.js'),
        bars = app.state.chart.bars,
        to = bars.length - 1,
        from = bars.findLastIndex(b => b.mins) + 1,
        rows = [...profileRows(from, to, 1).values()];
      return [rows.reduce((a, r) => a + r[3], 0), bars.slice(from).reduce((a, b) => a + b.n, 0)];
    });
  assert.ok(real > 100);
  assert.equal(counted, real);
});

test('in a replay you trade the prices of that moment, and going back undoes it', async t => {
  const page = await open(t),
    got = await page.evaluate(async () => {
      const { replayLoaded, jump, playback } = await import('/ui/replay/replay.js'),
        { settings, chart } = app.state,
        hold = () => app.fills.held(app.desk.account());
      Object.assign(settings.desk, { n: 2, oco: false });
      app.desk.atMarket(1);
      const live = hold();
      replayLoaded();
      playback.now.play = false;
      const mid = playback.now.from + (playback.now.to - playback.now.from) / 2;
      jump(mid);
      const before = hold();
      app.desk.atMarket(-1);
      const there = [hold(), app.fills.average(app.desk.account()) - chart.last[1]];
      jump(mid + 6e4);
      const later = hold();
      jump(mid - 6e4);
      return [
        live,
        before,
        there[0],
        Math.abs(there[1]) <= 8,
        later,
        hold(),
        app.desk.desk.say.includes('back in time'),
      ];
    });
  assert.deepEqual(got, [2, 0, 2, true, 2, 0, true]);
});

test('the right-click menu buys and sells at market and at that price', async t => {
  const page = await open(t);
  await page.click('#deskButton'); // works without the panel too
  await holdStill(page);
  await drawn(page);
  const at = d =>
      page.evaluate(d => {
        const c = app.state.chart,
          box = c.cv.getBoundingClientRect();
        return [box.x + 300, box.y + c.geo.Y(c.last[1] + d)];
      }, d),
    choose = async (d, line, size) => {
      await page.mouse.click(...(await at(d)), { button: 'right' });
      await page.hover(`#pop > button:has-text("${line}")`);
      await page.click(`#pop .fly button:has-text("${size}")`);
      assert.equal(await page.isVisible('#pop'), false);
    },
    orders = () => page.evaluate(() => app.desk.account().orders.map(o => [o.kind, o.side, o.n].join(' ')));
  await page.evaluate(() => (app.state.settings.desk.oco = false));
  await choose(50, 'limit', 'Sell 5 ');
  await choose(60, 'stop', 'Buy 2 ');
  await choose(-50, 'limit', 'Buy 10 ');
  await choose(-60, 'stop', 'Sell 1 ');
  assert.deepEqual(await orders(), ['lmt -1 5', 'stp 1 2', 'lmt 1 10', 'stp -1 1']);

  await page.mouse.click(...(await at(30)), { button: 'right' });
  await page.focus('#pop > button:has-text("Sell NQ at market")');
  await page.keyboard.press('ArrowRight');
  await page.fill('#pop .fly input', '3');
  await page.keyboard.press('Enter');
  const { n, side } = await state(page);
  assert.deepEqual([n, side], [3, -1]);

  await page.mouse.click(...(await at(30)), { button: 'right' });
  await page.click('text="Flatten all"');
  assert.equal((await state(page)).n, 0);
  assert.deepEqual(await orders(), []);
});

test('trades on simulated prices only show on the market they were made in', async t => {
  const page = await open(t),
    seen = () =>
      page.evaluate(async () => {
        const { onThese, trades } = await import('/ui/journal/trades.js');
        return trades.filter(onThese).length;
      }),
    run = () => page.evaluate(() => app.market.market.run),
    change = async root => {
      const was = await run();
      await page.selectOption('#symbol', root);
      await page.waitForFunction(was => app.market.market.run !== was && app.state.chart.last, was);
    };
  await page.evaluate(() => {
    app.state.settings.desk.oco = false;
    app.desk.atMarket(1, 1);
    app.desk.flat();
    app.desk.atMarket(1, 1);
  });
  assert.ok((await seen()) > 0);
  await change('ES');
  await change('NQ'); // made up again, with other prices
  assert.equal(await seen(), 0);
  const { n, say } = await state(page);
  assert.equal(n, 0);
  assert.match(say, /started again/);
});
