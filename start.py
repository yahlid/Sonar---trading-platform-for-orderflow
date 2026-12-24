"""Started by the two "Start Tidemark" files. Sets up what is needed the first time, then opens the app."""
import configparser
import hashlib
import os
import socket
import subprocess
import sys
import urllib.request
import venv
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENV = HERE / ".venv"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
PORT = 8420


def works(python):
    try:
        return subprocess.run([str(python), "-m", "pip", "--version"], capture_output=True, timeout=60).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def prepare():
    """Python packages go into the folder .venv in here and nowhere else on the computer."""
    need = hashlib.sha256((HERE / "requirements.txt").read_bytes()).hexdigest()
    mark = ENV / "tidemark-ready"
    if mark.exists() and mark.read_text() == need and PYTHON.exists():
        return
    print("Getting Tidemark ready. This happens once and can take a few minutes.\n", flush=True)
    if not works(PYTHON):
        print("Step 1 of 2: making a place for it in this folder. Nothing moves here for a while, that is normal.", flush=True)
        venv.create(ENV, clear=ENV.exists(), with_pip=True)
    print("Step 2 of 2: downloading what it needs, about 3 MB.\n", flush=True)
    if subprocess.run([str(PYTHON), "-m", "pip", "install", "--disable-pip-version-check",
                       "-r", str(HERE / "requirements.txt")]).returncode:
        raise SystemExit("\nThe download did not work. Check your internet connection and start again.\n"
                         "If it keeps failing, the lines above say why.")
    mark.write_text(need)


def tidemark_at(port):
    """'yes' if Tidemark already runs there, 'other' if another program uses it, '' if it is free."""
    with socket.socket() as s:
        s.settimeout(1)
        if s.connect_ex(("127.0.0.1", port)):
            return ""
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://localhost:{port}/", timeout=3) as r:
            return "yes" if b"<title>Tidemark</title>" in r.read(2000) else "other"
    except OSError:
        return "other"


def rithmic_filled_in():
    c = configparser.ConfigParser(interpolation=None)
    try:
        c.read(HERE / "config.ini", encoding="utf-8")
    except (configparser.Error, UnicodeDecodeError):
        return True             # there is a file, so let the app say what is wrong with it
    return bool(c.get("rithmic", "user", fallback="").strip() and c.get("rithmic", "password", fallback="").strip())


def choose():
    """Only asked when a Rithmic login is filled in. Nothing ever logs in to an account without this choice."""
    print("What do you want to open?\n\n  1  Live data from Rithmic\n  2  Simulated market\n  3  Check the Rithmic connection\n")
    while True:
        a = input("Type 1, 2 or 3 and press Enter: ").strip()
        if a in ("1", "2", "3"):
            return a


def main():
    if sys.version_info < (3, 10):
        raise SystemExit(f"Tidemark needs Python 3.10 or newer. This is {sys.version.split()[0]}.\n"
                         "Get the current one at https://www.python.org/downloads/ and start again.")
    os.chdir(HERE)
    if tidemark_at(PORT) == "yes":
        print("Tidemark is already running, so its page is opened again.")
        webbrowser.open(f"http://localhost:{PORT}")
        return 0
    prepare()
    what = choose() if rithmic_filled_in() else "2"
    if what == "3":
        return subprocess.call([str(PYTHON), "check.py"])
    port = PORT
    while tidemark_at(port) and port < PORT + 20:
        port += 1
    if port != PORT:
        print(f"Another program uses port {PORT}, so Tidemark opens on {port}. Your browser keeps settings per port,\n"
              "so your workspaces are not there this time. They are back once that program is closed.")
    print("\nKeep this window open while you use Tidemark. Press Ctrl+C in here to stop it.")
    return subprocess.call([str(PYTHON), "app.py", "--port", str(port), *(["--rithmic"] if what == "1" else [])])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        print()
