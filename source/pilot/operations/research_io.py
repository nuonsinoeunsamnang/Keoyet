"""One-use research writer for the Keoyet scheduled task. No credentials on disk."""
import base64
import json
import os
import re
import sys
import tempfile
import termios
import urllib.error
import urllib.request
import uuid

ORIGIN = "https://keoyet.nutmegperiwinkle10.chatgpt.site"


class FixedOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def run(data):
    client = urllib.request.build_opener(FixedOrigin)
    action = data["action"]
    if action == "file":
        path = data["path"]
        if not re.fullmatch(r"/api/attachment/[a-f0-9]{64}", path):
            raise ValueError()
        with client.open(ORIGIN + path, timeout=40) as response:
            content = response.read(10485761)
            if not 0 < len(content) <= 10485760:
                raise ValueError()
        with tempfile.NamedTemporaryFile(dir=".", delete=False) as f:
            f.write(content)
            print(os.path.basename(f.name))
        return
    if action != "save":
        raise ValueError()
    body = {k: data[k] for k in ("reference", "report")}
    body["write_key"] = str(uuid.UUID(data["write_key"]))
    photos = []
    for image in data.get("images", []):
        path = image["file"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+[.](?:jpg|jpeg|png)", path) or os.path.islink(path):
            raise ValueError()
        with open(path, "rb") as f:
            raw = f.read(110001)
        if len(raw) > 110000:
            raise ValueError()
        mime = "png" if raw.startswith(b"\x89PNG\r\n\x1a\n") else "jpeg"
        photos.append({"line": image["line"], "label": image["label"],
                       "data": "data:image/" + mime + ";base64," + base64.b64encode(raw).decode()})
    if photos:
        body["report"]["photos"] = photos
    payload = json.dumps(body, ensure_ascii=False).encode()
    if len(payload) > 200000:
        raise ValueError()
    request = urllib.request.Request(
        ORIGIN + "/api/research", data=payload,
        headers={"Content-Type": "application/json"},
    )
    with client.open(request, timeout=40) as response:
        print("HTTP", response.status)


if __name__ == "__main__":
    try:
        if sys.stdin.isatty():
            flags = termios.tcgetattr(0)
            flags[3] &= ~(termios.ECHO | termios.ICANON)
            termios.tcsetattr(0, termios.TCSANOW, flags)
        print("READY", flush=True)
        run(json.loads(sys.stdin.readline()))
    except urllib.error.HTTPError as e:
        print("HTTP",e.code)
        sys.exit(1)
    except Exception:
        print("Could not complete request. Verify input and network access.")
        sys.exit(1)
