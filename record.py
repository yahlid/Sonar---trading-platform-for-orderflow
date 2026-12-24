"""Saves the live market to disk, minute by minute, so it can be replayed later.

recordings/<contract>/about.json         market, tick size, simulated or real
recordings/<contract>/bars.jsonl         1-minute bars, one per line
recordings/<contract>/<UTC hour>.gz      one compressed piece per minute: order changes, trades and events
A piece is only ever added at the end, so a crash can lose the last minute but never damages the rest.
"""
import gzip
import json
import logging
import os
import re
import shutil
import time
import zlib
from pathlib import Path

log = logging.getLogger("tidemark")
MINUTE, HOUR = 60_000, 3_600_000
SPARE = 2_000_000_000          # stop recording when less disk space than this is left


def pack(x):
    return json.dumps(x, separators=(",", ":")).encode()


class Recorder:
    def __init__(self, folder, on, simulated):
        self.folder, self.on, self.simulated = Path(folder), on, simulated
        self.market, self.done, self.epoch, self.note = None, 0, None, ""

    def begin(self, m):
        self.market, self.done, self.epoch = m, 0, None
        self.run = time.strftime("-%Y%m%d-%H%M%S") if self.simulated else ""     # every invented market is its own recording

    def due(self, m, everything=False):
        """Minutes that are complete and not saved yet. Two seconds of patience for late trades."""
        if not self.on or m.contract is None:
            return []
        if m is not self.market:
            self.begin(m)
        out, now = [], m.clock()
        for t, base, rows in list(m.book)[-30 if self.done else 0:]:
            if t <= self.done or not rows or not (everything or t + MINUTE + 2000 <= now):
                continue
            out.append({"t": t, "base": list(base), "rows": list(rows)})
        if not out:
            return []
        # trades from before the app was opened are not recorded: they may already be there from last time
        first = out[0]["t"] if self.done else out[0]["rows"][0][0]
        trades, events = [], []
        for x in reversed(m.trades):
            if x[0] < first - 5000:
                break
            if x[0] >= first:
                trades.append(x)
        trades.reverse()
        for e in reversed(m.orders.events):
            if e["s"] < first:
                break
            events.append(e)
        events.reverse()
        for b in out:
            b["trades"] = [x for x in trades if x[0] // MINUTE * MINUTE == b["t"]]
            b["events"] = [e for e in events if e["s"] // MINUTE * MINUTE == b["t"]]
        self.done = out[-1]["t"]
        return out

    def about(self, m):
        """The 1-minute history, once after each load."""
        if not self.on or m.epoch == self.epoch or not m.minutes:
            return None
        self.epoch = m.epoch
        return list(m.minutes)

    def folder_of(self, m):
        return self.folder / (("simulated-" if self.simulated else "") + re.sub(r"[^A-Za-z0-9]", "", m.contract) + self.run)

    def save(self, m, blocks, bars):
        """Runs in a second thread, so writing never holds up live data."""
        try:
            home = self.folder_of(m)
            home.mkdir(parents=True, exist_ok=True)
            if shutil.disk_usage(home).free < SPARE:
                self.on, self.note = False, "Recording stopped: the disk is almost full"
                return
            if not (home / "about.json").exists():
                (home / "about.json").write_bytes(pack({"root": m.root, "contract": m.contract, "tick": m.tick,
                                                         "day": m.day, "big": m.big, "simulated": self.simulated}))
            own = [bar for b in blocks if (bar := minute_bar(b))]
            if bars:                                  # days of history: merge with what is there instead of repeating it
                new = home / "bars.new"
                new.write_bytes(b"".join(pack(r) + b"\n" for r in read_bars(home, bars + own)))
                os.replace(new, home / "bars.jsonl")
            else:
                with open(home / "bars.jsonl", "ab") as f:
                    f.write(b"".join(pack(r) + b"\n" for r in own))
            for b in blocks:
                with open(home / f"{b['t'] // HOUR}.gz", "ab") as f:
                    f.write(gzip.compress(pack(b), 5))
        except OSError as e:
            self.on, self.note = False, f"Recording stopped: {e.strerror or e}"
            log.exception("recording failed")


def minute_bar(b):
    t = b["trades"]
    if not t:
        return None
    p = [x[1] for x in t]
    return [b["t"], p[0], max(p), min(p), p[-1], sum(x[2] for x in t),
            sum(x[2] for x in t if x[3] > 0), sum(x[2] for x in t if x[3] < 0)]


def read_bars(home, more=()):
    """One bar per minute, oldest first. If a minute was saved more than once, the most complete one counts."""
    best, rows = {}, []
    try:
        for line in (home / "bars.jsonl").read_bytes().splitlines():
            try:
                rows.append(json.loads(line))
            except ValueError:
                pass
    except FileNotFoundError:
        pass
    for r in [*rows, *more]:
        if r[0] not in best or r[5] >= best[r[0]][5]:
            best[r[0]] = r
    return sorted(best.values())


def pieces(path):
    """Every complete piece of an hour file. A cut-off last piece is skipped."""
    raw, out = path.read_bytes(), []
    while raw:
        z = zlib.decompressobj(31)
        try:
            text = z.decompress(raw) + z.flush()
            if not z.eof:
                break
            out.append(json.loads(text))
        except (zlib.error, ValueError):
            break
        raw = z.unused_data
    return out


def marks(path):
    """Only the trades and events of an hour. They are at the end of each piece, so the order book need not be read."""
    raw, out = path.read_bytes(), []
    while raw:
        z = zlib.decompressobj(31)
        try:
            text = z.decompress(raw) + z.flush()
            at = text.find(b'"trades":')
            if not z.eof or at < 0:
                break
            out.append(json.loads(b"{" + text[at:]))
        except (zlib.error, ValueError):
            break
        raw = z.unused_data
    return out


def load_marks(folder, name, hour, count):
    """Trades and large order events of up to `count` hours, for the signal check. None if there is no such recording."""
    info = next((x for x in listing(folder) if x["id"] == name), None)
    if not info:
        return None
    blocks = [b for h in range(hour, hour + count) if h in info["hours"] for b in marks(Path(folder) / name / f"{h}.gz")]
    return {"trades": sorted((x for b in blocks for x in b["trades"]), key=lambda x: x[0]),
            "events": sorted((e for b in blocks for e in b["events"]), key=lambda e: e["s"])}


class Journal:
    """The trades you wrote down, in recordings/journal.json. The version before the last change is kept next to it."""
    def __init__(self, folder):
        self.path = Path(folder) / "journal.json"

    def read(self):
        try:
            rows = json.loads(self.path.read_bytes())
        except FileNotFoundError:
            return []
        return [r for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str)] if isinstance(rows, list) else []

    def change(self, put=None, remove=None):
        rows = self.read()
        if put is not None:
            if not (isinstance(put, dict) and isinstance(put.get("id"), str) and 0 < len(put["id"]) <= 40) or len(pack(put)) > 20_000:
                raise ValueError("not a trade")
            at = next((i for i, r in enumerate(rows) if r["id"] == put["id"]), None)
            if at is None:
                rows.append(put)
            else:
                rows[at] = put
        if remove is not None:
            rows = [r for r in rows if r["id"] != remove]
        self.path.parent.mkdir(parents=True, exist_ok=True)
        new = self.path.with_suffix(".new")
        new.write_text(json.dumps(rows, indent=1), encoding="utf-8")
        if self.path.exists():
            shutil.copyfile(self.path, self.path.with_suffix(".before"))
        os.replace(new, self.path)
        return rows


def stitch(blocks):
    """Make one continuous history. Where the app was closed in between, the first new row clears what was left."""
    out, state = [], None
    for b in sorted(blocks, key=lambda b: (b["t"], b["rows"][0][0])):
        base, rows = dict(zip(b["base"][::2], b["base"][1::2])), list(b["rows"])
        if state is None:
            state = dict(base)
        elif base != state:
            fix = {p: 0 for p in state} | base
            fix = {p: s for p, s in fix.items() if state.get(p, 0) != s}
            ms, change, *best = rows[0]
            fix.update(zip(change[::2], change[1::2]))
            rows[0] = [ms, [v for x in fix.items() for v in x], *best]
        if out and out[-1][0] == b["t"]:
            out[-1][2] += rows
        else:
            out.append([b["t"], [v for x in state.items() for v in x], rows])
        for _, change, *_ in rows:
            for p, s in zip(change[::2], change[1::2]):
                if s:
                    state[p] = s
                else:
                    state.pop(p, None)
    return out


def listing(folder):
    out = []
    for about in sorted(Path(folder).glob("*/about.json")):
        try:
            info = json.loads(about.read_bytes())
        except ValueError:
            continue
        files = {int(f.stem): f.stat().st_size for f in about.parent.glob("*.gz") if f.stem.isdigit()}
        if files:
            out.append(info | {"id": about.parent.name, "hours": sorted(files), "bytes": sum(files.values())})
    return out


def load(folder, name, hour, count):
    """Up to `count` hours from one recording, in the form the page already understands. None if there is no such recording."""
    info = next((x for x in listing(folder) if x["id"] == name), None)       # only names from our own list
    if not info:
        return None
    home, blocks = Path(folder) / name, []
    for h in range(hour, hour + count):
        if h in info["hours"]:
            blocks += [b for b in pieces(home / f"{h}.gz") if b["rows"]]
    if not blocks:
        return None
    trades = sorted((x for b in blocks for x in b["trades"]), key=lambda x: x[0])
    events = sorted((e for b in blocks for e in b["events"]), key=lambda e: e["s"])
    return {k: info[k] for k in ("root", "contract", "tick", "day", "big", "simulated")} | {
        "minutes": read_bars(home), "trades": trades, "book": stitch(blocks), "events": events}
