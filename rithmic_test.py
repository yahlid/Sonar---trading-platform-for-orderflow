"""For Rithmic's conformance test only.  python rithmic_test.py

Before Rithmic lets a new app onto a real system, they want to see it log in to their test system and stay logged in.
This does that and nothing else, so Tidemark itself never has to touch the order system:
  - it can only reach the system called "Rithmic Test", which has no real accounts and no real money
  - it logs in to the order service there, because that is where Rithmic looks, and sends no orders
Use the TEST login that Rithmic gives you, never your Lucid login. Ask Rithmic when to run it and for how long."""
import argparse
import asyncio
import getpass
import logging
import time

from check import explain

SYSTEM, GATEWAY = "Rithmic Test", "rituz00100.rithmic.com:443"


async def stay(cfg, hours):
    from async_rithmic import RithmicClient
    client = RithmicClient(**cfg, system_name=SYSTEM, url=GATEWAY)
    plant = client.plants["order"]
    try:
        await plant._connect()
        await plant._start_background_tasks()
        await plant._login()
        print(f"\nLogged in to {SYSTEM} as the app \"{cfg['app_name']}\" version {cfg['app_version']}.", flush=True)
        print("Tell Rithmic it is running, and keep this window open until they say they are done. Ctrl+C stops it.\n", flush=True)
        end = time.time() + hours * 3600
        while time.time() < end:
            await asyncio.sleep(min(60, max(1, end - time.time())))
            print(time.strftime("%H:%M"), "still logged in" if plant.is_connected else "connection lost, trying again", flush=True)
    finally:
        await plant._stop_background_tasks()
        await plant._logout()
        await plant._disconnect()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--hours", type=float, default=8)
    a = ap.parse_args()
    logging.getLogger("rithmic").setLevel(logging.CRITICAL + 1)
    print(__doc__)
    cfg = {"user": input("Test user name: ").strip(), "password": getpass.getpass("Test password (stays invisible): "),
           "app_name": input("App name agreed with Rithmic: ").strip(), "app_version": input("App version [1.0]: ").strip() or "1.0"}
    if not all(cfg.values()):
        raise SystemExit("All of these are needed. Rithmic gives them to you with your test access.")
    try:
        asyncio.run(stay(cfg, a.hours))
    except KeyboardInterrupt:
        print("\nStopped.")
    except Exception as e:
        what, todo = explain(e, cfg | {"system_name": SYSTEM})
        raise SystemExit(f"\n{what}\n{todo}")


if __name__ == "__main__":
    main()
