"""Tidemark as an installed program: its own window, no browser and no console. Built for Windows by windows/tidemark.spec.

The window shows the same page as app.py. This file adds what a browser would do (saving files, notifications), a start
page to choose the data and fill in the login, and a folder for your own things: %LOCALAPPDATA%\\Tidemark."""
import argparse
import asyncio
import configparser
import contextlib
import io
import json
import logging
import os
import re
import sys
import threading
from pathlib import Path

from aiohttp import web

import app as tidemark
from check import KEYS, check, read_config
from update import Updates

NAME, PORT = "Tidemark", 8431          # the page keeps its settings per port, so always try this one first
HERE, WINDOWS = Path(__file__).parent, os.name == "nt"
log = logging.getLogger("tidemark")
running = None                         # Windows' mark that Tidemark is open


def own_folder():
    return Path(os.environ["LOCALAPPDATA"]) / NAME if WINDOWS else Path.home() / ".tidemark"


def downloads():
    """Where the browser would save. People move this folder, so ask Windows."""
    if WINDOWS:
        import winreg
        with contextlib.suppress(OSError), winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            return Path(os.path.expandvars(winreg.QueryValueEx(k, "{374DE290-123F-4565-9164-39C4925E467B}")[0]))
    return Path.home() / "Downloads"


def save(folder, name, data):
    """Only pictures, tables and workspaces, and never over a file that is already there."""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", name).strip(". ")[-120:]
    stem, dot, end = name.partition(".")
    if not dot or not stem or not re.search(r"\.(png|csv|json)$", name) or re.fullmatch(r"(?i)con|prn|aux|nul|com\d|lpt\d", stem):
        raise ValueError("This kind of file cannot be saved.")
    folder.mkdir(parents=True, exist_ok=True)
    for i in range(1000):
        path = folder / (name if not i else f"{stem} ({i}).{end}")
        with contextlib.suppress(FileExistsError), open(path, "xb") as f:
            f.write(data)
            return path
    raise ValueError("There are too many files with this name.")


class Lines(io.TextIOBase):
    """Passes what the connection check prints on to the start page."""
    def __init__(self, queue):
        self.queue = queue

    def write(self, s):
        self.queue.put_nowait(s)
        return len(s)


class Program:
    """Runs the servers in the background while the window has the main thread."""
    def __init__(self, folder, port=PORT, updates=None):
        self.folder, self.port, self.window, self.tray = folder, port, None, None
        self.updates, self.install, self.tasks = updates, None, []          # install: the setup file to start after closing
        self.page = self.start = None          # what is running: (runner, address)
        self.kind, self.loop, self.lock = "", asyncio.new_event_loop(), asyncio.Lock()
        threading.Thread(target=self.loop.run_forever, daemon=True).start()

    def do(self, work, wait=30):
        return asyncio.run_coroutine_threadsafe(work, self.loop).result(wait)

    async def listen(self, app, port):
        runner = web.AppRunner(app, handle_signals=False, shutdown_timeout=1, access_log=None)
        await runner.setup()
        for p in range(port, port + 20) if port else [0]:
            with contextlib.suppress(OSError):
                await web.TCPSite(runner, "127.0.0.1", p).start()
                return runner, f"http://localhost:{runner.addresses[0][1]}"
        await runner.cleanup()
        raise OSError("Another program uses all the addresses Tidemark can use. Restart your PC and try again.")

    async def begin(self):
        r = web.Application(middlewares=[tidemark.local_only])
        r.router.add_get("/", lambda _: web.FileResponse(HERE / "static/start.html"))
        r.router.add_static("/static", HERE / "static")
        r.router.add_get("/state", lambda _: web.json_response(self.state()))
        r.router.add_post("/{do}", self.asked)
        self.start = await self.listen(r, 0)
        if self.updates:
            self.tasks.append(asyncio.create_task(self.updates.run()))
        return self.start[1]

    async def open(self, kind):
        async with self.lock:
            if self.page and kind == self.kind:
                return self.page[1]
            made = tidemark.build(tidemark.options(["--no-browser", "--data", str(self.folder), *(["--rithmic"] if kind == "live" else [])]), self)
            if self.page:
                await self.page[0].cleanup()
            self.page = None
            self.page, self.kind = await self.listen(made, self.port), kind
            log.info("opened %s at %s", kind, self.page[1])
            return self.page[1]

    async def update(self):
        """Downloads the new version, then closes the window. main() starts the setup after that."""
        self.install = await self.updates.fetch()
        if self.install and self.window:
            await asyncio.sleep(1)             # so the page can say what happens
            await asyncio.to_thread(self.window.destroy)

    async def close(self):
        for t in self.tasks:
            t.cancel()
        for p in (self.page, self.start):
            if p:
                await p[0].cleanup()

    # ---- the login ----
    def state(self):
        c = configparser.ConfigParser(interpolation=None)
        with contextlib.suppress(configparser.Error, UnicodeDecodeError):
            c.read(self.folder / "config.ini", encoding="utf-8-sig")
        login = {k: c.get("rithmic", k, fallback="").strip() for k in KEYS}
        login["app_version"] = login["app_version"] or "1.0"
        password = bool(login.pop("password"))
        return {"filled": password and all(login.values()), "password": password, "login": login, "now": self.kind if self.page else ""}

    def fill_in(self, d):
        c = configparser.ConfigParser(interpolation=None)
        path = self.folder / "config.ini"
        c.read_string((HERE / "config.example.ini").read_text(encoding="utf-8"))
        c.read(path, encoding="utf-8-sig")
        for k in KEYS:
            v = " ".join(str(d.get(k, "")).split()) if k != "password" else str(d.get(k, "")).strip("\r\n")
            if v or k != "password":            # an empty password field keeps the saved one
                c.set("rithmic", k, v[:300])
        with open(path, "w", encoding="utf-8") as f:
            f.write("; Your Rithmic login. Never share this file.\n")
            c.write(f)

    async def look(self, req):
        """The connection check, line by line."""
        res = web.StreamResponse(headers={"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache"})
        await res.prepare(req)
        if self.page and self.kind == "live":
            await res.write(b"Live data is open now, so the login works. To check again, open the simulated market first.")
            return res
        queue = asyncio.Queue()

        async def run():
            try:
                _, cfg = read_config(self.folder / "config.ini")
                print("  OK       The login is filled in")
                bad = (await check(cfg, "NQ")).bad
                print("\nThere is a problem. You can send these lines to whoever helps you: they do not contain your login." if bad
                      else "\nNothing is wrong. You can open live data.")
            except SystemExit as e:
                print(e)
            except Exception:
                log.exception("the check failed")
                print("The check itself failed. The file tidemark.log in your folder says why.")
        with contextlib.redirect_stdout(Lines(queue)):
            task = asyncio.create_task(run())
            while not task.done() or not queue.empty():
                with contextlib.suppress(asyncio.TimeoutError):
                    await res.write((await asyncio.wait_for(queue.get(), .2)).encode())
        return res

    # ---- what the pages may ask for ----
    async def asked(self, req):
        if req.headers.get("Origin") != f"http://{req.host}":
            raise web.HTTPForbidden()
        what = req.match_info["do"]
        try:
            if what == "save":
                path = await asyncio.to_thread(save, downloads(), req.query.get("name", ""), await req.read())
                return web.json_response({"name": path.name})
            if what == "check":
                return await self.look(req)
            d = json.loads(await req.text() or "{}")
            if what == "start":
                return web.json_response({"url": self.start[1]})
            if what == "open" and d.get("what") in ("demo", "live"):
                return web.json_response({"url": await self.open(d["what"])})
            if what == "login":
                self.fill_in(d)
                return web.json_response(self.state())
            if what == "update" and self.updates:
                if d.get("what") == "look":
                    await self.updates.look()
                if d.get("what") == "get" and self.updates.new and self.updates.percent is None:
                    self.tasks.append(asyncio.create_task(self.update()))
                    await asyncio.sleep(0)     # it has started, so the answer says so
                return web.json_response(self.updates.state())
            if what == "folder":
                if WINDOWS:
                    os.startfile(self.folder)
                return web.json_response({})
            if what == "notify":
                self.notify(str(d.get("title", ""))[:60] or NAME, str(d.get("text", ""))[:250] or " ")
                return web.json_response({})
        except SystemExit as e:
            return web.json_response({"error": str(e)}, status=400)
        except (OSError, ValueError, AttributeError, configparser.Error) as e:
            log.exception("%s failed", what)
            return web.json_response({"error": str(getattr(e, "strerror", None) or e)}, status=400)
        raise web.HTTPNotFound()

    def notify(self, title, text):
        if self.window and WINDOWS:
            def show():
                try:
                    self.balloon(title, text)
                except Exception:              # a missing notification must never stop the chart
                    log.exception("the notification failed")
            self.window.native.BeginInvoke(delegate(show))

    def balloon(self, title, text):
        import System.Windows.Forms as Forms
        form = self.window.native
        if not self.tray:
            t = self.tray = Forms.NotifyIcon()
            t.Icon, t.Text, t.Visible = form.Icon, NAME, True
            front = lambda *_: show_window(form.Handle.ToInt64())
            t.BalloonTipClicked += front
            t.Click += front
            t.BalloonTipShown += lambda *_: log.info("Windows showed a notification")
        self.tray.ShowBalloonTip(8000, title, text, getattr(Forms.ToolTipIcon, "None"))
        log.info("notification sent")


# ---- Windows ----
def delegate(f):
    from System import Action
    return Action(f)


def show_window(handle):
    import ctypes
    u = ctypes.windll.user32
    if u.IsIconic(handle):
        u.ShowWindow(handle, 9)
    u.SetForegroundWindow(handle)


def already_open():
    """True if Tidemark is open. Its window then comes to the front."""
    import ctypes
    k, u = ctypes.WinDLL("kernel32", use_last_error=True), ctypes.windll.user32
    global running
    running = ctypes.c_void_p(k.CreateMutexW(None, False, "TidemarkProgram"))          # Windows drops it when this program ends
    if ctypes.get_last_error() != 183:
        return False

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def each(h, _):
        title, kind = ctypes.create_unicode_buffer(80), ctypes.create_unicode_buffer(80)
        u.GetWindowTextW(ctypes.c_void_p(h), title, 80)
        u.GetClassNameW(ctypes.c_void_p(h), kind, 80)
        if title.value == NAME and kind.value.startswith("WindowsForms"):
            show_window(ctypes.c_void_p(h))
            return False
        return True
    u.EnumWindows(each, None)
    return True


def start_setup(file):
    """Installs the new version over this one. The setup waits until this program has ended, then opens the new one."""
    import ctypes
    import subprocess
    ctypes.windll.kernel32.CloseHandle(running)          # the setup refuses to start while Tidemark is open
    ctypes.windll.kernel32.SetDllDirectoryW(None)        # do not hand our own packed files on to it
    env = {k: v for k, v in os.environ.items() if not k.startswith("_PYI")}
    subprocess.Popen([str(file), "/SILENT", "/NORESTART", f"/waitfor={os.getpid()}"], env=env, cwd=file.parent)
    log.info("started %s", file)


def tell(text, address=None):
    import ctypes
    if ctypes.windll.user32.MessageBoxW(None, text, NAME, 0x41 if address else 0x30) == 1 and address:
        os.startfile(address)


def has_webview():
    """The part of Microsoft Edge that draws the window. Windows 11 always has it."""
    import winreg
    key = r"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    for root, path in ((winreg.HKEY_LOCAL_MACHINE, rf"SOFTWARE\WOW6432Node\{key}"), (winreg.HKEY_CURRENT_USER, rf"Software\{key}")):
        with contextlib.suppress(OSError), winreg.OpenKey(root, path) as k:
            if winreg.QueryValueEx(k, "pv")[0] not in ("", "0.0.0.0"):
                return True
    return False


def dark_title(window):
    """The title bar in the color of the app. Older Windows versions ignore this."""
    import ctypes
    for what, value in ((20, 1), (35, 0x2E2B26), (36, 0xE3E1DB)):          # dark buttons, background, text (blue, green, red)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(ctypes.c_void_p(window.native.Handle.ToInt64()), what, ctypes.byref(ctypes.c_int(value)), 4)


def run(program, watch=None):
    import webview
    webview.settings["REMOTE_DEBUGGING_PORT"] = watch
    program.do(program.begin())
    url = program.start[1] if program.state()["filled"] else program.do(program.open("demo"))
    w = program.window = webview.create_window(NAME, url, width=1500, height=900, min_size=(900, 600), maximized=True, background_color="#151a1d", text_select=True)
    w.events.shown += lambda: dark_title(w)
    webview.start(gui="edgechromium", private_mode=False, storage_path=str(program.folder / "window"))
    if program.tray:
        program.tray.Dispose()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--folder", type=Path, default=own_folder())
    ap.add_argument("--no-window", action="store_true", help="only the servers, for tests")
    ap.add_argument("--parts", action="store_true", help="only see whether everything needed was packed, for tests")
    ap.add_argument("--updates", metavar="URL", help="look for updates at this address instead of GitHub, for tests")
    ap.add_argument("--watch", type=int, help="lets a test look inside the window at this port")
    a = ap.parse_args()
    a.folder.mkdir(parents=True, exist_ok=True)
    if sys.stdout is None:                     # a program without a console has nowhere to print
        sys.stdout = sys.stderr = open(os.devnull, "w", encoding="utf-8")
    # Only the installed program can update itself. From the source code there is nothing to install over.
    updates = Updates(HERE, a.folder / "update", a.updates) if a.updates or getattr(sys, "frozen", False) else None
    if a.no_window:
        logging.basicConfig(level=logging.INFO)
        p = Program(a.folder, updates=updates)
        print(p.do(p.begin()), flush=True)
        with contextlib.suppress(EOFError, KeyboardInterrupt):
            input()
        return p.do(p.close())
    if not a.parts and already_open():
        return
    logging.basicConfig(filename=a.folder / "tidemark.log", filemode="w", encoding="utf-8", level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    try:
        if a.parts:
            import pytz
            import webview  # noqa: F401
            from async_rithmic import RithmicClient
            RithmicClient(user="x", password="x", system_name="x", app_name="x", app_version="1", url="localhost:1")
            pytz.timezone("America/New_York")
            return log.info("all parts are here")
        if not has_webview():
            return tell("Tidemark needs Microsoft Edge WebView2, a free part of Windows that is missing on this PC.\n\nPress OK to open its page at Microsoft. Install it, then start Tidemark again.",
                        "https://go.microsoft.com/fwlink/p/?LinkId=2124703")
        p = Program(a.folder, updates=updates)
        run(p, a.watch)
        p.do(p.close(), 10)
    except Exception:
        log.exception("Tidemark stopped")
        if a.parts:
            sys.exit(1)
        tell(f"Tidemark could not start.\n\nThe reason is in this file:\n{a.folder / 'tidemark.log'}")
        sys.exit(1)
    if p.install:
        try:
            start_setup(p.install)
        except OSError:
            log.exception("the setup did not start")
            tell("Windows did not let the update start. The version you have still works: open Tidemark again.")


if __name__ == "__main__":
    main()
