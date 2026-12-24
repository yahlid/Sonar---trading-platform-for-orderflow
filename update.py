"""Updates for the installed program. A new version is a release of the GitHub project, made by .github/workflows/windows.yml
after its tests on Windows pass. Tidemark asks GitHub for the newest one and sends nothing about you. It installs only when you say so."""
import asyncio
import hashlib
import json
import logging
import re
import shutil

import aiohttp

URL = "https://api.github.com/repos/yahlid/Sonar---trading-platform-for-orderflow/releases/latest"
EVERY, BIGGEST = 6 * 3600, 300 << 20
log = logging.getLogger("tidemark")


def number(version):
    m = re.fullmatch(r"v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})", str(version))
    if not m:
        raise ValueError(f"not a version number: {version!r}")
    return tuple(int(x) for x in m.groups())


def newest(release, version, secure=True):
    """What GitHub says about the newest release, or None if it is not newer. Raises ValueError if anything about it is odd."""
    if number(release["tag_name"]) <= number(version):
        return None
    f = next((f for f in release["assets"] if f["name"].endswith(".exe")), None)
    if not f:
        raise ValueError("the release has no setup file")
    check = re.fullmatch(r"sha256:([0-9a-f]{64})", f.get("digest") or "")
    if not check or not 0 < f["size"] <= BIGGEST or secure and not f["browser_download_url"].startswith("https://github.com/"):
        raise ValueError("the setup file of the release cannot be checked")
    notes = [s.strip().removeprefix("- ")[:300] for s in (release.get("body") or "").splitlines() if s.strip()]
    return {"version": release["tag_name"].removeprefix("v"), "notes": notes[:12], "size": f["size"], "url": f["browser_download_url"], "sha256": check[1]}


class Updates:
    def __init__(self, here, folder, url=None):
        mine = json.loads((here / "version.json").read_text(encoding="utf-8"))
        self.version, self.here = mine["version"], mine["new"]
        self.folder, self.url, self.secure = folder, url or URL, not url
        self.new, self.percent, self.error, self.asked = None, None, "", False

    def state(self):
        new = self.new and {"version": self.new["version"], "notes": self.new["notes"], "mb": round(self.new["size"] / 1e6)}
        return {"version": self.version, "here": self.here, "new": new, "percent": self.percent, "error": self.error, "asked": self.asked}

    def session(self, seconds):
        return aiohttp.ClientSession(trust_env=True, timeout=aiohttp.ClientTimeout(total=seconds, sock_read=30), headers={"User-Agent": "Tidemark"})

    async def look(self):
        """Asks GitHub for the newest version."""
        if self.percent is not None:            # downloading it already
            return
        try:
            async with self.session(20) as s, s.get(self.url, headers={"Accept": "application/vnd.github+json"}) as r:
                if r.status == 404:             # nothing released yet
                    self.new = None
                else:
                    r.raise_for_status()
                    self.new = newest(await r.json(content_type=None), self.version, self.secure)
            self.asked, self.error = True, ""
            log.info("newest version: %s", self.new["version"] if self.new else f"{self.version}, this one")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError, TypeError, AttributeError) as e:
            log.warning("could not look for updates: %s", str(e) or type(e).__name__)
            self.error = "Could not look for updates. Check your internet connection and try again later."

    async def run(self):
        shutil.rmtree(self.folder, ignore_errors=True)          # the setup file of the last update
        while True:
            await self.look()
            await asyncio.sleep(EVERY)

    async def fetch(self):
        """Downloads the setup file. Returns it only if it is exactly the file GitHub announced."""
        if not self.new or self.percent is not None:
            return None
        new, self.percent, self.error = self.new, 0, ""
        part, done, had, sha = self.folder / "setup.part", self.folder / "Tidemark Setup.exe", 0, hashlib.sha256()
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            async with self.session(1800) as s, s.get(new["url"]) as r:
                r.raise_for_status()
                with open(part, "wb") as f:
                    async for data in r.content.iter_chunked(1 << 17):
                        had += len(data)
                        if had > new["size"]:
                            break
                        f.write(data)
                        sha.update(data)
                        self.percent = had * 100 // new["size"]
            if had != new["size"] or sha.hexdigest() != new["sha256"]:
                part.unlink()
                raise ValueError("not the announced file")
            part.replace(done)
            log.info("downloaded version %s", new["version"])
            return done
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, OSError) as e:
            log.warning("the update failed: %s", str(e) or type(e).__name__)
            self.error = ("The download arrived damaged, so it was not installed. Try again." if isinstance(e, ValueError)
                          else "The download did not finish. Check your internet connection and try again.")
            self.percent = None
            return None
