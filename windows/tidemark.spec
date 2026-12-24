# Packs Tidemark with its own Python, so nothing else has to be installed.  pyinstaller windows/tidemark.spec
from PyInstaller.utils.hooks import collect_all

datas, binaries, hidden = collect_all("async_rithmic")
a = Analysis(["../desktop.py"], pathex=[".."], binaries=binaries, hiddenimports=hidden + ["webview.platforms.winforms", "webview.platforms.edgechromium"],
             datas=datas + [("../static", "static"), ("../config.example.ini", ".")], excludes=["tkinter", "pytest", "PIL"])
exe = EXE(PYZ(a.pure), a.scripts, [], exclude_binaries=True, name="Tidemark", console=False, icon="tidemark.ico", version="version.txt", upx=False)
COLLECT(exe, a.binaries, a.datas, name="Tidemark", upx=False)
