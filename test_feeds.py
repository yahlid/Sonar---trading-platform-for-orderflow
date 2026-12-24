"""python -m unittest  — checks the Rithmic translation using real protobuf messages."""
import asyncio
import unittest
from datetime import datetime, timezone

import async_rithmic.protocol_buffers as pb
from feeds import FINE_MINUTES, Market, RithmicFeed, align_minutes, thin
from news import parse_calendar

T = datetime(2026, 1, 5, 15, 0, tzinfo=timezone.utc)
MS = int(T.timestamp() * 1000)


def feed():
    f = RithmicFeed({}, 1)
    f.m = Market("NQ")
    f.m.contract = "NQH6"
    return f


def book(kind, bids=(), asks=(), symbol="NQH6"):
    return pb.order_book_pb2.OrderBook(
        template_id=156, symbol=symbol, update_type=kind,
        bid_price=[p for p, _ in bids], bid_size=[s for _, s in bids],
        ask_price=[p for p, _ in asks], ask_size=[s for _, s in asks])


class Tests(unittest.TestCase):
    def test_trades(self):
        f = feed()
        base = dict(symbol="NQH6", presence_bits=1, trade_price=100.25, trade_size=3, aggressor=2, datetime=T)
        for d in (base, base | {"aggressor": 1}, base | {"is_snapshot": True}, base | {"symbol": "ESH6"}):
            asyncio.run(f.on_tick(d))
        self.assertEqual(list(f.m.trades), [[MS, 401, 3, -1], [MS, 401, 3, 1]])

    def test_book(self):
        f = feed()
        asyncio.run(f.on_book(book(3, [(100, 5), (99.75, 7)], [(100.25, 4)])))
        asyncio.run(f.on_book(book(7, [(100, 0)], [(100.5, 9)])))
        asyncio.run(f.on_book(book(7, [(50, 1)], symbol="ESH6")))
        self.assertEqual((f.m.bids, f.m.asks), ({399: 7}, {401: 4, 402: 9}))
        asyncio.run(f.on_book(book(1)))
        self.assertEqual((f.m.bids, f.m.asks), ({}, {}))

    def test_orders_go_when_price_trades_through(self):
        m = Market("NQ")
        for p in (401, 402, 403):
            m.level(1, p, 10, MS)
        m.level(-1, 400, 10, MS)
        m.trade(MS + 5, 402, 3, 1)                       # a buyer paid 402, so 401 is used up, 402 may have some left
        m.trade_through()
        self.assertEqual(m.top(5), ([(400, 10)], [(402, 10), (403, 10)]))
        m.level(1, 401, 4, MS + 9)                       # new orders at 401, reported after the trade
        self.assertEqual(m.top(5)[1][0], (401, 4))
        m.trade(MS + 7, 403, 1, 1)                       # a trade that arrives late does not remove newer orders
        m.trade_through()
        self.assertEqual(m.top(5)[1], [(401, 4), (403, 10)])

    def test_buy_orders_go_when_price_falls_through(self):
        m = Market("NQ")
        for p in (400, 399, 398):
            m.level(-1, p, 10, MS)
        m.trade(MS + 5, 401, 9, 0)                       # no known side: says nothing about waiting orders
        m.trade_through()
        self.assertEqual(len(m.top(5)[0]), 3)
        m.trade(MS + 6, 398, 2, -1)
        m.trade_through()
        self.assertEqual(m.top(5)[0], [(398, 10)])

    def test_buyers_and_sellers_never_overlap(self):
        m = Market("NQ")
        m.level(1, 401, 5, MS)
        m.level(1, 402, 5, MS)
        m.level(-1, 401, 7, MS + 50)                     # the sell order at 401 is the older report
        self.assertEqual(m.top(5), ([(401, 7)], [(402, 5)]))
        self.assertEqual(m.asks[401], 5)                 # nothing is deleted, the exchange decides

    def test_a_removed_block_is_recorded_as_empty(self):
        m = Market("NQ")
        m.level(1, 401, 50, MS)
        m.level(1, 402, 5, MS)
        m.level(-1, 400, 5, MS)
        m.snap(MS + 10)
        m.trade(MS + 20, 402, 50, 1)
        row = m.snap(MS + 30)
        self.assertEqual(row[1], [401, 0])
        self.assertEqual(row[2:4], [400, 402])

    def test_order_history(self):
        m = Market("NQ")
        m.bids, m.asks = {400: 5, 399: 7}, {401: 4}
        self.assertEqual(m.snap(60_000), [60_000, [400, -5, 399, -7, 401, 4], 400, 401])
        self.assertIsNone(m.snap(60_100))                                    # nothing changed
        m.bids = {400: 5}
        m.asks = {401: 9}
        self.assertEqual(m.snap(60_200), [60_200, [401, 9, 399, 0], 400, 401])
        self.assertEqual(m.snap(61_300)[1], [])                              # still there, once a second
        m.asks = {402: 1}
        m.snap(120_000)
        self.assertEqual([b[0] for b in m.book], [60_000, 120_000])
        self.assertEqual(m.book[1][1], [400, -5, 401, 9])                    # the book as the minute began

    def test_older_history_is_merged_not_lost(self):
        rows = [[1000, [5, 1], 4, 5], [1100, [5, 2, 6, 3], 4, 5], [1499, [6, 0], 4, 6], [1500, [7, 8], 3, 6]]
        self.assertEqual(thin(rows), [[1499, [5, 2, 6, 0], 4, 6], [1500, [7, 8], 3, 6]])
        m = Market("NQ")
        for k in range((FINE_MINUTES + 2) * 600):
            m.bids = {400: k + 1}
            m.snap(600_000 + k * 100)
        self.assertEqual([len(b[2]) for b in m.book][:3], [120, 120, 600])

    def test_half_received_book_is_not_recorded(self):
        f = feed()
        asyncio.run(f.on_book(book(4, [(100, 5)])))
        self.assertIsNone(f.m.snap(1000))
        asyncio.run(f.on_book(book(6, [], [(100.25, 4)])))
        self.assertEqual(f.m.snap(1100)[1], [400, -5, 401, 4])

    def test_clock_follows_the_exchange(self):
        m = Market("NQ")
        for k, delay in enumerate((90, 40, 70)):                             # this computer runs 5 s fast
            m.heard(1_000_000 + k * 100, 1_005_000 + k * 100 + delay)
        self.assertEqual(m.clock(1_006_040), 1_001_000)

    def test_history_does_not_double_count(self):
        f = feed()
        f.m.trade(MS, 401, 1, 1)

        class Client:
            async def get_historical_tick_data(self, *a, **k):
                old = datetime.fromtimestamp(T.timestamp() - 5, timezone.utc)
                return [dict(datetime=old, close_price=100, volume=2, bid_volume=2),
                        dict(datetime=T, close_price=100.25, volume=1, ask_volume=1)]
            async def get_historical_time_bars(self, *a, **k):
                return [dict(marker=MS // 1000, open_price=99, high_price=101, low_price=98.75, close_price=100,
                             volume=9, ask_volume=5, bid_volume=4)]
        f.client = Client()
        asyncio.run(f.load_history(f.m, T))
        self.assertEqual(list(f.m.trades), [[MS - 5000, 400, 2, -1], [MS, 401, 1, 1]])
        self.assertEqual(f.m.minutes, [[MS - 60000, 396, 404, 395, 400, 9, 5, 4]])

    def test_minute_labels_follow_the_trades(self):
        rows = [[MS, 5, 9, 4, 6, 1, 0, 0]]
        inside = [[MS + 5, 4, 1, 1], [MS + 9, 9, 1, 1]]
        self.assertEqual(align_minutes(rows, inside)[0][0], MS)
        self.assertEqual(align_minutes(rows, [])[0][0], MS - 60000)

    def test_calendar(self):
        good = {"title": "CPI m/m", "country": "USD", "date": "2026-01-05T08:30:00-05:00", "impact": "High", "forecast": "0.3%"}
        out = parse_calendar([good, {"title": "no date"}, "junk", good | {"date": "Tentative"}])
        self.assertEqual(out, [{"t": 1767619800000, "title": "CPI m/m", "country": "USD", "impact": "High",
                                "forecast": "0.3%", "previous": "", "actual": ""}])


if __name__ == "__main__":
    unittest.main()
