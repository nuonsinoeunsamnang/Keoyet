"""One-use research writer for the Keoyet scheduled task. No credentials on disk."""
import base64
import hashlib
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
import zipfile
from concurrent.futures import ThreadPoolExecutor

import places
import registry

ORIGIN = "https://keoyet.nuonsinoeunsamnang.workers.dev"
GOOGLE = "https://mcp.serpapi.com/mcp"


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


def unpack(path):
    """Return a ZIP's files under plain names, or None for anything else, Office files included."""
    if not zipfile.is_zipfile(path):
        return None
    with zipfile.ZipFile(path) as archive:
        inside = [i for i in archive.infolist()
                  if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
        if any(i.filename in ("[Content_Types].xml", "mimetype") for i in inside):
            return None
        limit = 200 * 1024 * 1024
        if len(inside) > 60 or sum(i.file_size for i in inside) > limit:
            raise ValueError("ZIP too large to open at once")
        found = []
        total = 0
        for i in inside:
            suffix = re.sub(r"[^a-z0-9.]", "", os.path.splitext(i.filename)[1].lower())
            name = "file-" + uuid.uuid4().hex[:8] + suffix
            try:
                with archive.open(i) as src, open(name, "wb") as f:
                    while chunk := src.read(65536):
                        total += len(chunk)
                        if total > limit:
                            raise ValueError("ZIP too large to open at once")
                        f.write(chunk)
            except Exception:
                if os.path.exists(name):
                    os.remove(name)
                for prev, _ in found:
                    if os.path.exists(prev):
                        os.remove(prev)
                raise
            found.append((name, os.path.basename(i.filename)))
        return found


def convert(path, kind):
    """Convert an Office file with no network, so it cannot call out."""
    with tempfile.TemporaryDirectory() as profile:
        subprocess.run(["unshare", "-rn", "soffice", "-env:UserInstallation=file://" + profile,
                        "--headless", "--convert-to", kind, path],
                       capture_output=True, timeout=120, check=True)
    result = os.path.splitext(path)[0] + "." + kind
    if not os.path.isfile(result):
        raise ValueError("Not a readable document")
    return result


def readable(path, name, depth=0):
    """Turn any buyer file into page pictures to read, plus its text as a cross-check."""
    try:
        inside = unpack(path)
        if inside is not None:
            if depth > 2:
                raise ValueError("ZIP nested too deep")
            return [r for p, n in inside for r in readable(p, n, depth + 1)]
        row = {"name": name, "file": path}
        with open(path, "rb") as f:
            head = f.read(16)
        office = head.startswith((b"PK", b"\xd0\xcf\x11\xe0", b"{\\rtf"))
        if office and path.endswith((".xls", ".ods")):
            row["cells"] = convert(path, "xlsx")
        pdf = path if head.startswith(b"%PDF-") else convert(path, "pdf") if office else None
        if pdf:
            stem = "page-" + uuid.uuid4().hex[:8]
            # The long side is fixed, so a poster costs no more than a letter.
            subprocess.run(["pdftoppm", "-png", "-scale-to", "1600", "-l", "80", pdf, stem],
                           capture_output=True, timeout=300, check=True)
            info = subprocess.run(["pdfinfo", pdf], capture_output=True, timeout=20).stdout
            row["pageCount"] = int(re.search(rb"Pages:\s+(\d+)", info)[1])
            row["pages"] = sorted(p for p in os.listdir() if p.startswith(stem))
            row["text"] = stem + ".txt"
            subprocess.run(["pdftotext", "-layout", pdf, row["text"]], timeout=60, check=True)
            try:
                row["photos"] = pdf_candidates(pdf)
            except Exception:
                row["photos"] = "Inspect the pages. Automatic photo extraction incomplete."
        return [row]
    except Exception as e:
        return [{"name": name, "file": path,
                 "problem": str(e) if type(e) is ValueError else type(e).__name__}]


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


def find(client, data):
    """Search Google in Cambodia through SerpApi. One search uses one of 250 free a month.

    "words" finds pages, "posts" finds public Facebook posts from the past year,
    "pictures" finds product photos on shop pages, "shops" finds map listings, and
    "similar" finds listings that look like a public listing's photo.
    """
    kind, text = data["kind"], data.get("words", "").strip()
    if kind == "similar":
        # Only a photo already public on the web. Buyer files are never sent.
        photo = data["photo"]
        if not photo.startswith("https://") or photo.startswith(ORIGIN):
            raise ValueError()
        params = {"engine": "google_lens", "type": "visual_matches", "country": "kh", "url": photo}
        if text:
            params["q"] = text
    else:
        if not text:
            raise ValueError()
        # Facebook refuses to be read, so "posts" asks Google for the public posts it saved.
        if kind == "posts":
            text = "site:facebook.com " + text
        params = {"words": {"engine": "google", "gl": "kh"},
                  "posts": {"engine": "google", "gl": "kh", "tbs": "qdr:y"},
                  "pictures": {"engine": "google_images", "gl": "kh"},
                  "shops": {"engine": "google_maps", "type": "search",
                            "ll": data.get("near", "@11.5564,104.9282,12z")}}[kind] | {"q": text}
    # The Claude environment adds the SerpApi key to this request.
    request = urllib.request.Request(GOOGLE, data=json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "search", "arguments": {"params": params, "mode": "compact"}},
    }).encode(), headers={"Content-Type": "application/json",
                          "Accept": "application/json, text/event-stream"})
    with client.open(request, timeout=90) as response:
        result = json.loads(response.read(8 * 1024 * 1024))["result"]
    if result.get("isError"):
        raise ValueError()
    found = json.loads(result["content"][0]["text"])
    # A "words" search nests its map box, so pages are read instead.
    if params["engine"] == "google":
        found.pop("local_results", None)
    place = found.get("place_results")
    rows = next((found[k] for k in ("visual_matches", "images_results", "local_results",
                                    "organic_results") if found.get(k)), [place] if place else [])
    # A shop that has shut, not one that is closed for the night.
    for r in rows:
        if "ly closed" in str(r.get("open_state", "")).lower():
            r["closed"] = r["open_state"]
    keep = ("title", "closed", "source", "link", "date", "snippet", "original", "phone", "address", "website")
    if kind in ("pictures", "similar"):
        keep += ("thumbnail",)
    return [{k: r[k] for k in keep if r.get(k)} for r in rows[:20]]


def contact_sheet(client, rows):
    """Put the listings' photos on one numbered picture, to compare with the buyer's photo.

    Google's own small copies are used, because Facebook and TikTok refuse to be read.
    """
    with tempfile.TemporaryDirectory() as folder:
        def fetch(numbered):
            n, row = numbered
            photo = row.pop("thumbnail", "")
            row["n"] = n
            if not re.match(r"https://encrypted-tbn\d\.gstatic\.com/", photo):
                return None
            path = os.path.join(folder, f"{n:02d}.jpg")
            try:
                with client.open(photo, timeout=15) as response, open(path, "wb") as f:
                    f.write(response.read(1024 * 1024))
                return path
            except OSError:
                return None
        with ThreadPoolExecutor(8) as pool:
            photos = [p for p in pool.map(fetch, enumerate(rows, 1)) if p]
        if not photos:
            return None
        sheet = "listings-" + uuid.uuid4().hex[:8] + ".jpg"
        subprocess.run(["montage", "-label", "%t", *photos, "-tile", "5x",
                        "-geometry", "280x280+4+4", sheet],
                       capture_output=True, timeout=60, check=True)
        return sheet


def heartbeat(client, fail=False):
    """Ping the optional dead-man switch URL only when a run finishes (or fails)."""
    url = os.environ.get("KEOYET_HEALTHCHECK_URL", "").strip()
    if not url:
        print("heartbeat skipped")
        return
    if not url.startswith("https://") or re.search(r"[\s\x00-\x1f\x7f]", url):
        raise ValueError()
    target = url.rstrip("/") + ("/fail" if fail else "")
    request = urllib.request.Request(target, data=b"", method="POST")
    with client.open(request, timeout=10) as response:
        print("heartbeat HTTP", response.status)


def run(data):
    client = urllib.request.build_opener(FixedOrigin)
    # Cloudflare refuses the default Python name.
    client.addheaders = [("User-Agent", "keoyet-research")]
    action = data["action"]
    if action == "heartbeat":
        heartbeat(client, bool(data.get("fail")))
        return
    if action == "register":
        print(json.dumps(registry.register(client, data), ensure_ascii=False))
        return
    if action == "makers":
        print(json.dumps(registry.makers(client, data), ensure_ascii=False))
        return
    if action == "search":
        found = find(client, data)
        if data["kind"] in ("pictures", "similar"):
            found = {"sheet": contact_sheet(client, found), "listings": found}
        print(json.dumps(found, ensure_ascii=False))
        return
    if action == "places":
        print(json.dumps(places.search(data["words"]), ensure_ascii=False))
        return
    if action == "match":
        print(json.dumps(registry.match(client, find, data, places.listings), ensure_ascii=False))
        return
    if action == "jobs":
        # Saved to a private file, because the keys must not reach the transcript.
        # The Claude environment adds the research token to this request.
        with client.open(ORIGIN + "/api/research", timeout=40) as response:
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
            content = response.read(26214401)
            if not 0 < len(content) <= 26214400:
                raise ValueError()
        name = data.get("name", "")
        suffix = re.sub(r"[^a-z0-9.]", "", os.path.splitext(name)[1].lower())
        with tempfile.NamedTemporaryFile(dir=".", suffix=suffix, delete=False) as f:
            f.write(content)
        print(json.dumps(readable(os.path.basename(f.name), name), ensure_ascii=False))
        return
    if action in ("registrations", "leads", "needs"):
        # Add register checks, new suppliers or item jobs to finished research. The environment adds the token.
        payload = json.dumps({k: data[k] for k in ("reference", "completed", action)},
                             ensure_ascii=False).encode()
        request = urllib.request.Request(ORIGIN + "/api/research", data=payload,
                                         headers={"Content-Type": "application/json"})
        with client.open(request, timeout=40) as response:
            print("HTTP", response.status)
        return
    if action == "book":
        # Remember suppliers from outside any request. The environment adds the token.
        payload = json.dumps({"book": data["book"]}, ensure_ascii=False).encode()
        request = urllib.request.Request(ORIGIN + "/api/research", data=payload,
                                         headers={"Content-Type": "application/json"})
        with client.open(request, timeout=40) as response:
            print("HTTP", response.status)
        return
    if action == "quote":
        # Save one supplier's reply and prices. The environment adds the token.
        quote = {k: data[k] for k in ("reference", "completed", "supplier", "reply",
                                      "declined", "offers") if k in data}
        files = []
        for path in data.get("files", []):
            with open(path, "rb") as f:
                files.append((os.path.basename(path), f.read()))
        # Photos and proof are named here and numbered in the request.
        for p in data.get("proofs", []):
            about = {k: p[k] for k in ("line", "model", "ask", "meets") if k in p}
            if "photo" in p:
                about["photo"] = len(files)
                stem = os.path.splitext(os.path.basename(p["photo"]))[0]
                files.append((stem + ".jpg", clean_photo(p["photo"], 200000)))
            if "unitPrice" in p:
                about["proof"] = {"unitPrice": p["unitPrice"]}
                if "proof" in p:
                    about["proof"]["file"] = len(files)
                    with open(p["proof"], "rb") as f:
                        files.append((os.path.basename(p["proof"]), f.read()))
            quote.setdefault("proofs", []).append({"said": p["said"], "about": about})
        # The same reply gets the same id, so running this again saves nothing.
        seed = json.dumps([quote, [hashlib.sha256(c).hexdigest() for _, c in files]], sort_keys=True)
        quote["id"] = str(uuid.uuid5(uuid.NAMESPACE_URL, seed))
        edge = uuid.uuid4().hex
        parts = [("quote", None, json.dumps(quote, ensure_ascii=False).encode())]
        parts += [("file", re.sub(r'[\r\n"\\\\]', "_", name), content) for name, content in files]
        payload = b"".join(
            f'--{edge}\r\nContent-Disposition: form-data; name="{field}"'.encode()
            + (f'; filename="{name}"'.encode() if name else b"") + b"\r\n\r\n" + content + b"\r\n"
            for field, name, content in parts) + f"--{edge}--\r\n".encode()
        request = urllib.request.Request(ORIGIN + "/api/quotes", data=payload, headers={
            "Content-Type": "multipart/form-data; boundary=" + edge})
        with client.open(request, timeout=90) as response:
            print("HTTP", response.status)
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
