"""Economic calendar: this week's scheduled releases from Forex Factory's public weekly file."""
import asyncio
import json
import logging
import time
from datetime import datetime

import aiohttp

URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
REFRESH = 4 * 3600  # the file changes rarely; be a polite guest
log = logging.getLogger("tidemark")


def parse_calendar(rows):
    out = []
    for r in rows if isinstance(rows, list) else []:
        try:
            when = datetime.fromisoformat(r["date"])
            if when.tzinfo is None:
                continue
            out.append({"t": int(when.timestamp() * 1000), "title": str(r["title"])[:120]}
                       | {k: str(r.get(k) or "")[:24] for k in ("country", "impact", "forecast", "previous", "actual")})
        except (KeyError, TypeError, ValueError):
            continue
    return sorted(out, key=lambda e: e["t"])


class Calendar:
    def __init__(self, cache, enabled=True):
        self.cache, self.enabled = cache, enabled
        self.events, self.version = [], 0
        self.note = "" if enabled else "Calendar download is off"

    def show(self, events, note=""):
        self.events, self.note = events, note
        self.version += 1

    async def run(self):
        if not self.enabled:
            return
        age = float("inf")
        try:
            saved = json.loads(self.cache.read_text(encoding="utf-8"))
            age = time.time() - saved["at"]
            self.show(parse_calendar(saved["rows"]))
        except (OSError, ValueError, KeyError, TypeError):
            pass
        if age < REFRESH:
            await asyncio.sleep(REFRESH - age)
        while True:
            try:
                async with aiohttp.ClientSession(trust_env=True, timeout=aiohttp.ClientTimeout(total=20)) as s:
                    async with s.get(URL) as r:
                        r.raise_for_status()
                        rows = await r.json(content_type=None)
                events = parse_calendar(rows)
                if not events:
                    raise ValueError("no events in the file")
                self.cache.write_text(json.dumps({"at": time.time(), "rows": rows}), encoding="utf-8")
                self.show(events)
                wait = REFRESH
            except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as e:
                log.warning("calendar unavailable: %s", e)
                self.show(self.events, "Could not refresh the calendar; retrying in 30 minutes")
                wait = 1800
            await asyncio.sleep(wait)
