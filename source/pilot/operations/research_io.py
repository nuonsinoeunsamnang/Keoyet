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

ORIGIN = "https://keoyet.nuonsinoeunsamnang.workers.dev"
# Shared mail services, where only the full address identifies a shop.
FREE_MAIL = {"gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "online.com.kh"}
GOOGLE = "https://mcp.serpapi.com/mcp"
REGISTER = "https://newapi-businessregistration.moc.gov.kh/front/public/search/"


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


def phones(text):
    """Local digits of each number, so 012 345 678 equals +855 12 345 678."""
    digits = (re.sub(r"\D", "", p) for p in re.split(r"[/,;|]", text))
    return {re.sub(r"^(?:00855|855|0)", "", d) for d in digits if len(d) >= 8}


def register(client, data):
    """Compare a shop's public contacts with the Ministry of Commerce register.

    Uses the service behind the ministry's own search page. It matches only the
    start of a name or number. Directors' details are never printed.
    """
    names = data["names"]
    if not 0 < len(names) <= 6:
        raise ValueError()
    shop_phones = phones(" / ".join(data.get("phones", [])))
    shop_emails = {e.strip().lower() for e in data.get("emails", [])}
    shop_emails |= {e.split("@")[-1] for e in shop_emails} - FREE_MAIL

    def read(path, body=None):
        request = urllib.request.Request(
            REGISTER + path, data=body and json.dumps(body).encode(),
            headers={"Content-Type": "application/json"})
        with client.open(request, timeout=25) as response:
            return json.loads(response.read(2 * 1024 * 1024))["data"]

    found, totals = {}, {}
    for name in names:
        if len(name.strip()) < 3:
            raise ValueError()
        # The service hangs unless every filter on the page is present.
        result = read("entity", {
            "txt_search": name.strip(), "company_type": "", "company_sub_type": "",
            "marjor_share_nationality": "", "status": "", "business_objective": "",
            "main_business_activity": "", "date_type": "registered_date",
            "start_date": "", "date_operator": "EQ", "end_date": "", "province": "",
            "page": 1, "limit": 12})
        totals[name] = result["pagination"]["total"]
        for company in result["companies"]:
            found[company["_id"]] = company
    companies = []
    for key in list(found)[:12]:
        c = read(key)
        contact = c.get("contact") or {}
        held = phones(" / ".join(str(contact.get(k) or "")
                                 for k in ("phone", "mobile_phone", "telephone")))
        email = str(contact.get("email") or "").strip().lower()
        a = c.get("address") or {}
        companies.append({
            "number": c["single_id"], "name": c["name_en"], "khmer": c["name_kh"],
            "status": c["status"], "registered": (c.get("reg_date") or "")[:10],
            "address": [a.get("house_number"), a.get("street_number"),
                        *((a.get(k) or {}).get("name_en")
                          for k in ("village", "district", "province"))],
            "url": "https://businessregistration.moc.gov.kh/en/view-instance/" + key,
            "same": [k for k, hit in (("phone", held & shop_phones),
                                      ("email", {email, email.split("@")[-1]} & (shop_emails - {""}))) if hit]})
    print(json.dumps({"totals": totals, "opened": len(companies),
                      "companies": companies}, ensure_ascii=False))


def search(client, data):
    """Search Google in Cambodia through SerpApi. One search uses one of 250 free a month.

    "words" finds pages, "pictures" finds product photos on shop pages, "shops" finds
    map listings, and "similar" finds listings that look like a public listing's photo.
    """
    kind, words = data["kind"], data.get("words", "").strip()
    if kind == "similar":
        # Only a photo already public on the web. Buyer files are never sent.
        photo = data["photo"]
        if not photo.startswith("https://") or photo.startswith(ORIGIN):
            raise ValueError()
        params = {"engine": "google_lens", "type": "visual_matches", "country": "kh", "url": photo}
        if words:
            params["q"] = words
    else:
        if not words:
            raise ValueError()
        params = {"words": {"engine": "google", "gl": "kh"},
                  "pictures": {"engine": "google_images", "gl": "kh"},
                  "shops": {"engine": "google_maps", "type": "search",
                            "ll": data.get("near", "@11.5564,104.9282,12z")}}[kind] | {"q": words}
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
    keep = ("title", "source", "link", "date", "snippet", "original", "phone", "address", "website")
    print(json.dumps([{k: r[k] for k in keep if r.get(k)} for r in rows[:20]], ensure_ascii=False))


def run(data):
    client = urllib.request.build_opener(FixedOrigin)
    # Cloudflare refuses the default Python name.
    client.addheaders = [("User-Agent", "keoyet-research")]
    action = data["action"]
    if action == "register":
        return register(client, data)
    if action == "search":
        return search(client, data)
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
    if action == "registrations":
        # Add register checks to finished research. The environment adds the token.
        payload = json.dumps({k: data[k] for k in ("reference", "completed", "registrations")},
                             ensure_ascii=False).encode()
        request = urllib.request.Request(ORIGIN + "/api/research", data=payload,
                                         headers={"Content-Type": "application/json"})
        with client.open(request, timeout=40) as response:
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
