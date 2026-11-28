#!/usr/bin/env python3
import json, time, urllib.request, urllib.error, os

def _token():
    """Токен не лежит в коде: сначала FLAPPY_BOT_TOKEN, потом ~/.config/flappy-bot/token (0600)."""
    t = os.environ.get("FLAPPY_BOT_TOKEN", "").strip()
    if not t:
        try:
            with open(os.path.expanduser("~/.config/flappy-bot/token"), encoding="utf-8") as f:
                t = f.read().strip()
        except OSError:
            pass
    if not t:
        raise SystemExit("нет токена: ~/.config/flappy-bot/token (0600) или FLAPPY_BOT_TOKEN")
    return t


TOKEN = _token()
WIDGET_PATH = os.path.expanduser("~/flappy-bot-widget.html")
SENT_PATH   = os.path.expanduser("~/flappy-bot-sent.json")
API = f"https://api.telegram.org/bot{TOKEN}"

def load(p, default):
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f) if p.endswith(".json") else f.read()
    except FileNotFoundError:
        return default

WIDGET = load(WIDGET_PATH, "")
SENT = load(SENT_PATH, {})

def save_sent():
    tmp = SENT_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(SENT, f)
    os.replace(tmp, SENT_PATH)

def api(method, data):
    req = urllib.request.Request(
        f"{API}/{method}",
        data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} {method}: {e.read().decode()}", flush=True)
    except Exception as e:
        print(f"ERR {method}: {e}", flush=True)
    return None

def main():
    offset = 0
    r = api("getUpdates", {"offset": -1, "limit": 1})
    if r and r.get("ok") and r["result"]:
        offset = r["result"][-1]["update_id"] + 1
    print(f"started offset={offset} known={len(SENT)}", flush=True)
    while True:
        try:
            r = api("getUpdates", {"offset": offset, "timeout": 30})
            if r and r.get("ok"):
                for u in r["result"]:
                    offset = u["update_id"] + 1
                    m = u.get("message")
                    if not m:
                        continue
                    cid = m["chat"]["id"]
                    if str(cid) in SENT:
                        continue
                    res = api("sendWidget", {
                        "chat_id": cid,
                        "html": WIDGET,
                        "allow_queries": False,
                        "width": 0,
                        "height": 0
                    })
                    if res and res.get("ok"):
                        SENT[str(cid)] = res["result"]["message_id"]
                        save_sent()
                        print(f"sent {cid}", flush=True)
            time.sleep(1)
        except Exception as e:
            print("loop err:", e, flush=True)
            time.sleep(3)

main()
