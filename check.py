"""Checks the Rithmic connection step by step and says in plain words what is wrong.  python check.py

It uses the login in config.ini and asks for market data and history only. It never opens the order system.
Your user name and password are never shown."""
import argparse
import asyncio
import configparser
import difflib
import logging
import re
import socket
import ssl
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).parent
KEYS = ("user", "password", "system_name", "url", "app_name", "app_version")
WAIT = 20        # seconds to wait for trades and orders


def read_config(path=HERE / "config.ini"):
    """The login, or an explanation of what is missing."""
    c = configparser.ConfigParser(interpolation=None)
    try:
        found = c.read(path, encoding="utf-8-sig")
    except (configparser.Error, UnicodeDecodeError) as e:
        raise SystemExit(f"config.ini cannot be read: {str(e).splitlines()[0]}\nStart again from config.example.ini.")
    if not found:
        hint = " It is called config.ini.txt now: remove the .txt at the end." if Path(f"{path}.txt").exists() else ""
        raise SystemExit(f"config.ini not found. Copy config.example.ini to config.ini and fill it in.{hint}")
    cfg = {k: c.get("rithmic", k, fallback="").strip() for k in KEYS}
    missing = [k for k, v in cfg.items() if not v]
    if missing:
        raise SystemExit("Still empty in config.ini: " + ", ".join(missing))
    return c, cfg


def rithmic_said(e):
    """Rithmic answers with a code and a few words, like 13, permission denied."""
    m = re.search(r"rpCode'?:? ?\[(.*?)\]", str(e))
    return [x.strip(" '\"") for x in m.group(1).split(",")] if m else []


def explain(e, cfg=None):
    """An error in plain words: [what happened, what to do]."""
    said, name, words = rithmic_said(e), type(e).__name__, str(e)
    if "SYSTEM_NAME" in words:
        names = re.findall(r"'([^']+)'", words)
        near = difflib.get_close_matches((cfg or {}).get("system_name", ""), names, 1, .4)
        return ["This address has no system with the name in config.ini",
                (f'Did you mean "{near[0]}"? ' if near else "") + "It has: " + (", ".join(names) or "none") + ". Copy the name exactly into system_name."]
    if said:
        quote = " ".join(said[1:]) or said[0]
        if not re.search(r"templateId'?: ?11\b", words):
            return [f'Rithmic refused a request. It said: "{quote}"', "Your login may not include this data. Ask Lucid or Rithmic."]
        return [f'Rithmic refused the login. It said: "{quote}"',
                "Usually the user name or password is wrong, this login does not belong to that system_name, the app_name is not approved yet, "
                "or the login is already in use in another program."]
    if isinstance(e, socket.gaierror):
        return ["The address in url was not found", "Check your internet connection, and the url in config.ini. It looks like name.rithmic.com:443."]
    if isinstance(e, ssl.SSLError):
        return ["The address answered, but not as a Rithmic server", "Check the url in config.ini. A virus scanner or company network that opens secure connections can also cause this."]
    if isinstance(e, (asyncio.TimeoutError, TimeoutError)):
        return ["No answer in time", "Check the url and port in config.ini. A firewall or VPN can block it. If all is right, try again in a few minutes."]
    if isinstance(e, ConnectionRefusedError):
        return ["The address does not accept connections", "Check the port at the end of url in config.ini, usually 443."]
    if name.startswith(("Invalid", "ConnectionClosed")):
        return ["The connection was opened and then refused", "Check the url in config.ini. It has to be the address Rithmic gave you for R | Protocol API."]
    if isinstance(e, OSError):
        return [f"No connection: {e.strerror or name}", "Check your internet connection."]
    if isinstance(e, ImportError):
        return ["A part of Tidemark is not installed", "Start Tidemark with the Start Tidemark file, or run: pip install -r requirements.txt"]
    return [f"Something unexpected happened: {name}", words[:200]]


def market_open(now=None):
    """CME futures trade from Sunday 18:00 to Friday 17:00 New York time, with an hour off at 17:00. Holidays are not known here."""
    import pytz
    ny = (now or datetime.now(timezone.utc)).astimezone(pytz.timezone("America/New_York"))
    day, hour = ny.weekday(), ny.hour
    return not (day == 5 or day == 6 and hour < 18 or day == 4 and hour >= 17 or hour == 17)


def verdict(trades, levels, is_open):
    """What arriving, or missing, data means: [good, what happened, what to do]."""
    closed = "The market is closed now (it trades Sunday 18:00 to Friday 17:00 New York time, with an hour off at 17:00). Check again when it is open."
    if trades and levels >= 5:
        return [True, f"Trades and the order book arrive, {levels} prices on each side", ""]
    if levels >= 5:
        return [True, f"The order book arrives, {levels} prices on each side. No trade yet", "Normal in a quiet or closed market."]
    if levels:
        return [False, f"Only the best {levels if levels > 1 else ''} price{'s' if levels > 1 else ''} on each side arrive{'' if levels > 1 else 's'}, not the whole order book".replace("best  ", "best "),
                "The heatmap and the DOM need market depth (Level 2). Ask Lucid or Rithmic whether CME depth of market is part of your data."]
    if trades:
        return [False, "Trades arrive, but no order book", "Charts, footprint, CVD and TPO will work. The heatmap and the DOM need market depth (Level 2). Ask Lucid or Rithmic whether CME depth of market is part of your data."]
    if not is_open:
        return [None, "No data right now", closed]
    return [False, "Logged in, but no market data arrives", "On a holiday this is normal. Otherwise your login has no CME data for the API. Ask Lucid or Rithmic to turn it on. CME also wants its data agreement signed first, usually in R | Trader Pro."]


class Report:
    def __init__(self):
        self.bad = False

    def line(self, good, what, todo=""):
        print(f"  {'OK     ' if good else 'WAIT   ' if good is None else 'PROBLEM'}  {what}", flush=True)
        if todo:
            print(f"           {todo}", flush=True)
        self.bad |= good is False
        return good


async def check(cfg, symbol, wait=WAIT):
    r = Report()
    try:
        from async_rithmic import DataType, RithmicClient, SysInfraType, TimeBarType
        from async_rithmic.objects import RetrySettings
        from feeds import SYMBOLS
    except ImportError as e:
        r.line(False, *explain(e))
        return r
    host, _, port = cfg["url"].split("://")[-1].rstrip("/").partition(":")
    try:
        _, w = await asyncio.wait_for(asyncio.open_connection(host, int(port or 443)), 10)
        w.close()
        r.line(True, "The address answers")
    except ValueError:
        r.line(False, "The port in url is not a number", "It looks like name.rithmic.com:443.")
        return r
    except (OSError, asyncio.TimeoutError) as e:
        r.line(False, *explain(e, cfg))
        return r
    client = RithmicClient(**cfg, retry_settings=RetrySettings(max_retries=1, timeout=20., jitter_range=None))
    trades, bids, asks = [], set(), set()

    async def on_tick(d):
        if d.get("trade_size") and not d.get("is_snapshot"):
            trades.append(d)

    async def on_book(b):
        bids.update(p for p, s in zip(b.bid_price, b.bid_size) if s)
        asks.update(p for p, s in zip(b.ask_price, b.ask_size) if s)

    client.on_tick += on_tick
    client.on_order_book += on_book
    try:
        await asyncio.wait_for(client.connect(plants=[SysInfraType.TICKER_PLANT]), 60)
        r.line(True, f"Logged in to {cfg['system_name']}")
        await client.connect(plants=[SysInfraType.HISTORY_PLANT])
        r.line(True, "Logged in to the history service")
        exchange, contract = SYMBOLS[symbol][0], None
        try:
            contract = await client.get_front_month_contract(symbol, exchange)
        except Exception as e:
            said = " ".join(rithmic_said(e)[1:])
            r.line(False, f"No current {symbol} contract was given" + (f': "{said}"' if said else ""), f"Your login may have no data for {exchange}. Ask Lucid or Rithmic.")
        if contract:
            r.line(True, f"The current {symbol} contract is {contract}")
            bits = int(DataType.LAST_TRADE) | int(DataType.ORDER_BOOK)
            await client.subscribe_to_market_data(contract, exchange, bits)
            print(f"           Waiting up to {wait} seconds for trades and orders…", flush=True)
            for _ in range(int(wait * 4)):
                await asyncio.sleep(.25)
                if trades and min(len(bids), len(asks)) >= 5:
                    break
            r.line(*verdict(len(trades), min(len(bids), len(asks)), market_open()))
            await client.unsubscribe_from_market_data(contract, exchange, bits)
            end = datetime.now(timezone.utc)
            try:
                bars = await client.get_historical_time_bars(contract, exchange, end - timedelta(days=4), end, TimeBarType.MINUTE_BAR, 1, idle_timeout=20)
                r.line(bool(bars), f"Past prices arrive, {len({b.get('marker') for b in bars})} minutes" if bars else "No past prices were given",
                       "" if bars else "Charts will start empty each time you open the app. Ask Rithmic whether history is part of your API access.")
            except Exception as e:
                r.line(False, "Past prices could not be loaded: " + (" ".join(rithmic_said(e)[1:]) or type(e).__name__), "Live data still works. Charts will start empty each time you open the app.")
    except Exception as e:
        r.line(False, *explain(e, cfg))
    finally:
        await client.disconnect()
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--symbol", default="NQ")
    a = ap.parse_args()
    logging.getLogger("rithmic").setLevel(logging.CRITICAL + 1)      # its own long messages are said in plain words here
    print("\nChecking the Rithmic connection. Only market data and history are used, never orders.\n")
    _, cfg = read_config()
    print("  OK       config.ini is filled in")
    r = asyncio.run(check(cfg, a.symbol))
    print("\nThere is a problem. You can send the lines above to whoever helps you: they do not contain your login.\n" if r.bad
          else "\nNothing is wrong. Start Tidemark and choose Live data.\n")
    return 1 if r.bad else 0


if __name__ == "__main__":
    sys.exit(main())
