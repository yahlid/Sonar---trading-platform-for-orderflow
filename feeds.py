"""Market data sources. Every feed writes integer-tick prices into a Market."""
import asyncio
import logging
import math
import random
import time
from collections import deque
from datetime import datetime, timedelta, timezone

from orders import Orders

log = logging.getLogger("tidemark")

# root: (exchange, tick size, demo price, day session in New York minutes, big-trade size)
SYMBOLS = {
    "NQ": ("CME", 0.25, 30000, (570, 960), 30), "MNQ": ("CME", 0.25, 30000, (570, 960), 50),
    "ES": ("CME", 0.25, 6000, (570, 960), 100), "MES": ("CME", 0.25, 6000, (570, 960), 100),
    "CL": ("NYMEX", 0.01, 70, (540, 870), 30), "GC": ("COMEX", 0.10, 2600, (500, 810), 30),
}
# simulated markets only: how many contracts wait at a price (1 = normal). A thin market moves faster.
THICK = {"NQ": .25, "MNQ": .3, "GC": .5, "CL": .7}
MAX_TRADES = 400_000
HEAT_DEPTH = 300       # price levels recorded each side of the market
HEAT_MINUTES = 240     # how long order history is kept
FINE_MINUTES = 10      # recent minutes keep every change, older ones two states per second


def thin(rows):
    """Merge rows into half-second steps. Each step is stamped with its last change, so an order never shows early."""
    out = []
    for ms, change, bid, ask in rows:
        if not out or out[-1][0] // 500 != ms // 500:
            out.append([ms, {}, bid, ask])
        out[-1][0], out[-1][2], out[-1][3] = ms, bid, ask
        out[-1][1].update(zip(change[::2], change[1::2]))
    return [[ms, [v for pair in d.items() for v in pair], bid, ask] for ms, d, bid, ask in out]


class Market:
    def __init__(self, root):
        self.root = root
        self.exchange, self.tick, self.start, self.day, self.big = SYMBOLS[root]
        self.contract = root
        self.trades = deque(maxlen=MAX_TRADES)  # [ms, price_ticks, size, side]
        self.pending = []
        self.minutes = []   # [ms, open, high, low, close, volume, bought, sold], oldest first
        self.bids, self.asks = {}, {}
        self.when = {}      # (side, price): exchange time of the last report about these orders
        self.gone = set()   # orders the price has traded through, until the exchange reports them again
        self.hits = []      # trades since the last check: [ms, price, side]
        self.tape = []      # trades since the last recorded step
        self.orders = Orders()
        self.fresh = time.time()    # when the exchange last sent anything
        self.clash = None   # since when buyers and sellers seem to overlap
        # Order history, one block per minute: [start, book at the start, [[ms, changes, best bid, best ask], ...]].
        # Books and changes are flat lists: price, size, price, size... Buy orders are negative, sell orders positive.
        self.book = deque(maxlen=HEAT_MINUTES)
        self.shown = {}     # the book as last recorded
        self.hold = 0       # set while one book update is still arriving in several parts
        self.late = [None, None, 0]
        self.status, self.note = "connecting", ""
        self.epoch = 0  # increases when clients must reload everything

    def to_ticks(self, price):
        return round(price / self.tick)

    def trade(self, ms, price, size, side):
        row = [ms, price, size, side]
        self.trades.append(row)
        self.pending.append(row)
        self.tape.append(row)
        if side and self.when:
            self.hits.append((ms, price, side))

    def level(self, side, price, size, ms):
        """The exchange reports the orders waiting at one price. Side is -1 to buy, 1 to sell."""
        book, key = self.bids if side < 0 else self.asks, (side, price)
        self.gone.discard(key)
        if size:
            book[price], self.when[key] = size, ms
        else:
            book.pop(price, None)
            self.when.pop(key, None)

    def empty(self):
        for part in (self.bids, self.asks, self.when, self.gone, self.hits):
            part.clear()

    def trade_through(self):
        """A trade at a price means every better order was already used up. Take those away even when the
        exchange's own message about them is late or missing. Orders reported after the trade stay."""
        for side, book in ((1, self.asks), (-1, self.bids)):
            hits = [h for h in self.hits if h[2] == side]
            if not hits:
                continue
            far = max(h[1] * side for h in hits)
            for p in book:
                if p * side < far:
                    seen = self.when.get((side, p))
                    if seen is not None and any(h[1] * side > p * side and h[0] > seen for h in hits):
                        self.gone.add((side, p))
        self.hits.clear()

    def top(self, n):
        """The best orders on both sides. Buyers and sellers never wait at the same price, so if two reports
        disagree the older one is dropped."""
        bids = sorted(((p, s) for p, s in self.bids.items() if (-1, p) not in self.gone), reverse=True)
        asks = sorted((p, s) for p, s in self.asks.items() if (1, p) not in self.gone)
        i = j = 0
        while i < len(bids) and j < len(asks) and bids[i][0] >= asks[j][0]:
            b, a = self.when.get((-1, bids[i][0]), 0), self.when.get((1, asks[j][0]), 0)
            i, j = i + (b <= a), j + (a <= b)
        self.clash = (self.clash or time.time()) if i or j else None
        return bids[i:i + n], asks[j:j + n]

    def heard(self, ms, now=None):
        """Note the exchange time of a trade that just arrived, to learn how far this computer's clock is off."""
        now = now or time.time() * 1000
        if now - self.late[2] > 30_000:
            self.late = [self.late[1], None, now]
        self.late[1] = now - ms if self.late[1] is None else min(self.late[1], now - ms)

    def clock(self, now=None):
        """Exchange time now. Trades and orders share it, so a trade lands on the book it hit."""
        known = [x for x in self.late[:2] if x is not None]
        return int((now or time.time() * 1000) - (min(known) if known else 0))

    def snap(self, ms):
        """Record what changed in the book since the last call."""
        if time.time() < self.hold:
            return None
        self.trade_through()
        bids, asks = self.top(HEAT_DEPTH)
        if not (bids or asks or self.shown):
            self.tape.clear()
            return None
        now = {p: -s for p, s in bids}
        now.update(asks)
        change = [v for p, s in now.items() if self.shown.get(p) != s for v in (p, s)]
        change += [v for p in self.shown.keys() - now.keys() for v in (p, 0)]
        before = self.book[-1][2][-1][0] if self.book else 0
        ms = max(ms, before + 1)
        tape, self.tape = self.tape, []
        self.orders.step(ms, self.shown, now, change, tape)
        if not change and ms - before < 1000:       # a quiet book still reports once a second
            return None
        if not self.book or self.book[-1][0] != ms // 60000 * 60000:
            self.book.append([ms // 60000 * 60000, [v for x in self.shown.items() for v in x], []])
            if len(self.book) > FINE_MINUTES:
                old = self.book[-1 - FINE_MINUTES]
                old[2] = thin(old[2])
        row = [ms, change, bids[0][0] if bids else None, asks[0][0] if asks else None]
        self.book[-1][2].append(row)
        self.shown = now
        return row


def align_minutes(rows, trades):
    """Label each minute by its start. Rithmic's marker is taken as the end of the minute,
    unless the overlapping trades clearly show it is the start."""
    ranges = {}
    for ms, p, _, _ in trades:
        k = ms // 60000 * 60000
        lo, hi = ranges.get(k, (p, p))
        ranges[k] = (min(lo, p), max(hi, p))

    def score(shift):
        return sum(ranges.get(r[0] - shift) == (r[3], r[2]) for r in rows)
    shift = 0 if score(0) > score(60000) else 60000
    return [[r[0] - shift] + r[1:] for r in rows]


class DemoFeed:
    """Invented data so the app can be used without an account."""
    name = "demo"

    def __init__(self):
        self.task = None

    async def select(self, m):
        await self.stop()
        self.m, self.rng = m, random.Random()
        self.mid = m.to_ticks(m.start)               # best bid; the best ask is one tick above
        self.anchor, self.drift = self.mid, 0.0
        self.usual, self.small, self.walls = {}, {}, {}
        self.thick = THICK.get(m.root, 1)
        self.lot = round(60 * math.sqrt(self.thick))
        self.pace = 2 if self.thick < .5 else 1
        now = int(time.time())
        m.minutes = self.past_minutes(now - 4 * 3600)
        for s in range(now - 4 * 3600, now - 3600):
            self.step(s * 1000, 1.0)
        for k in range(7200):
            ms = (now - 3600) * 1000 + k * 500
            self.step(ms, .5)
            self.publish()
            m.snap(ms + 500)
        m.pending.clear()
        m.status, m.note = "demo", "Simulated prices, not a real market"
        m.epoch += 1
        self.task = asyncio.create_task(self.run())

    def past_minutes(self, end, days=12):
        r, rows, price = self.rng, [], 0
        last = end // 60 * 60
        for s in range(last - days * 86400, last + 60, 60):
            d = datetime.fromtimestamp(s, timezone.utc)
            wd, hr = d.weekday(), d.hour + d.minute / 60
            if wd == 5 or (wd == 6 and hr < 23) or (wd == 4 and hr >= 22) or 22 <= hr < 23:
                continue
            busy = 1 + 1.6 * (14.5 <= hr < 21)
            path = [price]
            for _ in range(6):
                path.append(path[-1] + round(r.gauss(-price * .0004, 2.6 * busy * (2.6 if self.thick < .5 else 1))))
            price = path[-1]
            vol = int(r.uniform(150, 420) * busy * self.pace)
            tilt = max(.2, min(.8, .5 + (price - path[0]) * .01 * self.thick + r.gauss(0, .06)))
            rows.append([s * 1000, path[0], max(path), min(path), price, vol, int(vol * tilt), vol - int(vol * tilt)])
        shift = self.mid - price
        for row in rows:
            for k in (1, 2, 3, 4):
                row[k] += shift
        return rows

    def waiting(self, p):
        """Small orders at a price. Each price has its own usual size, and round numbers attract more."""
        if p not in self.small:
            self.small[p] = self.normal(p)
        return self.small[p]

    def normal(self, p):
        if p not in self.usual:
            self.usual[p] = self.rng.lognormvariate(0, .3) * (1.9 if p % 20 == 0 else 1)
        d = max(self.mid - p, p - self.mid - 1)
        return max(1, round((6 + 20 * (1 - math.exp(-d / 7))) * self.thick * self.usual[p] * self.rng.uniform(.8, 1.2)))

    def order(self, side, n, prints):
        """A market order takes the orders waiting at the best price, then the next. Price moves when a level is gone."""
        for _ in range(8):
            p = self.mid + 1 if side > 0 else self.mid
            small, wall = self.waiting(p), self.walls.get(p, [0, 0])
            took = min(n, small + wall[0])
            prints.append((p, took, side))
            self.small[p] = max(0, small - took)
            wall[0] -= max(0, took - small)
            if wall[0] <= 0 and wall[1] > 0:         # some big orders refill from a hidden reserve
                wall[0], wall[1] = min(self.lot, wall[1]), wall[1] - self.lot
                self.drift -= side * .12              # buyers or sellers give up against it
            n -= took
            if self.small[p] + wall[0] <= 0:
                self.walls.pop(p, None)
                self.mid += side
                self.small[p] = max(1, round(self.rng.randrange(3, 10) * self.thick))
            if n <= 0:
                return

    def step(self, ms, dt):
        r = self.rng
        self.drift = self.drift * (1 - .02 * dt) + r.gauss(0, .06) * math.sqrt(dt)
        self.anchor += (self.mid - self.anchor) * .0005 * dt
        up = 1 / (1 + math.exp(-self.drift * 1.6 + (self.mid - self.anchor) * .002 * self.thick))
        prints = []
        burst = 6 if r.random() < .02 * dt else 1
        for _ in range(int(r.expovariate(1 / (2.4 * self.pace * dt * burst)) + r.random())):
            size = int(r.paretovariate(1.35))
            self.order(1 if r.random() < up else -1, size if size <= 240 else r.randrange(60, 240), prints)
        for i, t in enumerate(prints):
            self.m.trade(ms + int(i * dt * 1000 / len(prints)), *t)
        # orders come and go, mostly near the price
        for _ in range(int(40 * dt + r.random())):
            d = int(r.expovariate(1 / 14))
            p = self.mid - d if r.random() < .5 else self.mid + 1 + d
            self.small[p] = round(self.waiting(p) * .4 + self.normal(p) * .6) or 1
        # big orders: placed away from the price, sometimes changed, and often pulled when price gets close
        if r.random() < .13 * dt:
            d, below = int(r.triangular(4, 260, 20) if self.thick < 1 else r.triangular(4, 110, 10)), r.random() < .5
            p = self.mid - d if below else self.mid + 1 + d
            if r.random() < .5:                      # half of them pick a round price
                p = round(p / 20) * 20
            k, size = math.sqrt(self.thick), max(25, min(420, r.lognormvariate(4.3, .65)))
            for i in range(r.randrange(2, 9) if r.random() < .3 else 1):   # some spread over several prices
                q = p - i if below else p + i
                if q < self.mid - 1 if below else q > self.mid + 2:
                    self.walls[q] = [int(size * k * (r.uniform(.4, .9) if i else 1)), r.choice((0, 0, 0, 4 * self.lot))]
        for p in list(self.walls):
            d = max(self.mid - p, p - self.mid - 1)
            if r.random() < (.06 if d <= 2 else .0018) * dt or d > 290:
                del self.walls[p]
            elif r.random() < .006 * dt:
                self.walls[p][0] = max(round(20 * self.thick), int(self.walls[p][0] * r.uniform(.6, 1.4)))

    def publish(self):
        small, best = self.small, self.mid
        self.m.bids = {p: small.get(p) or self.waiting(p) or 1 for p in range(best, best - 300, -1)}
        self.m.asks = {p: small.get(p) or self.waiting(p) or 1 for p in range(best + 1, best + 301)}
        for p, wall in self.walls.items():
            book = self.m.bids if p <= best else self.m.asks
            if p in book:
                book[p] += wall[0]

    async def run(self):
        while True:
            await asyncio.sleep(.1)
            self.step(int(time.time() * 1000) - 100, .1)
            self.publish()

    async def resync(self):
        pass

    async def stop(self):
        if self.task:
            self.task.cancel()
            self.task = None


class RithmicFeed:
    """Read-only: logs in to market data and history, never the order system."""
    name = "rithmic"

    def __init__(self, cfg, history_hours, history_days=10):
        self.cfg, self.hours, self.days = cfg, history_hours, history_days
        self.client, self.m, self.sub, self.history = None, None, None, None

    async def connect(self):
        from async_rithmic import RithmicClient, SysInfraType
        self.client = RithmicClient(**self.cfg)
        self.client.on_tick += self.on_tick
        self.client.on_order_book += self.on_book
        self.client.on_unexpected_disconnected += self.on_drop
        self.client.on_connected += self.on_up
        try:
            await self.client.connect(plants=[SysInfraType.TICKER_PLANT, SysInfraType.HISTORY_PLANT])
        except Exception:
            client, self.client = self.client, None          # so that the next try starts from the beginning
            await client.disconnect()
            raise

    async def select(self, m):
        from async_rithmic import DataType
        bits = int(DataType.LAST_TRADE) | int(DataType.ORDER_BOOK)
        if self.history:
            self.history.cancel()
            self.history = None
        if self.client is None:
            await self.connect()
        if self.sub:
            await self.client.unsubscribe_from_market_data(*self.sub)
            self.sub = None
        m.contract = await self.client.get_front_month_contract(m.root, m.exchange)
        self.m, self.sub = m, (m.contract, m.exchange, bits)
        started = datetime.now(timezone.utc)
        await self.client.subscribe_to_market_data(*self.sub)
        m.status, m.note = "live", "Loading past trades…"
        m.epoch += 1
        self.history = asyncio.create_task(self.load_history(m, started))

    async def resync(self):
        """Start the order book again from a full picture."""
        if self.client and self.sub:
            await self.client.unsubscribe_from_market_data(*self.sub)
            self.m.empty()
            await self.client.subscribe_to_market_data(*self.sub)

    async def load_minutes(self, m, end):
        from async_rithmic import TimeBarType
        try:
            rows = await self.client.get_historical_time_bars(
                m.contract, m.exchange, end - timedelta(days=self.days), end,
                TimeBarType.MINUTE_BAR, 1, idle_timeout=20)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("minute history failed")
            return []
        out = []
        for d in rows:
            if d.get("close_price"):
                o, h, l, c = (m.to_ticks(d.get(k + "_price") or d["close_price"]) for k in ("open", "high", "low", "close"))
                out.append([int(d["marker"]) * 1000, o, h, l, c, int(d.get("volume", 0)),
                            int(d.get("ask_volume", 0)), int(d.get("bid_volume", 0))])
        return sorted(out)

    async def load_history(self, m, end):
        minutes = await self.load_minutes(m, end)
        if minutes:
            m.minutes = align_minutes(minutes, [])
            m.epoch += 1
        try:
            rows = await self.client.get_historical_tick_data(
                m.contract, m.exchange, end - timedelta(hours=self.hours), end,
                idle_timeout=20, strict=False)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log.exception("history failed")
            m.note = f"Past trades unavailable ({type(e).__name__}); showing live only"
            return
        # Live trades own everything from the first live print onward.
        live = list(m.trades)
        cut = live[0][0] if live else float("inf")
        past = []
        for d in rows:
            ms = int(d["datetime"].timestamp() * 1000)
            buy, sell = int(d.get("ask_volume", 0)), int(d.get("bid_volume", 0))
            vol = int(d.get("volume", 0)) or buy + sell
            if ms < cut and vol and d.get("close_price"):
                past.append([ms, m.to_ticks(d["close_price"]), vol, (buy > sell) - (buy < sell)])
        m.trades = deque(past + live, maxlen=MAX_TRADES)
        m.minutes = align_minutes(minutes, m.trades)
        m.note = "" if past else "No past trades returned; showing live only"
        m.epoch += 1

    def mine(self, symbol):
        return self.m is not None and symbol == self.m.contract

    async def on_tick(self, d):
        if not self.mine(d.get("symbol")) or d.get("is_snapshot") or not d.get("trade_size"):
            return
        if not d.get("presence_bits", 0) & 1:
            return
        self.m.fresh = time.time()
        side = {1: 1, 2: -1}.get(d.get("aggressor"), 0)
        ms = int(d["datetime"].timestamp() * 1000)
        self.m.heard(ms)
        self.m.trade(ms,
                     self.m.to_ticks(d["trade_price"]), int(d["trade_size"]), side)

    async def on_book(self, b):
        if not self.mine(b.symbol):
            return
        m = self.m
        m.fresh = time.time()
        m.hold = time.time() + 1 if b.update_type in (4, 5) else 0     # first and middle parts of one update
        if b.update_type in (1, 2, 3):  # clear, no book, full image
            m.empty()
        ms = b.ssboe * 1000 + b.usecs / 1000 if b.ssboe else m.clock()
        for side, prices, sizes in ((-1, b.bid_price, b.bid_size), (1, b.ask_price, b.ask_size)):
            for p, s in zip(prices, sizes):
                m.level(side, m.to_ticks(p), s, ms)

    async def on_drop(self, plant):
        if self.m and plant == "ticker":
            self.m.empty()
            self.m.status, self.m.note = "offline", "Connection lost, reconnecting…"

    async def on_up(self, plant):
        if self.m and plant == "ticker" and self.m.status == "offline":
            self.m.status = "live"
            self.m.note = "Reconnected. Trades during the outage are missing; restart to refill them"

    async def stop(self):
        if self.history:
            self.history.cancel()
        if self.client:
            await self.client.disconnect()
