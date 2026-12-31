"""A free list of Cambodian business pages from Overture Maps, searched before Google.

Run this file to download the newest release (about 30 seconds, needs pyarrow, fsspec, aiohttp).
The list holds contacts, so it stays in the project's shared folder, never in this public repository.
"""
import csv
import gzip
import os
import re

import registry

FILE = os.environ.get(
    "KEOYET_PLACES_FILE",
    "/mnt/project-files/supplier-data/cambodia-places.csv.gz",
)
FIELDS = ("title", "category", "address", "phone", "email", "website", "link", "confidence")
BUCKET = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"


def rows():
    with gzip.open(FILE, "rt", encoding="utf-8", newline="") as f:
        yield from csv.DictReader(f)


def spelling(text):
    """One spelling for Khmer words that shops type in several ways, such as អ៊ីណុក and អុីណុក."""
    text = re.sub("[\u200b-\u200d]", "", text.lower()).replace("\u17d2\u178a", "\u17d2\u178f")
    text = re.sub("\u1798\u17d2(?=[\u1780-\u17a2])", "\u17c6", text)  # សម្អាត and សំអាត
    return re.sub("[\u17bb\u17c9\u17ca]*([\u17b7-\u17ba])[\u17bb\u17c9\u17ca]*", r"\1", text)


def search(words):
    """Shops whose name or category holds any of the words, likeliest to exist first."""
    words = [spelling(w.strip()) for w in words if len(w.strip()) >= 3]
    if not words:
        raise ValueError()
    found = {}
    for r in rows():
        text = spelling(r["title"] + " " + r["category"].replace("_", " "))
        if any(w in text for w in words):
            # The same shop is often listed twice.
            old = found.setdefault(r["phone"] or r["link"] or r["title"], r)
            if float(r["confidence"]) > float(old["confidence"]):
                found[r["phone"] or r["link"] or r["title"]] = r
    best = sorted(found.values(), key=lambda r: -float(r["confidence"]))
    return {"total": len(best), "shops": [{k: v for k, v in r.items() if v} for r in best[:40]]}


def listings(shop):
    """The shop's own listings. Many shops share a name, so a doubtful one is left out."""
    names = [registry.key(n) for n in shop["names"] if registry.key(n)]
    known = [registry.street(a) for a in shop["addresses"]]

    def contact(r):
        houses, road = registry.street(r["address"])
        return (registry.phones(r["phone"]) & shop["phones"] or set(r["email"].split(" / ")) & shop["emails"]
                or any(road and road == way and houses & there for there, way in known))

    alike = [r for r in rows() if registry.key(r["title"]).startswith(tuple(names))]
    if shop["phones"] or shop["emails"] or any(road for _, road in known):
        return [r for r in alike if contact(r)]
    same = [r for r in alike if any(registry.same_shop(n, r["title"]) for n in shop["names"])]
    return same if len({r["phone"] for r in same}) == 1 else []


def download():
    from concurrent.futures import ThreadPoolExecutor
    import urllib.request

    import fsspec
    import pyarrow.parquet as parquet

    def listing(query):
        with urllib.request.urlopen(BUCKET + "?list-type=2&" + query, timeout=30) as response:
            return response.read().decode()

    newest = max(re.findall(r"<Prefix>(release/\d[^<]+/)</Prefix>", listing("prefix=release/&delimiter=/")))
    files = re.findall(r"<Key>([^<]+\.parquet)</Key>", listing("prefix=" + newest + "theme=places/"))
    web = fsspec.filesystem("http")
    west, east, south, north = 102.3, 107.7, 9.9, 14.7

    def read(name):
        """Only the parts of the world file that touch Cambodia are downloaded."""
        found = []
        with web.open(BUCKET + name, block_size=4 * 2 ** 20) as f:
            table = parquet.ParquetFile(f)
            at = {table.metadata.schema.column(i).path: i for i in range(table.metadata.num_columns)}
            for part in range(table.num_row_groups):
                x, y = (table.metadata.row_group(part).column(at["bbox." + k]).statistics for k in ("xmin", "ymin"))
                if x.min <= east and x.max >= west and y.min <= north and y.max >= south:
                    found += table.read_row_group(part, columns=[
                        "names", "basic_category", "addresses", "phones", "emails",
                        "websites", "socials", "confidence"]).to_pylist()
        return [r for r in found if r["addresses"] and r["addresses"][0]["country"] == "KH"]

    with ThreadPoolExecutor(4) as pool:
        shops = [r for part in pool.map(read, files) for r in part]
    if len(shops) < 50000:
        raise SystemExit(f"Only {len(shops)} places in {newest}: kept the old list")
    with gzip.open(FILE + ".new", "wt", encoding="utf-8", newline="") as f:
        out = csv.writer(f)
        out.writerow(FIELDS)
        for r in shops:
            many = (" / ".join(r[k] or []) for k in ("phones", "emails"))
            out.writerow([" ".join((r["names"]["primary"] or "").split()), r["basic_category"] or "",
                          " ".join((r["addresses"][0]["freeform"] or "").split()), *many,
                          (r["websites"] or [""])[0], (r["socials"] or [""])[0], round(r["confidence"] or 0, 2)])
    os.replace(FILE + ".new", FILE)
    print(newest, len(shops), "places")


if __name__ == "__main__":
    download()
