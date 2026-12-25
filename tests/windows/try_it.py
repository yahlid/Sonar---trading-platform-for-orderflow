"""Installs Flowdex on this PC like a person would, clicks through it, updates it, closes it and uninstalls it.  Run by .github/workflows/windows.yml"""
import contextlib
import ctypes
import ctypes.wintypes
import hashlib
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import ImageGrab
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parents[2]
LOCAL, HOME = Path(os.environ["LOCALAPPDATA"]), Path(os.environ["USERPROFILE"])
# Version 1 was called Tidemark. An update stays in its folder, and so do the settings.
HERE, OWN, SHOTS = LOCAL / "Programs/Tidemark", LOCAL / "Tidemark", ROOT / "dist/pictures"
EXE, EXE_1 = HERE / "Flowdex.exe", HERE / "Tidemark.exe"
MENU = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs"
START = MENU / "Flowdex.lnk"
DESKTOPS = (HOME / "Desktop", HOME / "OneDrive/Desktop")
SETUP, BEFORE = ROOT / "dist/Flowdex Setup.exe", ROOT / "dist/before/Tidemark.Setup.exe"
BUILT = ROOT / "target/release/flowdex.exe"
u = ctypes.windll.user32
failed = []


def say(ok, what):
    print(("ok      " if ok else "FAILED  ") + what, flush=True)
    if not ok:
        failed.append(what)
        print(f"::error::{what}", flush=True)


def wait(f, seconds=30):
    end = time.time() + seconds
    while time.time() < end:
        try:
            r = f()
            if r:
                return r
        except Exception:
            pass
        time.sleep(.3)
    return None


def answers(port):
    return urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2).status == 200


def windows():
    found = []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def each(h, _):
        title, kind = ctypes.create_unicode_buffer(80), ctypes.create_unicode_buffer(80)
        u.GetWindowTextW(ctypes.c_void_p(h), title, 80)
        u.GetClassNameW(ctypes.c_void_p(h), kind, 80)
        if title.value in ("Flowdex", "Tidemark") and u.IsWindowVisible(ctypes.c_void_p(h)):
            found.append((h, kind.value))
        return True
    u.EnumWindows(each, None)
    return found


def launch(*more, exe=EXE):
    return subprocess.Popen([str(exe), "--watch", "9333", *more])


def look(name):
    try:
        ImageGrab.grab().save(SHOTS / f"{name}.png")
    except OSError as e:
        print("no picture:", e)


def measure():
    """What a person would see: a big window with a dark title bar and a drawn chart."""
    h, r = ctypes.c_void_p(windows()[0][0]), ctypes.wintypes.RECT()
    u.GetWindowRect(h, ctypes.byref(r))
    wide, high = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
    im = ImageGrab.grab().convert("RGB")
    say(r.right - r.left >= wide and r.bottom - r.top >= high * .9, f"the window fills the screen ({r.right - r.left} x {r.bottom - r.top} of {wide} x {high})")
    bar = im.getpixel((wide // 2, max(r.top, 0) + 12))
    say(max(bar) < 70, f"the title bar is dark {bar}")
    chart = im.crop((wide // 20, high // 4, wide // 2, high * 3 // 4))
    colors = {c for _, c in chart.getcolors(1 << 24)}
    say(len(colors) > 200 and max(c[0] - c[2] for c in colors) > 90 and max(c[1] - c[0] for c in colors) > 60, f"the chart is drawn ({len(colors)} colors)")


def inside(p, f):
    seen = wait(lambda: [t["url"] for t in json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=2)) if t["type"] == "page" and "localhost" in t["url"]])
    print("        page", seen, flush=True)
    b = p.chromium.connect_over_cdp("http://127.0.0.1:9333")
    try:
        page = None
        for i in range(40):                 # the pages arrive a moment after connecting
            page = next((q for c in b.contexts for q in c.pages if "localhost" in q.url), None)
            if page:
                break
            with contextlib.suppress(Exception):
                b.contexts[0].wait_for_event("page", timeout=500)
        print("        found after", i, "tries", [[q.url for q in c.pages] for c in b.contexts], b.version, flush=True)
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        f(page)
        say(not errors, f"no errors in the page {errors[:3]}")
    finally:
        with contextlib.suppress(Exception):    # the window may be gone already
            b.close()


# What the page works with. Its parts are modules, so a test has to ask for them.
PARTS = """const [s, {market}, {trades}, workspaces, cell, {announce}, saved, touching, themes] = await Promise.all([
    import('/ui/state.js'), import('/ui/market/data.js'), import('/ui/journal/trades.js'), import('/ui/app/workspaces.js'),
    import('/ui/tiles/cell.js'), import('/ui/alerts/alerts.js'), import('/ui/app/saved.js'), import('/ui/drawings/touch.js'), import('/ui/theme/theme.js')]);"""


def ask(page, what):
    return page.evaluate("(async () => { " + PARTS + " return " + what + "; })()")


def until(page, what, seconds=20):
    """The page allows no code from text, so ask from outside instead of waiting inside."""
    for _ in range(seconds * 5):
        with contextlib.suppress(Exception):    # it may be loading another page just now
            if ask(page, what):
                return
        page.wait_for_timeout(200)
    raise TimeoutError(what)


def first(page):
    until(page, "s.chart.last && market.bids.length > 0")
    say(ask(page, "market.status") == "demo", "opens the simulated market")
    say(ask(page, "market.bids.length") >= 60, "the order book fills")
    ask(page, "workspaces.openTab(1)")
    page.wait_for_timeout(2500)
    ask(page, "cell.activate(s.charts[1])")
    look("1 heatmap")
    measure()
    n = ask(page, "market.trades.length")
    page.wait_for_timeout(1500)
    say(ask(page, "market.trades.length") > n, "prices move")
    box = page.locator(".plot canvas").nth(1).bounding_box()
    page.mouse.click(box["x"] + 120, box["y"] + 200, button="right")
    say(page.is_visible("#pop") and "line at" in page.inner_text("#pop") and "Settings" in page.inner_text("#pop"), "right-click opens the chart menu")
    page.click("#pop button:has-text('Settings')")
    page.click(".topic .name:has-text('Bubbles')")
    say(page.is_visible("#setsBody .inside"), "a topic of the settings opens")
    page.click("#setsClose")
    w = ask(page, "s.chart.z.flow.w")
    page.mouse.move(box["x"] + 200, box["y"] + 200)
    page.mouse.wheel(0, -300)
    page.wait_for_timeout(200)
    say(ask(page, "s.chart.z.flow.w") > w, "the wheel zooms the chart")
    page.keyboard.press("Alt+h")
    page.mouse.click(box["x"] + 200, box["y"] + 260)
    page.wait_for_timeout(200)
    say(ask(page, "(s.settings.drawings[market.root] || []).length") == 1, "a drawing is placed with the keyboard and the mouse")
    page.keyboard.press("Escape")
    y = ask(page, "[...Array(Math.floor(s.chart.geo.ph)).keys()].find(y => y > 4 && touching.touch(200, y)) || 0")
    page.mouse.dblclick(box["x"] + 200, box["y"] + y)
    page.wait_for_timeout(200)
    say(page.is_visible("#card") and "Horizontal line" in page.inner_text("#cardHead"), "a double-click on a drawing opens its settings")
    page.keyboard.press("Escape")
    say(not page.is_visible("#card"), "Esc closes them")
    head, chart = page.locator("#dom .head").bounding_box(), page.locator(".cell").first.bounding_box()
    page.mouse.move(head["x"] + 20, head["y"] + 12)
    page.mouse.down()
    page.mouse.move(chart["x"] + chart["width"] / 2, chart["y"] + chart["height"] * .8, steps=8)
    page.mouse.up()
    page.wait_for_timeout(200)
    say(page.locator("#dom").bounding_box()["y"] > chart["y"] + 100, "a panel is dragged below a chart")
    page.click("#ordersButton")
    page.click("text=I bought")
    until(page, "trades.length === 1")
    page.click("text=I closed it")
    until(page, "trades[0].t2")
    say((OWN / "settings/state.json").exists(), "the settings are saved in your folder")
    say((OWN / "recordings/journal.json").exists(), "the journal is saved in your folder")
    page.click("#journalButton")
    page.click("#journalSave")
    page.wait_for_selector(".toast:has-text('Saved')")
    say(any((HOME / "Downloads").glob("flowdex-journal*.csv")), "the spreadsheet is in Downloads")
    ask(page, "(s.settings.alerts.desktop = s.settings.alerts.price = true, announce('price', 'test', true, 'Test alert', 'This is a notification'))")
    page.wait_for_timeout(2500)
    look("2 journal and notification")
    ask(page, "themes.setTheme('Light theme')")
    page.wait_for_timeout(1500)
    look("2 light theme")
    bar = ImageGrab.grab().convert("RGB").getpixel((u.GetSystemMetrics(0) // 2, 8))
    say(min(bar) > 200, f"the title bar follows the light theme {bar}")
    ask(page, "themes.setTheme('Dark theme')")
    ask(page, "(s.settings.theme.scale = 1.15, saved.persist(), saved.flush())")
    page.click("#startButton")
    page.wait_for_selector("#demo.now")
    page.click("summary")
    say(page.is_disabled("#live"), "live data needs a login first")
    look("3 start page")
    page.click("#demo")
    until(page, "s.chart.last")
    page.wait_for_timeout(1500)


def again(page):
    until(page, "s.chart.last")
    say(abs(ask(page, "s.settings.theme.scale") - 1.15) < .001, "settings are still there after closing")
    say(ask(page, "trades.length") == 1, "the journal is still there after closing")


def is_new():
    """The installed program is exactly the one that was built here."""
    return EXE.read_bytes() == BUILT.read_bytes()


def pretend_old():
    """Windows ignores bytes after the end of a program, so this one still runs, but an update has to replace it."""
    with open(EXE, "ab") as f:
        f.write(b"old")


def pretend_github():
    """Offers the setup file made here as a newer version. The first download arrives damaged."""
    data, asked = SETUP.read_bytes(), []

    class Release(BaseHTTPRequestHandler):
        def do_GET(self):
            body = data
            if self.path == "/latest":
                body = json.dumps({"tag_name": "v99.0.0", "body": "- A test", "assets": [{
                    "name": "Flowdex.Setup.exe", "size": len(data), "digest": "sha256:" + hashlib.sha256(data).hexdigest(),
                    "browser_download_url": "http://127.0.0.1:9555/setup.exe"}]}).encode()
            else:
                asked.append(self.path)
                if len(asked) == 1:
                    body = data[:-4] + b"evil"
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 9555), Release).serve_forever, daemon=True).start()
    return "http://127.0.0.1:9555/latest"


def damaged_then_good(page):
    until(page, "!document.getElementById('updateButton').hidden")
    page.click("#updateButton")
    page.click("#updateNow")
    until(page, "document.getElementById('updateSay').textContent.includes('damaged')")
    say(not is_new() and not list((OWN / "update").iterdir()), "a damaged update is thrown away")
    look("5 update")
    page.click("#updateNow")


def finish_update(app, name):
    """After pressing Update: the program ends, the setup runs, and the new version opens by itself."""
    t = time.time()
    try:
        say(app.wait(60) == 0, f"{name}: the old version closes itself")
    except subprocess.TimeoutExpired:
        say(False, f"{name}: the old version did not close")
        app.kill()
    done = wait(lambda: is_new() and windows() and answers(8431), 90)
    say(bool(done), f"{name}: the new version is installed and open again")
    print(f"        in {time.time() - t:.0f} s")
    time.sleep(3)
    look(f"6 after the update, {name}")
    say(len(windows()) == 1, f"{name}: one window")
    for h, _ in windows():
        u.PostMessageW(ctypes.c_void_p(h), 0x10, 0, 0)
    say(bool(wait(lambda: not running(), 20)), f"{name}: closes again")


def running():
    return "Flowdex.exe" in subprocess.run(["tasklist", "/FI", "IMAGENAME eq Flowdex.exe"], capture_output=True, text=True).stdout


def version_1(p):
    """Installs the last version made with Python and changes something in it, like whoever updates from it did."""
    say(install(BEFORE) == 0 and (HERE / "_internal").exists() and EXE_1.exists(), "version 1.3 installs")
    app = launch(exe=EXE_1)
    wait(windows, 40)

    def change(page):
        for _ in range(100):
            if page.evaluate("typeof S !== 'undefined' && !!S.last"):
                break
            page.wait_for_timeout(200)
        page.evaluate("G.theme.scale = 1.05; G.drawings.NQ = [{id:'a', type:'hline', pts:[{t:1, p:120000}], color:'#ffffff'}]; persist(); flush()")
        page.wait_for_timeout(1500)
        look("0 version 1.3")
    inside(p, change)
    close(app)


def came_along(page):
    until(page, "s.chart.last")
    say(abs(ask(page, "s.settings.theme.scale") - 1.05) < .001, "settings of version 1.3 are still there")
    say(ask(page, "s.settings.drawings.NQ?.length") == 1, "and so is the drawing")
    ask(page, "(s.settings.theme.scale = 1, s.settings.drawings = {}, saved.persist(), saved.flush())")


def install(setup):
    return subprocess.run([str(setup), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=180).returncode


def close(p):
    for h, _ in windows():
        u.PostMessageW(ctypes.c_void_p(h), 0x10, 0, 0)
    try:
        code = p.wait(20)
    except subprocess.TimeoutExpired:
        p.kill()
        code = "did not stop"
    say(code == 0, f"closing the window ends the program ({code})")


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        version_1(p)
        t = time.time()
        say(install(SETUP) == 0, "installs over it")
        print(f"        in {time.time() - t:.0f} s")
        say(is_new() and not (HERE / "_internal").exists() and START.exists(), "only the new program is there, and in the Start menu")
        say(any((d / "Flowdex.lnk").exists() for d in DESKTOPS), "has an icon on the desktop")
        say(not any(f.exists() for f in (EXE_1, MENU / "Tidemark.lnk", *(d / "Tidemark.lnk" for d in DESKTOPS))), "nothing with the old name is left")
        t, app = time.time(), launch()
        w = wait(windows, 40)
        say(bool(w) and w[0][1] == "Flowdex Window", f"opens its own window {w}")
        say(bool(wait(lambda: answers(8431))), "the page is there")
        print(f"        in {time.time() - t:.0f} s")
        inside(p, came_along)
        inside(p, first)
        n = len(windows())
        say(subprocess.run([str(EXE)], timeout=30).returncode == 0 and len(windows()) == n and app.poll() is None, "a second double-click only shows the open window")
        close(app)
        say(not wait(lambda: answers(8431), 2), "nothing keeps running")
        said = (OWN / "flowdex.log").read_text(encoding="utf-8")
        say("notification sent" in said, "sends a notification to Windows")
        say("ERROR" not in said and "WARN" not in said, "no errors in the log")
        print(said[-3000:])
        app = launch()
        wait(windows, 40)
        inside(p, again)
        look("4 opened again")
        close(app)
        pretend_old()
        app = launch("--updates", pretend_github())
        wait(windows, 40)
        inside(p, damaged_then_good)
        finish_update(app, "update")
        print((OWN / "flowdex.log").read_text(encoding="utf-8")[-1500:])
        app = launch()
        wait(windows, 40)
        inside(p, again)
        close(app)
    un = next(HERE.glob("unins*.exe"))
    subprocess.run([str(un), "/VERYSILENT", "/SUPPRESSMSGBOXES"], timeout=120)
    say(bool(wait(lambda: not EXE.exists() and not START.exists(), 30)), "uninstalls")
    say((OWN / "settings/state.json").exists(), "the settings are saved in your folder")
    say((OWN / "recordings/journal.json").exists(), "your journal stays after uninstalling")
    print((OWN / "flowdex.log").read_text(encoding="utf-8")[-3000:])
    print("\nAll fine" if not failed else f"\n{len(failed)} failed")
    return len(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        look("0 where it stopped")
        print((OWN / "flowdex.log").read_text(encoding="utf-8")[-5000:])
        raise
