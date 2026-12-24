"""python -m unittest  — the connection check, the journal file, the data for the signal check, and the installed program with its updates."""
import asyncio
import gzip
import hashlib
import json
import socket
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from aiohttp import web
from aiohttp.test_utils import TestServer

from check import explain, market_open, read_config, verdict
from desktop import Program, save
from record import HOUR, MINUTE, Journal, load, load_marks, pack
from update import Updates, newest


class Connection(unittest.TestCase):
    def test_errors_in_plain_words(self):
        self.assertIn("was not found", explain(socket.gaierror(-2, "x"))[0])
        self.assertIn("No answer", explain(asyncio.TimeoutError())[0])
        self.assertIn("does not accept", explain(ConnectionRefusedError())[0])
        self.assertIn("unexpected", explain(KeyError("x"))[0])

    def test_a_password_is_never_repeated(self):
        for e in (socket.gaierror(-2, "x"), OSError(5, "x"), asyncio.TimeoutError()):
            self.assertNotIn("hunter2", " ".join(explain(e, {"password": "hunter2", "system_name": "A"})))

    def test_what_missing_data_means(self):
        self.assertEqual([verdict(9, 10, True)[0], verdict(0, 10, True)[0], verdict(9, 1, True)[0], verdict(9, 0, True)[0], verdict(0, 0, True)[0], verdict(0, 0, False)[0]],
                         [True, True, False, False, False, None])

    def test_market_hours(self):
        at = lambda *a: market_open(datetime(*a, tzinfo=timezone.utc))
        self.assertTrue(at(2026, 12, 9, 15))                # Wednesday 10:00 in New York
        self.assertFalse(at(2026, 12, 9, 22, 30))           # the hour off
        self.assertFalse(at(2026, 12, 11, 22, 30))          # Friday after the close
        self.assertFalse(at(2026, 12, 12, 15))              # Saturday
        self.assertFalse(at(2026, 12, 13, 22, 59))          # Sunday, a minute early
        self.assertTrue(at(2026, 12, 13, 23, 1))
        self.assertTrue(at(2026, 7, 5, 22, 1))              # summer time


class Files(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.addCleanup(self.tmp.cleanup)

    def test_marks_are_the_same_as_in_the_full_recording(self):
        home, h = self.home / "NQH7", 494000
        home.mkdir()
        (home / "about.json").write_bytes(pack({"root": "NQ", "contract": "NQH7", "tick": .25, "day": [570, 960], "big": 30, "simulated": False}))
        (home / "bars.jsonl").write_bytes(b"")
        with open(home / f"{h}.gz", "wb") as f:
            for m in range(5):
                t = h * HOUR + m * MINUTE
                f.write(gzip.compress(pack({"t": t, "base": [100, 5], "rows": [[t + 1, [], 99, 101]], "trades": [[t + 5, 100 + m, 1, 1]], "events": [{"i": m, "k": "fill", "s": t + 9, "note": '"trades":'}]})))
            f.write(b"cut off")
        full, only = load(self.home, "NQH7", h, 1), load_marks(self.home, "NQH7", h, 1)
        self.assertEqual(only["trades"], [list(x) for x in full["trades"]])
        self.assertEqual(only["events"], full["events"])
        self.assertEqual(len(only["trades"]), 5)
        self.assertIsNone(load_marks(self.home, "../NQH7", h, 1))

    def test_journal_adds_changes_and_removes(self):
        book = Journal(self.home / "recordings")
        self.assertEqual(book.read(), [])
        book.change(put={"id": "a", "n": 1})
        book.change(put={"id": "b", "n": 1})
        book.change(put={"id": "a", "n": 2})
        self.assertEqual(book.read(), [{"id": "a", "n": 2}, {"id": "b", "n": 1}])
        book.change(remove="a")
        self.assertEqual(book.read(), [{"id": "b", "n": 1}])
        self.assertEqual(len(json.loads(book.path.with_suffix(".before").read_text())), 2)

    def test_a_damaged_journal_is_left_alone(self):
        book = Journal(self.home)
        book.path.write_text("[{", encoding="utf-8")
        with self.assertRaises(ValueError):
            book.change(put={"id": "a"})
        self.assertEqual(book.path.read_text(), "[{")

    def test_not_a_trade(self):
        for bad in ({}, {"id": ""}, {"id": 5}, {"id": "a", "note": "x" * 30_000}, [1]):
            with self.assertRaises(ValueError):
                Journal(self.home).change(put=bad)


class Installed(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.addCleanup(self.tmp.cleanup)

    def test_saving_never_overwrites_or_leaves_the_folder(self):
        self.assertEqual([save(self.home, "a.b.csv", b"1").name, save(self.home, "a.b.csv", b"2").name], ["a.b.csv", "a (1).b.csv"])
        self.assertEqual((self.home / "a.b.csv").read_bytes(), b"1")
        self.assertEqual(save(self.home, "..\\..\\/x.png", b"").parent, self.home)
        for bad in ("x.exe", "x.png.bat", ".csv", "con.png", "x", ""):
            with self.assertRaises(ValueError):
                save(self.home, bad, b"")

    def test_the_login_page_never_gets_the_password(self):
        p = Program(self.home)
        self.assertFalse(p.state()["filled"])
        full = {"user": "me", "password": "hun%ter2 ;x", "system_name": "Rithmic Paper Trading", "url": "a.example:443", "app_name": "abcd", "app_version": "1.0"}
        p.fill_in(full)
        self.assertTrue(p.state()["filled"])
        self.assertNotIn("hun%ter2", json.dumps(p.state()))
        p.fill_in(full | {"user": "you\n[data]", "password": ""})        # an empty field keeps the saved password
        self.assertTrue(p.state()["filled"])
        c, cfg = read_config(self.home / "config.ini")
        self.assertEqual([cfg["password"], cfg["user"], c.get("data", "record")], ["hun%ter2 ;x", "you [data]", "yes"])


class Updating(unittest.IsolatedAsyncioTestCase):
    """A pretend GitHub that serves one release."""
    async def asyncSetUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home, self.file, self.sent = Path(tmp.name), b"setup" * 60000, None
        (self.home / "version.json").write_text('{"version": "1.9.0", "new": []}')
        app = web.Application()
        app.router.add_get("/latest", lambda _: web.json_response(self.release) if self.release else web.Response(status=404))
        app.router.add_get("/setup.exe", lambda _: web.Response(body=self.file if self.sent is None else self.sent))
        self.server = TestServer(app)
        await self.server.start_server()
        self.addAsyncCleanup(self.server.close)
        self.release = {"tag_name": "v1.10.0", "body": "- Faster\r\n\r\n- Nicer\n", "assets": [{"name": "notes.txt"}, {
            "name": "Tidemark.Setup.exe", "size": len(self.file), "digest": "sha256:" + hashlib.sha256(self.file).hexdigest(),
            "browser_download_url": str(self.server.make_url("/setup.exe"))}]}
        self.u = Updates(self.home, self.home / "update", str(self.server.make_url("/latest")))

    async def test_downloads_exactly_the_announced_file(self):
        await self.u.look()
        self.assertEqual((self.u.state()["new"]["version"], self.u.state()["new"]["notes"]), ("1.10.0", ["Faster", "Nicer"]))
        self.assertEqual((await self.u.fetch()).read_bytes(), self.file)
        self.assertIsNone(await self.u.fetch())                 # not twice

    async def test_refuses_a_damaged_or_changed_file(self):
        for sent in (self.file[:-5] + b"evil!", self.file[:-1], self.file + b"x", b""):
            self.sent = sent
            await self.u.look()
            self.assertIsNone(await self.u.fetch())
            self.assertIn("damaged", self.u.error)
            self.assertEqual(list((self.home / "update").iterdir()), [])
        self.sent = None                                        # and the next try works
        self.assertTrue(await self.u.fetch())

    async def test_says_nothing_when_there_is_nothing_newer(self):
        for tag in ("v1.9.0", "v1.8.99", "v0.10.0"):
            self.release["tag_name"] = tag
            await self.u.look()
            self.assertEqual((self.u.new, self.u.error, self.u.asked), (None, "", True))
        self.release = None
        await self.u.look()
        self.assertEqual((self.u.new, self.u.error), (None, ""))

    async def test_no_internet(self):
        await self.server.close()
        await self.u.look()
        self.assertIn("internet", self.u.error)
        self.assertIsNone(self.u.new)

    def test_only_a_checkable_file_from_github(self):
        a, good = self.release["assets"][1], "https://github.com/x/y/releases/download/v2/s.exe"
        with self.assertRaises(ValueError):
            newest(self.release, "1.0.0")                       # not from GitHub
        a["browser_download_url"] = good
        self.assertEqual(newest(self.release, "1.0.0")["url"], good)
        for k, v in (("digest", None), ("digest", "md5:1"), ("size", 0), ("size", 1 << 40), ("browser_download_url", "https://github.com.evil.example/s.exe"), ("name", "x.zip")):
            with self.assertRaises(ValueError):
                newest(self.release | {"assets": [a | {k: v}]}, "1.0.0")
        with self.assertRaises(ValueError):
            newest(self.release | {"tag_name": "nightly"}, "1.0.0")

    def test_the_version_file(self):
        v = json.loads((Path(__file__).parent / "version.json").read_text(encoding="utf-8"))
        self.assertRegex(v["version"], r"^\d+\.\d+\.\d+$")
        self.assertTrue(v["new"] and all(isinstance(x, str) and x for x in v["new"]))


if __name__ == "__main__":
    unittest.main()
