"""One-use research writer for the Keoyet scheduled task. No credentials on disk."""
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
    key = str(uuid.UUID(data["write_key"]))
    request = urllib.request.Request(
        ORIGIN + "/api/research", data=json.dumps(body,ensure_ascii=False).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},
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
