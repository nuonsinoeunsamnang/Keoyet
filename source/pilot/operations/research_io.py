"""One-use research writer for the Keoyet scheduled task. No credentials on disk."""
import base64
import json
import subprocess
import os
import re
import sys
import tempfile
import termios
import urllib.error
import urllib.request
import uuid

ORIGIN = os.environ.get(
    "KEOYET_ORIGIN", "https://keoyet.nutmegperiwinkle10.chatgpt.site")


class FixedOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def clean_photo(path, budget):
    """Re-encode only a visually approved raster, stripping EXIF and thumbnails."""
    if os.path.getsize(path) > 20 * 1024 * 1024:
        raise ValueError()
    with open(path, "rb") as f:
        head = f.read(12)
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        fmt = "png"
    elif head.startswith(b"\xff\xd8\xff"):
        fmt = "jpeg"
    elif head.startswith(b"RIFF") and head[8:] == b"WEBP":
        fmt = "webp"
    else:
        raise ValueError()
    for size in (1000, 720, 480, 320, 200, 128):
        result = subprocess.run([
            "convert", "-limit", "memory", "128MiB", "-limit", "map", "128MiB",
            "-limit", "disk", "0", fmt + ":" + path + "[0]", "-auto-orient",
            "-thumbnail", f"{size}x{size}>", "-background", "white", "-alpha", "remove",
            "-strip", "-quality", "82", "jpeg:-"
        ], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=15)
        if 0 < len(result.stdout) <= budget:
            return result.stdout
    raise ValueError()


def pdf_candidates(path):
    """Prepare bounded local input for visual matching, never a public upload."""
    prefix = "candidate-" + uuid.uuid4().hex[:8]
    listing = subprocess.run(["pdfimages", "-list", path], capture_output=True,
                             timeout=20, check=True).stdout.decode("ascii", "replace")
    rows = [r.split() for r in listing.splitlines()[2:] if r.strip()]
    if len(rows) > 100 or sum(int(r[3])*int(r[4]) for r in rows) > 50000000:
        raise ValueError("Inspect large document in page ranges")
    if rows:
        subprocess.run(["pdfimages","-png",path,prefix], capture_output=True,
                       timeout=45, check=True)
    return [{"file": f"{prefix}-{int(r[1]):03d}.png", "page": int(r[0])}
            for r in rows if r[2] == "image" and
            os.path.isfile(f"{prefix}-{int(r[1]):03d}.png")]


def run(data):
    client = urllib.request.build_opener(FixedOrigin)
    action = data["action"]
    if action == "jobs":
        # Saved to a private file, because the keys must not reach the transcript.
        request = urllib.request.Request(ORIGIN + "/api/research", headers={
            "Authorization": "Bearer " + os.environ["KEOYET_RESEARCH_TOKEN"],
        })
        with client.open(request, timeout=40) as response:
            queue = json.loads(response.read(20 * 1024 * 1024))
        descriptor = os.open("jobs.json", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(descriptor, "w") as f:
            json.dump(queue, f, ensure_ascii=False)
        print("jobs.json", len(queue["jobs"]), "waiting")
        return
    if action == "file":
        path = data["path"]
        if not re.fullmatch(r"/api/attachment/[a-f0-9]{64}", path):
            raise ValueError()
        ref = data["reference"]
        if not re.fullmatch(r"KY-[A-F0-9]{10}", ref):
            raise ValueError()
        request = urllib.request.Request(ORIGIN + path, headers={
            "X-Research-Reference": ref,
            "X-Research-Key": str(uuid.UUID(data["write_key"])),
        })
        with client.open(request, timeout=40) as response:
            content = response.read(10485761)
            if not 0 < len(content) <= 10485760:
                raise ValueError()
        with tempfile.NamedTemporaryFile(dir=".", delete=False) as f:
            f.write(content)
            print(os.path.basename(f.name))
        if content.startswith(b"%PDF-"):
            try:
                print(json.dumps({"review": pdf_candidates(f.name)}))
            except Exception:
                print("Inspect the PDF manually. Automatic extraction incomplete.")
        return
    if action not in ("save", "photos"):
        raise ValueError()
    body = {"reference": data["reference"]}
    body["write_key"] = str(uuid.UUID(data["write_key"]))
    photos = []
    for image in data.get("images", []):
        path = image["file"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+[.](?:jpg|jpeg|png|webp)", path) or os.path.islink(path):
            raise ValueError()
        raw = clean_photo(path, max(4000, 80000 // len(data["images"])))
        mime = "jpeg"
        photos.append({"line": image["line"], "label": image["label"],
                       "data": "data:image/" + mime + ";base64," + base64.b64encode(raw).decode()})
    if action == "photos":
        body.update({"photos": photos, "photoFor": data["completed"]})
    else:
        body["report"] = data["report"]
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
