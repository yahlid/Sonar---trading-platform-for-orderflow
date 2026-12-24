"""What happens to the big waiting orders: placed, filled, pulled, refilled.

The exchange feed used here gives the total size waiting at each price, not single orders. So everything in this
file is worked out from two facts: how the size at a price changed, and how much traded there at that moment.
  - size went down and the same amount traded there   -> filled
  - size went down and nothing traded there            -> pulled (canceled or moved)
  - it traded there and the size came back             -> refilled, possibly an iceberg order
Nothing here knows who placed an order or why, and nothing is called spoofing.
"""
from collections import deque

WAIT = 700          # ms: a trade and the size change it caused may be reported this far apart
STAY = 1000         # ms: orders that are gone sooner are ignored
NEAR = 200          # price levels each side that decide what counts as big
LASTS = 300_000     # ms after which a big order counts as persistent
LATELY = 30_000     # ms: how far back we look to say how large an order was and how it went
QUIET = 60_000      # ms without a trade after which a refilling price starts over


class Level:
    """Splits every change at one price into filled, pulled and added contracts."""

    def __init__(self, ms, p, side, size):
        self.t, self.p, self.side = ms, p, side       # side: -1 orders to buy, 1 orders to sell
        self.size = self.peak = size
        self.filled = self.pulled = self.back = 0
        self.refills = []                             # size shown after each refill
        self.drops, self.owed = deque(), deque()      # [ms, contracts] still without a matching trade / size change
        self.hit = None                               # last trade here
        self.tops, self.log = deque([(ms, size)]), deque()     # largest sizes lately, and [ms, filled, pulled] lately

    def count(self, ms, filled, pulled):
        self.filled += filled
        self.pulled += pulled
        self.log.append((ms, filled, pulled))

    def lately(self, ms):
        """Largest size, contracts filled and contracts pulled in the last half minute."""
        while len(self.tops) > 1 and self.tops[1][0] <= ms - LATELY:      # the first one still counts until the next took over
            self.tops.popleft()
        while self.log and self.log[0][0] < ms - LATELY:
            self.log.popleft()
        return self.tops[0][1], sum(x[1] for x in self.log), sum(x[2] for x in self.log)

    def match(self, a, n):
        """Take up to n contracts from the waiting list a."""
        took = 0
        while a and took < n:
            k = min(a[0][1], n - took)
            a[0][1] -= k
            took += k
            if not a[0][1]:
                a.popleft()
        return took

    def update(self, ms, size, traded):
        if traded:
            self.hit = ms
            k = self.match(self.drops, traded)
            self.count(ms, k, 0)
            if traded > k:
                self.owed.append([ms, traded - k])
        if size < self.size:
            drop = self.size - size
            k = self.match(self.owed, drop)
            self.count(ms, k, 0)
            if drop > k:
                self.drops.append([ms, drop - k])
        elif size > self.size:
            self.refill(ms, size, size - self.size)
        self.size = size
        self.peak = max(self.peak, size)
        if size != self.tops[-1][1]:
            while self.tops and self.tops[-1][1] <= size:                  # smaller ones before it no longer matter
                self.tops.pop()
            self.tops.append((ms, size))
        while self.drops and ms - self.drops[0][0] > WAIT:
            self.count(ms, 0, self.drops.popleft()[1])
        while self.owed and ms - self.owed[0][0] > WAIT:      # traded, but the size never went down: refilled at once
            k = self.owed.popleft()[1]
            self.count(ms, k, 0)
            self.refill(ms, size, k)

    def refill(self, ms, size, n):
        """New orders at a price that was just hit. Never more than what was filled there."""
        n = min(n, self.filled - self.back)
        if n > 0 and self.hit is not None and ms - self.hit <= 5000:
            self.back += n
            if n >= max(1, .2 * self.peak):
                self.refills.append(size)

    def open(self):
        return bool(self.drops or self.owed)


class Orders:
    def __init__(self):
        self.seq = 0
        self.events = deque(maxlen=20_000)            # all versions of all events, oldest first
        self.fresh = []                               # events that were not sent yet
        self.walls, self.hits = {}, {}
        self.big = self.usual = 0
        self.measured = None

    def say(self, w, kind, ms, end=0, **more):
        e = {"i": w.id, "k": kind, "t": w.t, "s": ms, "e": end, "p": w.p, "d": w.side, "n": w.peak,
             "f": w.filled, "g": w.pulled} | more
        self.events.append(e)
        self.fresh.append(e)

    def measure(self, ms, book, mid):
        """Big: more than 97% of the price levels near the market, and at least three times the usual size.
        Averaged over about a minute."""
        if self.measured is not None and ms - self.measured < 10_000:
            return
        near = sorted(abs(s) for p, s in book.items() if abs(p - mid) <= NEAR)
        if len(near) < 10:
            return
        usual = near[len(near) // 2]
        big = max(5, near[int(len(near) * .97)], 3 * usual)
        k = 1 if self.measured is None else .2
        self.big += (big - self.big) * k
        self.usual += (usual - self.usual) * k
        self.measured = ms

    def times(self, book, p):
        """How many times larger than the average of the 10 prices on each side."""
        around = [abs(book[q]) for q in range(p - 10, p + 11) if q != p and q in book]
        return round(abs(book.get(p, 0)) / (sum(around) / len(around)), 1) if around else 0

    def step(self, ms, old, new, change, trades):
        """old and new: {price: size}, buy orders negative. change: the prices that differ. trades: [ms, price, size, side]."""
        if not new:
            for w in self.walls.values():
                if w.told:
                    self.say(w, "out", ms, ms)
            self.walls.clear()
            self.hits.clear()
            return
        traded = {}
        for _, p, n, side in trades:                  # a buyer takes sell orders, a seller takes buy orders
            side = side or (-1 if old.get(p, 0) < 0 else 1)
            traded[(p, side)] = traded.get((p, side), 0) + n
        if not (change or traded or self.walls or self.hits):
            return
        bid = max((p for p, s in new.items() if s < 0), default=None)
        ask = min((p for p, s in new.items() if s > 0), default=None)
        if bid is None or ask is None:
            return
        self.measure(ms, new, (bid + ask) // 2)
        if not self.big:
            return
        self.look_for_walls(ms, old, new, change)
        for key, w in list(self.walls.items()):
            self.follow(ms, key, w, old, new, traded.get(key, 0), bid, ask)
        self.look_for_refills(ms, old, new, traded, bid, ask)

    def look_for_walls(self, ms, old, new, change):
        edge = None
        for p in (change[::2] if old else list(new)):
            s = new.get(p, 0)
            side = -1 if s < 0 else 1
            if abs(s) < self.big or (p, side) in self.walls:
                continue
            if edge is None:                          # the part of the book that was visible before
                edge = (min(old, default=None), max(old, default=None))
            w = self.walls[(p, side)] = Level(ms, p, side, abs(s))
            self.seq += 1
            w.id, w.told, w.low, w.stayed = self.seq, False, None, False
            w.placed = bool(old) and edge[0] < p < edge[1]
            w.times = self.times(new, p)

    def follow(self, ms, key, w, old, new, traded, bid, ask):
        p, side = key
        s = new.get(p, 0) * side
        through = bid >= p if side > 0 else ask <= p
        if s <= 0 and not through and not min(new) <= p <= max(new):      # moved out of the visible book
            if w.told:
                self.say(w, "out", ms, ms)
            del self.walls[key]
            return
        w.update(ms, max(0, s), traded)
        top, *_ = w.lately(ms)
        if not w.told and (not w.placed or ms - w.t >= STAY) and w.size >= .65 * top:
            w.told = True
            self.say(w, "add" if w.placed else "there", ms, n=top, x=w.times)
        if w.low is None and top < .5 * self.big:                                 # it slowly became an ordinary size
            if w.told:
                self.say(w, "out", ms, ms)
            del self.walls[key]
            return
        if w.size >= min(.35 * top, self.big):                                    # still a large order, or most of it
            w.low = None
            if w.told and w.placed and not w.stayed and ms - w.t >= LASTS:
                w.stayed = True
                self.say(w, "stay", ms, n=w.size)
            return
        if w.low is None:
            w.low, w.top = ms, top
            w.gap = max(0, p - ask if side > 0 else bid - p)              # how close the price had come, in ticks
        if ms - w.low <= WAIT:
            return
        w.count(ms, 0, w.match(w.drops, w.peak))
        if w.told:
            _, filled, pulled = w.lately(ms)          # small changes from long ago say nothing about how it ended
            share = round(100 * filled / (filled + pulled or 1))
            if filled >= pulled:
                self.say(w, "fill", ms, w.low, n=w.top, q=share)
            else:
                to = [v for (q, d), v in self.walls.items() if d == side and v is not w and abs(q - p) <= 12
                      and v.placed and abs(v.t - w.low) <= 1000 and abs(v.peak - w.top) <= .25 * w.top]
                self.say(w, "pull", ms, w.low, n=w.top, q=share, b=w.gap, **({"to": to[0].p} if to else {}))
        del self.walls[key]

    def look_for_refills(self, ms, old, new, traded, bid, ask):
        for (p, side) in traded:
            if (p, side) not in self.hits:
                before = old.get(p, 0) * side
                if before > 0:
                    h = self.hits[(p, side)] = Level(ms, p, side, before)
                    h.id, h.sure = None, 0
        for key, h in list(self.hits.items()):
            p, side = key
            s = max(0, new.get(p, 0) * side)
            if not (key in traded or s != h.size or h.open()) and ms - h.hit <= QUIET:
                continue
            h.update(ms, s, traded.get(key, 0))
            if ms - h.hit > QUIET or (bid >= p if side > 0 else ask <= p) and not h.open():
                del self.hits[key]
                continue
            n = len(h.refills)
            if n < 2 or h.filled < self.big or h.filled < 2.5 * h.peak:
                continue
            usual = sorted(h.refills)[n // 2]         # an iceberg tends to show the same size again each time
            same = sum(abs(r - usual) <= max(1, .2 * usual) for r in h.refills) / n
            sure = 3 if n >= 7 and h.filled >= 5 * h.peak and same >= .75 else 2 if n >= 4 and h.filled >= 3.5 * h.peak and same >= .5 else 1
            if sure > h.sure:
                if h.id is None:
                    self.seq += 1
                    h.id = self.seq
                h.sure = sure
                self.say(h, "ice", ms, r=n, c=sure)
