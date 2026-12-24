"""python -m unittest  — the connection check, the journal file, and the data for the signal check."""
import asyncio
import json
import socket
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from check import explain, market_open, read_config, verdict
from desktop import Program, save
from record import HOUR, MINUTE, Journal, load, load_marks, pack
import gzip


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


if __name__ == "__main__":
    unittest.main()
