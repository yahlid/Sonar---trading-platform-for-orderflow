# Packs Tidemark with its own Python, so nothing else has to be installed.  pyinstaller windows/tidemark.spec
import json
from pathlib import Path

from PyInstaller.utils.hooks import collect_all

version = json.loads(Path(SPECPATH, "../version.json").read_text(encoding="utf-8"))["version"]
about = Path(workpath, "about.txt")          # what Windows shows under Properties, Details
about.write_text(Path(SPECPATH, "version.txt").read_text().replace("@VERSION@", version).replace("@NUMBERS@", version.replace(".", ", ")))

datas, binaries, hidden = collect_all("async_rithmic")
a = Analysis(["../desktop.py"], pathex=[".."], binaries=binaries, hiddenimports=hidden + ["webview.platforms.winforms", "webview.platforms.edgechromium"],
             datas=datas + [("../static", "static"), ("../config.example.ini", "."), ("../version.json", ".")], excludes=["tkinter", "pytest", "PIL"])
exe = EXE(PYZ(a.pure), a.scripts, [], exclude_binaries=True, name="Tidemark", console=False, icon="tidemark.ico", version=str(about), upx=False)
COLLECT(exe, a.binaries, a.datas, name="Tidemark", upx=False)
