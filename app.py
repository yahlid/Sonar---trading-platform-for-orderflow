"""Tidemark: a local order-flow chart.  python app.py  |  python app.py --rithmic"""
import argparse
import asyncio
import errno
import json
import logging
import time
import webbrowser
from pathlib import Path

from aiohttp import WSMsgType, web

from check import explain, read_config
from feeds import SYMBOLS, DemoFeed, Market, RithmicFeed
from news import Calendar
from record import Journal, Recorder, listing, load, load_marks

HERE = Path(__file__).parent
STALE = 15       # seconds without any message before the data is called old
log = logging.getLogger("tidemark")


class Hub:
    def __init__(self, feed, root, calendar, recorder):
        self.calendar, self.recorder, self.saving, self.reloaded = calendar, recorder, None, 0
        self.feed, self.market = feed, Market(root)
        self.clients, self.lock, self.writing, self.sent = {}, asyncio.Lock(), asyncio.Lock(), None

    async def select(self, root):
        async with self.lock:
            await self.finish()
            m = self.market = Market(root)
            try:
                await self.feed.select(m)
            except Exception as e:
                log.exception("could not load %s", root)
                m.status, m.note = "offline", ". ".join(explain(e, getattr(self.feed, "cfg", None)))
                m.epoch += 1

    def head(self, kind):
        m = self.market
        bids, asks = m.top(60)
        status, note = m.status, m.note or self.recorder.note
        if self.stale():
            status, note = "stale", f"nothing received for {int(time.time() - m.fresh)} s. Prices may be old, or the market is closed"
        return {"type": kind, "ms": m.clock(), "status": status, "note": note, "bids": bids, "asks": asks}

    def stale(self):
        return self.market.status == "live" and time.time() - self.market.fresh > STALE

    def full(self):
        m = self.market
        return json.dumps(self.head("init") | {
            "root": m.root, "contract": m.contract, "tick": m.tick, "symbols": list(SYMBOLS),
            "day": m.day, "big": m.big, "minutes": m.minutes,
            "trades": list(m.trades), "book": list(m.book), "events": list(m.orders.events)}, separators=(",", ":"))

    async def send(self, ws, parts):
        try:
            for text in parts:
                await asyncio.wait_for(ws.send_str(text), 10)
        except (ConnectionError, asyncio.TimeoutError, RuntimeError):
            self.clients.pop(ws, None)
            await ws.close()

    def save(self, everything=False):
        """Hand finished minutes to the recorder. Returns the running job, if any."""
        m = self.market
        if self.saving and not self.saving.done():
            return self.saving
        blocks, bars = self.recorder.due(m, everything), self.recorder.about(m)
        self.saving = asyncio.create_task(asyncio.to_thread(self.recorder.save, m, blocks, bars)) if blocks or bars else None
        return self.saving

    async def finish(self):
        """Save what is not on disk yet, including the running minute."""
        while job := self.save(everything=True):
            await job

    async def reload_book(self):
        """Buyers and sellers overlapped for too long, so something was missed. Ask the exchange for the whole book again."""
        self.reloaded = time.time()
        async with self.lock:
            log.warning("order book did not add up, loading it again")
            await self.feed.resync()

    async def loop(self):
        while True:
            await asyncio.sleep(.1)
            m = self.market
            # old orders are never recorded as if they were still there
            row = None if self.stale() else m.snap(m.clock())
            if m.clash and time.time() - m.clash > 5 and time.time() - self.reloaded > 60:
                asyncio.create_task(self.reload_book())
            self.save()
            trades, m.pending = m.pending, []
            events, m.orders.fresh = m.orders.fresh, []
            key, news = (id(m), m.epoch), self.calendar.version
            update = json.dumps(self.head("update") | {"trades": trades, "book": row, "events": events}, separators=(",", ":"))
            jobs, whole = [], None
            for ws, (seen, told) in list(self.clients.items()):
                self.clients[ws] = (key, news)
                if seen != key:
                    whole = whole or self.full()
                parts = [whole if seen != key else update]
                if told != news:
                    parts.append(json.dumps({"type": "news", "note": self.calendar.note, "events": self.calendar.events}))
                jobs.append(self.send(ws, parts))
            await asyncio.gather(*jobs)


async def socket(req):
    # Only our own page may read the feed; other websites open in the browser may not.
    if req.headers.get("Origin") != f"http://{req.host}":
        raise web.HTTPForbidden()
    hub, ws = req.app["hub"], web.WebSocketResponse(heartbeat=20)
    await ws.prepare(req)
    hub.clients[ws] = (None, None)
    try:
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                try:
                    root = json.loads(msg.data).get("symbol")
                except (ValueError, AttributeError):
                    continue
                if root in SYMBOLS and root != hub.market.root:
                    await hub.select(root)
    finally:
        hub.clients.pop(ws, None)
    return ws


async def recordings(req):
    return web.json_response(await asyncio.to_thread(listing, req.app["hub"].recorder.folder))


async def recording(req):
    """Up to 4 hours of one recording. With marks=1 only trades and events, for the signal check."""
    q = req.query
    try:
        hour, count = int(q["hour"]), max(1, min(4, int(q.get("count", 4))))
    except (KeyError, ValueError):
        raise web.HTTPBadRequest()
    folder = req.app["hub"].recorder.folder
    text = await asyncio.to_thread(lambda: json.dumps((load_marks if q.get("marks") else load)(folder, q.get("of", ""), hour, count), separators=(",", ":")))
    if text == "null":
        raise web.HTTPNotFound()
    return web.Response(text=text, content_type="application/json")


async def journal(req):
    """The trades you wrote down. Only our own page may change them."""
    hub, book = req.app["hub"], Journal(req.app["hub"].recorder.folder)
    try:
        if req.method == "GET":
            return web.json_response(await asyncio.to_thread(book.read))
        if req.headers.get("Origin") != f"http://{req.host}":
            raise web.HTTPForbidden()
        d = await req.json()
        async with hub.writing:
            return web.json_response(await asyncio.to_thread(book.change, d.get("put"), d.get("remove")))
    except (ValueError, AttributeError) as e:
        return web.json_response({"error": f"journal.json could not be read or changed: {e}"}, status=400)
    except OSError as e:
        return web.json_response({"error": f"Not saved: {e.strerror or e}"}, status=500)


@web.middleware
async def local_only(req, handler):
    if req.host.split(":")[0] not in ("localhost", "127.0.0.1"):
        raise web.HTTPForbidden()
    res = await handler(req)
    if not res.prepared:
        # Indicator code runs only inside worker.js, which is given no network access at all.
        res.headers["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'self' 'unsafe-eval'" if req.path.endswith("/worker.js") else
            f"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src data:; worker-src 'self'; "
            f"connect-src 'self' ws://{req.host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        res.headers["Cache-Control"] = "no-cache"
    return res


def rithmic_from_config(data=None):
    c, cfg = read_config(Path(data or HERE) / "config.ini")
    return RithmicFeed(cfg, c.getfloat("data", "history_hours", fallback=6), c.getfloat("data", "history_days", fallback=10)), \
        c.getboolean("data", "record", fallback=True)


def options(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--rithmic", action="store_true", help="use your Rithmic login from config.ini")
    ap.add_argument("--symbol", default="NQ", choices=SYMBOLS)
    ap.add_argument("--port", type=int, default=8420)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--record", action="store_true", help="also save the simulated market, marked as simulated")
    ap.add_argument("--data", type=Path, default=HERE, help="folder with config.ini and the recordings")
    ap.add_argument("--recordings", help="folder for saved sessions, if it is somewhere else")
    ap.add_argument("--no-news", action="store_true", help="do not download the economic calendar")
    return ap.parse_args(argv)


def build(a, desktop=None):
    """The whole app as one web server. `desktop` is the installed program around it (desktop.py), or None in a browser."""
    feed, record = rithmic_from_config(a.data) if a.rithmic else (DemoFeed(), a.record)

    async def life(app):
        hub = app["hub"] = Hub(feed, a.symbol, Calendar(a.data / "calendar-cache.json", not a.no_news),
                               Recorder(a.recordings or a.data / "recordings", record, not a.rithmic))
        tasks = [asyncio.create_task(hub.loop()), asyncio.create_task(hub.calendar.run()),
                 asyncio.create_task(hub.select(a.symbol))]
        if not desktop:
            url = f"http://localhost:{a.port}"
            print(f"\nTidemark is running at {url}  (Ctrl+C to stop)\n")
            if not a.no_browser:
                webbrowser.open(url)
        yield
        for t in tasks:
            t.cancel()
        await hub.finish()
        await feed.stop()

    async def page(req):
        html = (HERE / "static/index.html").read_text(encoding="utf-8")
        return web.Response(text=html.replace("<html ", "<html data-desktop ", 1) if desktop else html, content_type="text/html")

    app = web.Application(middlewares=[local_only], client_max_size=64 << 20 if desktop else 1 << 20)
    app.cleanup_ctx.append(life)
    app.router.add_get("/ws", socket)
    app.router.add_get("/recordings", recordings)
    app.router.add_get("/recording", recording)
    app.router.add_get("/journal", journal)
    app.router.add_post("/journal", journal)
    if desktop:
        app.router.add_post("/desktop/{do}", desktop.asked)
    app.router.add_get("/", page)
    app.router.add_static("/static", HERE / "static")
    return app


def main():
    a = options()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
    try:
        web.run_app(build(a), host="127.0.0.1", port=a.port, print=None)
    except OSError as e:
        if e.errno not in (errno.EADDRINUSE, 10048):
            raise
        raise SystemExit(f"Port {a.port} is already in use. Tidemark may be open already: http://localhost:{a.port}\n"
                         f"Close it first, or use another one: python app.py --port {a.port + 1}")


if __name__ == "__main__":
    main()
