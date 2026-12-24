"""python -m unittest  — checks the order events, the recorder and the protection against old data."""
import asyncio
import random
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from feeds import DemoFeed, Market, RithmicFeed
from orders import Orders
from record import HOUR, MINUTE, Recorder, listing, load, pieces, stitch

T0 = 1_798_000_000_000 // HOUR * HOUR
BOOK = {p: -10 for p in range(80, 100)} | {p: 10 for p in range(100, 120)}


class Replay:
    """Feeds a written-down order of events, one step per 100 ms."""

    def __init__(self):
        self.o, self.ms, self.book = Orders(), T0, {}
        self.go(**{})

    def go(self, sizes=None, trades=(), steps=1):
        new = dict(self.book or BOOK)
        for p, s in (sizes or {}).items():
            new[p] = s
            if not s:
                del new[p]
        change = [v for p in new.keys() | self.book.keys() if new.get(p, 0) != self.book.get(p, 0) for v in (p, new.get(p, 0))]
        self.ms += 100
        self.o.step(self.ms, self.book, new, change, [[self.ms, *t] for t in trades])
        self.book = new
        for _ in range(steps - 1):
            self.ms += 100
            self.o.step(self.ms, self.book, self.book, [], [])
        return self

    def kinds(self):
        return [e["k"] for e in self.o.events]


class Events(unittest.TestCase):
    def test_big_order_placed_then_pulled(self):
        r = Replay().go({105: 80}, steps=20).go({105: 0}, steps=10)
        self.assertEqual(r.kinds(), ["add", "pull"])
        add, pull = r.o.events
        self.assertEqual((add["p"], add["d"], add["n"], add["x"]), (105, 1, 80, 8.0))
        self.assertEqual((pull["i"], pull["f"], pull["g"], pull["b"]), (add["i"], 0, 80, 5))
        self.assertEqual(pull["e"] - pull["t"], 2000)                    # how long it was there

    def test_big_order_used_up_by_trades(self):
        r = Replay().go({100: 60}, steps=20)
        for left in (40, 20, 0):
            r.go({100: left}, [(100, 20, 1)], steps=2)
        r.go(steps=10)
        self.assertEqual(r.kinds(), ["add", "fill"])
        self.assertEqual((r.o.events[-1]["f"], r.o.events[-1]["g"]), (60, 0))

    def test_trade_reported_before_or_after_the_size_change(self):
        for first in (True, False):
            r = Replay().go({100: 60}, steps=20)
            trade, gone = ({}, [(100, 60, 1)]), ({100: 0}, [])
            for sizes, trades in ((trade, gone) if first else (gone, trade)):
                r.go(sizes, trades, steps=4)
            r.go(steps=10)
            self.assertEqual(r.kinds(), ["add", "fill"], first)

    def test_pulled_just_before_the_price_goes_through_stays_pulled(self):
        r = Replay().go({102: 60}, steps=20).go({102: 0}, steps=2)
        r.go({100: 0, 101: 0, 102: -10}, [(100, 10, 1), (101, 10, 1), (103, 5, 1)], steps=10)
        self.assertEqual(r.kinds(), ["add", "pull"])

    def test_trades_without_a_known_side_count_too(self):
        for p, s in ((100, 60), (99, -60)):
            self.assertEqual(Replay().go({p: s}, steps=20).go({p: 0}, [(p, 60, 0)], steps=10).kinds(), ["add", "fill"])

    def test_part_filled_part_pulled_is_split(self):
        r = Replay().go({100: 80}, steps=20).go({100: 60}, [(100, 20, 1)], steps=10).go({100: 0}, steps=10)
        self.assertEqual((r.kinds()[-1], r.o.events[-1]["f"], r.o.events[-1]["g"]), ("pull", 20, 60))

    def test_what_happened_long_ago_does_not_decide(self):
        r = Replay().go({100: 300}, steps=20)
        for size in (240, 180, 130, 90, 80):                                  # slowly made smaller, a step every 40 s
            r.go({100: size}, steps=400)
        self.assertEqual([k for k in r.kinds() if k != "stay"], ["add"])      # still large, so not gone
        r.go({100: 40}, [(100, 40, 1)]).go({100: 0}, [(100, 40, 1)], steps=10)
        end = r.o.events[-1]
        self.assertEqual((end["k"], end["n"], end["q"], end["g"]), ("fill", 80, 100, 220))

    def test_order_that_slowly_becomes_ordinary_is_no_event(self):
        r = Replay().go({105: 80}, steps=20)
        for size in (60, 45, 30, 20, 15, 12):
            r.go({105: size}, steps=400)
        self.assertEqual([k for k in r.kinds() if k != "stay"], ["add", "out"])

    def test_short_flash_and_small_orders_are_ignored(self):
        self.assertEqual(Replay().go({105: 80}, steps=4).go({105: 0}, steps=20).kinds(), [])
        self.assertEqual(Replay().go({105: 20}, steps=30).kinds(), [])

    def test_moved_order_is_a_hint_only(self):
        r = Replay().go({105: 80}, steps=20).go({105: 0, 107: 82}, steps=30)
        self.assertEqual([(e["k"], e["p"], e.get("to")) for e in r.o.events], [("add", 105, None), ("pull", 105, 107), ("add", 107, None)])

    def test_persistent(self):
        self.assertEqual(Replay().go({105: 80}, steps=3100).kinds(), ["add", "stay"])

    def test_iceberg(self):
        r = Replay()
        for _ in range(9):                                                    # shows 10, is hit for 10, shows 10 again
            r.go({100: 0}, [(100, 10, 1)]).go({100: 10}, steps=8)
        ice = [e for e in r.o.events if e["k"] == "ice"]
        self.assertEqual([e["c"] for e in ice], [1, 2, 3])                    # surer with every refill, one event
        self.assertEqual(len({e["i"] for e in ice}), 1)
        self.assertEqual((ice[-1]["n"], ice[-1]["r"]), (10, 7))

    def test_refill_between_two_reports(self):
        r = Replay()
        for _ in range(9):                                                    # the size never even looks smaller
            r.go({}, [(100, 10, 1)], steps=9)
        self.assertEqual(r.o.events[-1]["k"], "ice")

    def test_trades_that_empty_a_price_are_no_iceberg(self):
        r = Replay().go({100: 50}, steps=2)
        for left in range(40, -1, -10):
            r.go({100: left}, [(100, 10, 1)], steps=9)
        self.assertNotIn("ice", r.kinds())

    def test_lost_book_closes_everything_without_guessing(self):
        r = Replay().go({105: 80}, steps=20)
        r.o.step(r.ms + 100, r.book, {}, [105, 0], [])
        self.assertEqual(r.kinds(), ["add", "out"])

    def test_nothing_is_counted_twice(self):
        rng, r = random.Random(4), Replay()
        for _ in range(4000):
            p = rng.randrange(95, 105)
            side = -1 if p < 100 else 1
            old, new = abs(r.book.get(p, 0)), rng.choice((5, 10, 15, 40, 90))
            hit = rng.randrange(0, old + 1) if rng.random() < .4 else 0
            r.go({p: new * side}, [(p, hit, side)] if hit else [])
        for e in r.o.events:
            self.assertGreaterEqual(min(e["f"], e["g"]), 0)
        for h in r.o.hits.values():
            self.assertLessEqual(h.back, h.filled)


def market(minutes=3, seed=1):
    m, f = Market("NQ"), DemoFeed()
    f.m, f.rng, f.mid = m, random.Random(seed), m.to_ticks(m.start)
    f.anchor, f.drift, f.usual, f.small, f.walls = f.mid, 0.0, {}, {}, {}
    f.thick, f.lot, f.pace = .25, 30, 2
    m.contract = "NQH7"
    for k in range(minutes * 600):
        ms = T0 + 57 * MINUTE + k * 100
        f.step(ms, .1)
        f.publish()
        m.snap(ms + 100)
    m.clock = lambda now=None: ms + 100
    return m


def final_book(blocks):
    state = dict(zip(blocks[0][1][::2], blocks[0][1][1::2]))
    for t, base, rows in blocks:
        assert dict(zip(base[::2], base[1::2])) == state, "a block does not start where the last one ended"
        for _, change, *_ in rows:
            state.update(zip(change[::2], change[1::2]))
            state = {p: s for p, s in state.items() if s}
    return state


class Recording(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)

    def test_what_is_saved_is_what_was_seen(self):
        m = market(5)                                                         # crosses a full hour
        r = Recorder(self.home, True, True)
        r.save(m, r.due(m, True), [[T0, 5, 9, 4, 6, 1, 1, 0]])
        self.assertEqual(r.due(m, True), [])                                  # nothing twice
        info, = listing(self.home)
        self.assertEqual((info["id"], info["simulated"], len(info["hours"])), ("simulated-NQH7" + r.run, True, 2))
        x = load(self.home, info["id"], info["hours"][0], 2)
        same = [[t, sorted(zip(base[::2], base[1::2])), rows] for t, base, rows in m.book]
        self.assertEqual([[t, sorted(zip(base[::2], base[1::2])), rows] for t, base, rows in x["book"]], same)
        seen = [list(t) for t in m.trades if t[0] >= m.book[0][2][0][0]]
        self.assertEqual(x["trades"], seen)
        self.assertEqual(x["events"], list(m.orders.events))
        self.assertEqual(final_book(x["book"]), m.shown)
        self.assertEqual(x["minutes"][0], [T0, 5, 9, 4, 6, 1, 1, 0])
        self.assertEqual(sum(b[5] for b in x["minutes"][1:]), sum(t[2] for t in seen))

    def test_only_finished_minutes_while_running(self):
        m, r = market(3), Recorder(self.home, True, False)
        self.assertEqual([b["t"] for b in r.due(m)], [T0 + 57 * MINUTE, T0 + 58 * MINUTE])
        self.assertEqual([b["t"] for b in r.due(m, True)], [T0 + 59 * MINUTE, T0 + 60 * MINUTE])
        self.assertEqual(Recorder(self.home, False, False).due(m, True), [])

    def test_cut_off_file_keeps_the_rest(self):
        m, r = market(3), Recorder(self.home, True, False)
        r.save(m, r.due(m, True), None)
        path = self.home / "NQH7" / f"{T0 // HOUR}.gz"
        whole = pieces(path)
        path.write_bytes(path.read_bytes()[:-50])
        self.assertEqual(pieces(path), whole[:-1])

    def test_closing_and_opening_the_app(self):
        a = {"t": 60_000, "base": [], "rows": [[60_100, [5, -3, 7, 4], 5, 7]]}
        b = {"t": 60_000, "base": [], "rows": [[90_000, [6, -2, 7, 4], 6, 7], [90_100, [6, 0], 5, 7]]}
        c = {"t": 120_000, "base": [7, 4], "rows": [[120_100, [8, 1], None, 7]]}
        out = stitch([c, b, a])
        self.assertEqual([len(x[2]) for x in out], [3, 1])
        self.assertEqual(final_book(out), {7: 4, 8: 1})

    def test_opening_again_in_the_same_minute_saves_no_trade_twice(self):
        m = market(1)
        rows, half = m.book[0][2], T0 + 57 * MINUTE + 30_000
        for part in ([r for r in rows if r[0] < half - 5000], [r for r in rows if r[0] > half]):       # closed for 5 seconds
            one = Market("NQ")
            one.contract, one.clock, one.trades = "NQH7", m.clock, [t for t in m.trades if t[0] <= part[-1][0]]
            one.book = [[T0 + 57 * MINUTE, [], part]]
            r = Recorder(self.home, True, False)
            r.save(one, r.due(one, True), None)
        x = load(self.home, "NQH7", T0 // HOUR, 1)
        want = [t for t in m.trades if rows[0][0] <= t[0] < half - 5000 or t[0] > half]
        self.assertEqual([t[0] for t in x["trades"] if not half - 5200 < t[0] < half + 200], [t[0] for t in want if not half - 5200 < t[0] < half + 200])
        self.assertEqual([b[0] for b in x["book"]], [T0 + 57 * MINUTE])

    def test_names_from_outside_cannot_leave_the_folder(self):
        m, r = market(1), Recorder(self.home / "recordings", True, False)
        r.save(m, r.due(m, True), None)
        for name in ("../recordings/NQH7", "/etc", "..", "", "NQH7/"):
            self.assertIsNone(load(self.home / "recordings", name, T0 // HOUR, 1))
        self.assertIsNotNone(load(self.home / "recordings", "NQH7", T0 // HOUR, 1))

    def test_full_disk_stops_recording_and_says_so(self):
        m, r = market(1), Recorder(self.home, True, False)
        with patch("record.SPARE", 10 ** 18):
            r.save(m, r.due(m, True), None)
        self.assertFalse(r.on)
        self.assertIn("almost full", r.note)


class OldData(unittest.TestCase):
    def hub(self):
        h = app.Hub(DemoFeed(), "NQ", None, Recorder("/nowhere", False, False))
        h.market.status = "live"
        return h

    def test_silence_is_shown(self):
        async def run():
            h = self.hub()
            self.assertEqual(h.head("update")["status"], "live")
            h.market.fresh = time.time() - 20
            head = h.head("update")
            self.assertEqual(head["status"], "stale")
            self.assertIn("20 s", head["note"])
        asyncio.run(run())

    def test_book_that_does_not_add_up_is_noticed(self):
        m = Market("NQ")
        m.level(-1, 400, 5, 1)
        m.level(1, 401, 5, 1)
        m.top(5)
        self.assertIsNone(m.clash)
        m.level(-1, 402, 5, 2)
        m.top(5)
        since = m.clash
        m.top(5)
        self.assertEqual(m.clash, since)
        m.level(-1, 402, 0, 3)
        m.top(5)
        self.assertIsNone(m.clash)

    def test_book_is_loaded_again_when_it_stays_wrong(self):
        class Client:
            calls = []
            async def unsubscribe_from_market_data(self, *a):
                self.calls.append("off")
            async def subscribe_to_market_data(self, *a):
                self.calls.append("on")

        async def run():
            f, h = RithmicFeed({}, 1), self.hub()
            f.client, f.sub, f.m, h.feed = Client(), ("NQH7", "CME", 3), h.market, f
            h.calendar = type("C", (), {"version": 0})()
            for side, p in ((-1, 402), (1, 401)):
                h.market.level(side, p, 5, 1)
            h.market.clash = time.time() - 6
            job = asyncio.create_task(h.loop())
            await asyncio.sleep(.5)
            job.cancel()
            self.assertEqual(f.client.calls, ["off", "on"])                  # once, not every step
            self.assertEqual((h.market.bids, h.market.asks), ({}, {}))
        asyncio.run(run())

    def test_old_orders_are_not_recorded_as_current(self):
        async def run():
            h = self.hub()
            h.calendar = type("C", (), {"version": 0})()
            h.market.level(-1, 400, 5, 1)
            h.market.level(1, 401, 5, 1)
            h.market.fresh = time.time() - 20
            job = asyncio.create_task(h.loop())
            await asyncio.sleep(.35)
            silent = len(h.market.book)
            h.market.fresh = time.time()
            await asyncio.sleep(.35)
            job.cancel()
            self.assertEqual((silent, len(h.market.book)), (0, 1))
        asyncio.run(run())

    def test_config_file(self):
        with tempfile.TemporaryDirectory() as d, patch("app.HERE", Path(d)):
            text = (Path(__file__).parent / "config.example.ini").read_text()
            for key in ("user", "password", "system_name", "url", "app_name"):
                text = text.replace(f"\n{key} =\n", f"\n{key} = x\n")
            (Path(d) / "config.ini").write_text(text)
            feed, record = app.rithmic_from_config()
            self.assertEqual((feed.name, record), ("rithmic", True))
            (Path(d) / "config.ini").write_text(text.replace("record = yes", "record = no"))
            self.assertFalse(app.rithmic_from_config()[1])
            (Path(d) / "config.ini").write_text(text.split("# Save")[0])         # a file made with an older version
            self.assertTrue(app.rithmic_from_config()[1])


if __name__ == "__main__":
    unittest.main()
