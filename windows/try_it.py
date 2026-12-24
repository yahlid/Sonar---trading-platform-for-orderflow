"""Installs Tidemark on this PC like a person would, clicks through it, updates it, closes it and uninstalls it.  Run by .github/workflows/windows.yml"""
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

ROOT = Path(__file__).parent.parent
LOCAL, HOME = Path(os.environ["LOCALAPPDATA"]), Path(os.environ["USERPROFILE"])
EXE, OWN, SHOTS = LOCAL / "Programs/Tidemark/Tidemark.exe", LOCAL / "Tidemark", ROOT / "dist/pictures"
START = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Tidemark.lnk"
SETUP, VERSION = ROOT / "dist/Tidemark Setup.exe", json.loads((ROOT / "version.json").read_text(encoding="utf-8"))["version"]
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
        if title.value == "Tidemark" and u.IsWindowVisible(ctypes.c_void_p(h)):
            found.append((h, kind.value))
        return True
    u.EnumWindows(each, None)
    return found


def launch(*more):
    return subprocess.Popen([str(EXE), "--watch", "9333", *more])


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


def until(page, what, seconds=20):
    """The page allows no code from text, so ask from outside instead of waiting inside."""
    for _ in range(seconds * 5):
        if page.evaluate(what):
            return
        page.wait_for_timeout(200)
    raise TimeoutError(what)


def first(page):
    until(page, "typeof S !== 'undefined' && S.last && D.bids.length > 0")
    say(page.evaluate("D.status") == "demo", "opens the simulated market")
    say(page.evaluate("D.bids.length") >= 60, "the order book fills")
    page.evaluate("openTab(1)")
    page.wait_for_timeout(2500)
    page.evaluate("activate(charts[1])")
    look("1 heatmap")
    measure()
    n = page.evaluate("D.trades.length")
    page.wait_for_timeout(1500)
    say(page.evaluate("D.trades.length") > n, "prices move")
    box = page.locator(".plot canvas").nth(1).bounding_box()
    page.mouse.click(box["x"] + 120, box["y"] + 200, button="right")
    say(page.is_visible("#pop") and "line at" in page.inner_text("#pop") and "Settings" in page.inner_text("#pop"), "right-click opens the chart menu")
    page.click("#pop button:has-text('Settings')")
    page.click(".topic .name:has-text('Bubbles')")
    say(page.is_visible(".topic.open .inside"), "a topic of the settings opens")
    page.click("#setsClose")
    w = page.evaluate("S.z.flow.w")
    page.mouse.move(box["x"] + 200, box["y"] + 200)
    page.mouse.wheel(0, -300)
    page.wait_for_timeout(200)
    say(page.evaluate("S.z.flow.w") > w, "the wheel zooms the chart")
    page.keyboard.press("Alt+h")
    page.mouse.click(box["x"] + 200, box["y"] + 260)
    page.wait_for_timeout(200)
    say(page.evaluate("(G.drawings[D.root] || []).length") == 1, "a drawing is placed with the keyboard and the mouse")
    page.keyboard.press("Escape")
    y = page.evaluate("(() => { for (let y = 5; y < S.geo.ph; y++) if (touch(200, y)) return y; return 0; })()")
    page.mouse.dblclick(box["x"] + 200, box["y"] + y)
    page.wait_for_timeout(200)
    say(page.is_visible("#card") and "Horizontal line" in page.inner_text("#cardHead"), "a double-click on a drawing opens its settings")
    page.keyboard.press("Escape")
    say(not page.is_visible("#card"), "Esc closes them")
    page.click("#journalButton")
    page.click("text=I bought")
    until(page, "trades.length === 1")
    page.click("text=I closed it")
    until(page, "trades[0].t2")
    say((OWN / "recordings/journal.json").exists(), "the journal is saved in your folder")
    page.click("#journalSave")
    page.wait_for_selector(".toast:has-text('Saved')")
    say(any((HOME / "Downloads").glob("tidemark-journal*.csv")), "the spreadsheet is in Downloads")
    page.evaluate("G.alerts.desktop = true; G.alerts.price = true; announce('price', 'test', true, 'Test alert', 'This is a notification')")
    page.wait_for_timeout(2500)
    look("2 journal and notification")
    page.evaluate("G.theme.scale = 1.15; persist(); flush()")
    page.click("#startButton")
    page.wait_for_selector("#demo.now")
    page.click("summary")
    say(page.is_disabled("#live"), "live data needs a login first")
    look("3 start page")
    page.click("#demo")
    until(page, "typeof S !== 'undefined' && S.last")
    page.wait_for_timeout(1500)


def again(page):
    until(page, "typeof S !== 'undefined' && S.last")
    say(abs(page.evaluate("G.theme.scale") - 1.15) < .001, "settings are still there after closing")
    say(page.evaluate("trades.length") == 1, "the journal is still there after closing")


def installed():
    return json.loads((EXE.parent / "_internal/version.json").read_text(encoding="utf-8"))["version"]


def pretend_old():
    """Turns the installed program into an old version of itself."""
    f = EXE.parent / "_internal/version.json"
    f.write_text(json.dumps(json.loads(f.read_text(encoding="utf-8")) | {"version": "0.9.0"}), encoding="utf-8")


def pretend_github():
    """Offers the setup file made here as a newer version. The first download arrives damaged."""
    data, asked = SETUP.read_bytes(), []

    class Release(BaseHTTPRequestHandler):
        def do_GET(self):
            body = data
            if self.path == "/latest":
                body = json.dumps({"tag_name": "v" + VERSION, "body": "- A test", "assets": [{
                    "name": "Tidemark.Setup.exe", "size": len(data), "digest": "sha256:" + hashlib.sha256(data).hexdigest(),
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
    say(installed() == "0.9.0" and not list((OWN / "update").iterdir()), "a damaged update is thrown away")
    look("5 update")
    page.click("#updateNow")


def press_update(page):
    page.click("#updateButton")
    page.click("#updateNow")


def finish_update(app, version, name):
    """After pressing Update: the program ends, the setup runs, and the new version opens by itself."""
    t = time.time()
    try:
        say(app.wait(60) == 0, f"{name}: the old version closes itself")
    except subprocess.TimeoutExpired:
        say(False, f"{name}: the old version did not close")
        app.kill()
    done = wait(lambda: installed() == version and windows() and answers(8431), 90)
    say(bool(done), f"{name}: version {installed()} is installed and open again")
    print(f"        in {time.time() - t:.0f} s")
    time.sleep(3)
    look(f"6 after the update, {name}")
    say(len(windows()) == 1, f"{name}: one window")
    for h, _ in windows():
        u.PostMessageW(ctypes.c_void_p(h), 0x10, 0, 0)
    say(bool(wait(lambda: not running(), 20)), f"{name}: closes again")


def running():
    return "Tidemark.exe" in subprocess.run(["tasklist", "/FI", "IMAGENAME eq Tidemark.exe"], capture_output=True, text=True).stdout


def from_github(p):
    """The same with the real releases, if there is one already. GitHub limits how often one address may ask, so no answer is no failure."""
    pretend_old()
    app, found = launch(), {}
    wait(windows, 40)

    def ask(page):
        until(page, "typeof update !== 'undefined' && update && (update.asked || update.error)", 40)
        found.update(page.evaluate("update"))
        if found["new"]:
            press_update(page)
    inside(p, ask)
    print("        GitHub says:", found["new"] and found["new"]["version"], found["error"], flush=True)
    if found["new"]:
        finish_update(app, found["new"]["version"], "from GitHub")
    else:
        close(app)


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
    t = time.time()
    say(subprocess.run([str(SETUP), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=180).returncode == 0, "installs")
    print(f"        in {time.time() - t:.0f} s")
    say(EXE.exists() and START.exists(), "is in the Start menu")
    say(any(d.exists() for d in (HOME / "Desktop/Tidemark.lnk", HOME / "OneDrive/Desktop/Tidemark.lnk")), "has an icon on the desktop")
    say(subprocess.run([str(EXE), "--parts"], timeout=90).returncode == 0, "everything for Rithmic is packed")
    with sync_playwright() as p:
        t, app = time.time(), launch()
        w = wait(windows, 40)
        say(bool(w) and w[0][1].startswith("WindowsForms"), f"opens its own window {w}")
        say(bool(wait(lambda: answers(8431))), "the page is there")
        print(f"        in {time.time() - t:.0f} s")
        inside(p, first)
        n = len(windows())
        say(subprocess.run([str(EXE)], timeout=30).returncode == 0 and len(windows()) == n and app.poll() is None, "a second double-click only shows the open window")
        close(app)
        say(not wait(lambda: answers(8431), 2), "nothing keeps running")
        said = (OWN / "tidemark.log").read_text(encoding="utf-8")
        say("notification sent" in said, "sends a notification to Windows")
        print("        Windows showed it:", "Windows showed a notification" in said)
        say("ERROR" not in said and "Traceback" not in said, "no errors in the log")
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
        finish_update(app, VERSION, "update")
        print((OWN / "tidemark.log").read_text(encoding="utf-8")[-1500:])
        app = launch()
        wait(windows, 40)
        inside(p, again)
        close(app)
        from_github(p)
    un = next(EXE.parent.glob("unins*.exe"))
    subprocess.run([str(un), "/VERYSILENT", "/SUPPRESSMSGBOXES"], timeout=120)
    say(bool(wait(lambda: not EXE.exists() and not START.exists(), 30)), "uninstalls")
    say((OWN / "recordings/journal.json").exists(), "your journal stays after uninstalling")
    print((OWN / "tidemark.log").read_text(encoding="utf-8")[-3000:])
    print("\nAll fine" if not failed else f"\n{len(failed)} failed")
    return len(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        look("0 where it stopped")
        print((OWN / "tidemark.log").read_text(encoding="utf-8")[-5000:])
        raise
