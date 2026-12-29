"""Finds the registered company behind a shop on the Ministry of Commerce register."""
import difflib
import json
import re
import time
import urllib.parse
import urllib.request

# Shared mail services, where only the full address identifies a shop.
FREE_MAIL = {"gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "online.com.kh"}
REGISTER = "https://newapi-businessregistration.moc.gov.kh/front/public/search/"


def phones(text):
    """Local digits of each number, so 012 345 678 equals +855 12 345 678 and +855 012 345 678."""
    digits = (re.sub(r"\D", "", p) for p in re.split(r"[/,;|]", text))
    return {re.sub(r"^(?:(?:00)?8550?|0)", "", d) for d in digits if len(d) >= 8}


# Words that many companies share, so they never identify one.
COMMON = set("""co ltd limited company corporation corp inc plc group the and of
cambodia cambodian khmer kh phnom penh international trading services service shop store""".split())
TRADES = set("""bicycle bicycles bike bikes toy stainless steel sticker stickers printing
house products kitchen equipment factory hat""".split())
KHMER = {ord("០") + n: str(n) for n in range(10)} | dict.fromkeys(map(ord, "\u200b\u200c\u200d\ufeff"))
# The ministry's own address, filled in when a company gave none.
MINISTRY = "moc.gov.kh"


def words(text):
    return re.findall(r"[a-z0-9]+|[\u1780-\u17d3]+", str(text or "").translate(KHMER).lower())


def squeeze(text):
    return "".join(words(text))


def key(name):
    """The part of a name that tells it from others: "Kao Chou Long Bicycle Shop" is kaochoulong."""
    kept = [w for w in words(name) if w not in COMMON]
    short = "".join(w for w in kept if w not in TRADES)
    return short if len(short) >= 6 else "".join(kept)


def same_name(shop, company):
    a, b = key(shop), key(company)
    if min(len(a), len(b)) < 5:
        return bool(a) and a == b
    return a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() > .87


def street(text):
    """House numbers and street number, from "No. 116-118Eo, St. 182" or its Khmer form."""
    text = str(text or "").translate(KHMER).lower()
    # Google writes a named street's number in brackets: "Mao Tse Toung Blvd (245".
    road = re.search(r"(?:\b(?:street|str|st|road|rd)|ផ្លូវ(?:\s*ជាតិ)?(?:\s*លេខ)?)\W{0,3}(\d+)|\((\d+)\b", text)
    if not road:
        return set(), ""
    before = text[:road.start()]
    span = re.search(r"(\d+)[a-z]{0,2}\s*[-–]\s*(\d+)", before)
    houses = set(re.findall(r"\d+", before))
    if span and 0 < int(span[2]) - int(span[1]) <= 20:
        houses |= {str(n) for n in range(int(span[1]), int(span[2]) + 1)}
    return houses, road[1] or road[2]


def ask_register(client, path, body=None, wait=25):
    """The service behind the ministry's own search page."""
    request = urllib.request.Request(
        REGISTER + path, data=body and json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    with client.open(request, timeout=wait) as response:
        return json.loads(response.read(8 * 1024 * 1024))["data"]


def companies_named(client, name="", trade="", limit=30):
    """Companies whose name or number starts with "name", or that hold a business type."""
    # The service hangs unless every filter on the page is present.
    return ask_register(client, "entity", {
        "txt_search": name, "company_type": "", "company_sub_type": "",
        "marjor_share_nationality": "", "status": "", "business_objective": "",
        "main_business_activity": trade, "date_type": "registered_date",
        "start_date": "", "date_operator": "EQ", "end_date": "", "province": "",
        "page": 1, "limit": limit})


def same_shop(shop, title):
    """Stricter than same_name: Cam FireSafe is not FireSafe, but Decathlon Sen Sok is Decathlon."""
    a, b = key(shop), key(re.sub(r"^\s*contact\s", "", title, flags=re.I))
    return bool(a) and (a == b or len(a) >= 8 and b.startswith(a))


def domain(email):
    """The company part of an own mail domain: decathlon.com and decathlon.com.kh are one."""
    host = email.split("@")[-1]
    return "" if host in FREE_MAIL else host.split(".")[0]


def lot(c):
    """House numbers and street number on the register, where the street is often a bare number."""
    a = c.get("address") or {}
    house, road = (str(a.get(k) or "").translate(KHMER) for k in ("house_number", "street_number"))
    road = re.search(r"\d+", road)
    return set(re.findall(r"\d+", house)), road[0] if road else ""


def place(company):
    a = company.get("address") or {}
    return [a.get("house_number"), a.get("street_number"),
            *((a.get(k) or {}).get("name_en") for k in ("village", "commune", "district", "province"))]


def company(client, id):
    c = ask_register(client, id)
    contact = c.get("contact") or {}
    email = str(contact.get("email") or "").strip().lower()
    return {
        "number": c["single_id"], "name": c["name_en"], "khmer": c["name_kh"],
        "status": c["status"], "registered": (c.get("reg_date") or "")[:10],
        "address": place(c), "lot": lot(c),
        "url": "https://businessregistration.moc.gov.kh/en/view-instance/" + id,
        "directors": sorted({" ".join(d.get(k) or "" for k in (
            "last_name_en", "first_name_en", "last_name_kh", "first_name_kh")).strip()
            for d in c.get("directors") or []}),
        "phones": phones(" / ".join(str(contact.get(k) or "")
                                    for k in ("phone", "mobile_phone", "telephone"))),
        "email": "" if email.endswith(MINISTRY) else email}


def owners_in(directors, text):
    """Which directors a text names, in either script and either name order."""
    text = squeeze(text)
    found = []
    for person in directors:
        latin = [w for w in words(person) if w.isascii()]
        khmer = "".join(w for w in words(person) if not w.isascii())
        spellings = {"".join(latin), "".join(latin[1:] + latin[:1]), khmer}
        if any(len(s) >= 6 and s in text for s in spellings):
            found.append(person)
    return found


def named_after(shop, person):
    """A shop that carries its owner's name proves the name once, not twice."""
    name = "".join(w for w in words(person) if w.isascii())
    return any(len(key(n)) >= 5 and (key(n) in name or name in key(n)) for n in shop["names"])


# A phone, email or address belongs to few companies. A name alone proves little.
POINTS = {"phone": 2, "email": 2, "address": 2, "number": 2, "owner": 2, "name": 1}
ENOUGH = 3


def proven(same):
    """Accountants register clients with their own phone and email, so those two alone never confirm."""
    return sum(same.values()) >= ENOUGH and bool(set(same) - {"phone", "email"})


def weigh(shop, c, results):
    """Which facts the shop and the company share, and where each was seen."""
    same, seen = {}, {}
    if c["phones"] & shop["phones"]:
        same["phone"] = 2
    if c["email"] and (c["email"] in shop["emails"]
                       or domain(c["email"]) in {domain(e) for e in shop["emails"]} - {""}):
        same["email"] = 2
    houses, road = c["lot"]
    for text in shop["addresses"]:
        there, way = street(text)
        if road and road == way and houses & there:
            same["address"] = 2
    if re.search(r"(?<!\d)" + c["number"] + r"(?!\d)", shop["text"].translate(KHMER)):
        same["number"] = 2
    if any(same_name(n, c["name"]) or same_name(n, c["khmer"]) for n in shop["names"]) or (
            len(key(c["name"])) >= 6 and key(c["name"]) in squeeze(shop["text"])):
        same["name"] = 1
    owners = set(owners_in(c["directors"], shop["text"]))
    for r in results:
        text = " ".join(str(r.get(k) or "") for k in ("title", "source", "link", "snippet"))
        if not any(key(n) in squeeze(urllib.parse.unquote(text)) for n in shop["names"] if len(key(n)) >= 4):
            continue
        here = owners_in(c["directors"], urllib.parse.unquote(text))
        if here:
            owners |= set(here)
            seen.setdefault("owner", r["link"])
        if len(key(c["name"])) >= 5 and key(c["name"]) in squeeze(text) and "name" not in same:
            same["name"] = 1
            seen["name"] = r["link"]
    owners = {o for o in owners if not named_after(shop, o)}
    if owners:
        # Many people share a name, so one director is a hint and two are evidence.
        same["owner"] = 2 if len(owners) > 1 else 1
    return same, seen


# Page hosts that say nothing about who owns the shop.
SHARED = re.compile(r"facebook|google|instagram|tiktok|t\.me|contact\.page|b12sites")
CLEAR = (OSError, ValueError, KeyError)


def said(result):
    return urllib.parse.unquote(" ".join(str(result.get(k) or "") for k in ("title", "snippet", "link")))


def lookups(shop, mentions, text):
    """What to type into the register: the shop's names, then companies its pages mention."""
    names = re.findall(r"(?<!\d)\d{8,10}(?!\d)", shop["text"])[:2]
    for n in shop["names"] + mentions:
        plain = re.sub(r"\(.*?\)", " ", n)
        plain = re.split(r"\s*(?:,|\bCo\b\.?|\bLtd\b)", plain)[0].strip()
        names += [plain, " ".join(plain.split()[:2]), *plain.split()[:1]]
        # "MC Services (Mony Choderos Services)" gives its legal name in brackets.
        names += [m.strip() for m in re.findall(r"\(([^()]+)\)", n)]
    for pattern in (
            r"((?:[A-Z0-9][\w.&'’-]*\s+){1,6}?(?:\([A-Z]\w+\)\s*)?)(?:Co\b|Ltd|LTD|CO\b|Company Limited)",
            r"ក្រុមហ៊ុន\s*([\u1780-\u17d3 ]{4,40})",
            r"\(([A-Z][\w&.'-]+(?: [A-Z][\w&.'-]+){1,4})\)"):
        names += [m.strip() for m in re.findall(pattern, text)]
    return [n for n in dict.fromkeys(names) if len(n) >= 3 and set(words(n)) - COMMON - TRADES][:12]


def match(client, find, data, listings=lambda shop: []):
    """Find the company behind a shop and count the evidence, with no one opening a page.

    Input is what the shop shows in public: "names", and any "phones", "emails",
    "addresses", "trades" (register business type codes), "text" read from its pages and
    "mentions", other company names seen there. Those are looked up, not trusted.
    """
    began = time.monotonic()
    name = data["names"][0]
    shop = {"names": data["names"][:6], "text": data.get("text", "")[:40000],
            "phones": phones(" / ".join(data.get("phones", []))),
            "emails": {e.strip().lower() for e in data.get("emails", [])},
            "addresses": list(data.get("addresses", []))}
    gaps, results, listed, opened, searches = [], [], {}, {}, []

    def google(kind, text):
        searches.append(kind)
        try:
            return find(client, {"kind": kind, "words": text})
        except CLEAR:
            gaps.append(kind + " search failed")
            return []

    def look(**args):
        try:
            return companies_named(client, **args)["companies"]
        except CLEAR:
            gaps.append("register did not answer for " + (args.get("name") or args["trade"]))
            return []

    def neighbour(c):
        houses, road = lot(c)
        return bool(road) and any(road == way and houses & there
                                  for there, way in map(street, shop["addresses"]))

    def likeness(c):
        full = key(c["name_en"])
        return 2 * neighbour(c) + max(1 if full.startswith(key(n)) else difflib.SequenceMatcher(
            None, key(n), full).ratio() for n in shop["names"])

    def add(listing):
        """Take the contacts from the shop's own map listing."""
        shop["phones"] |= phones(listing.get("phone", ""))
        shop["emails"] |= {e for e in listing.get("email", "").lower().split(" / ") if e}
        shop["addresses"].append(listing.get("address", ""))
        site = urllib.parse.urlsplit(listing.get("website", "")).hostname or ""
        if not SHARED.search(site):
            shop["emails"].add(site.removeprefix("www."))

    def rank():
        """Look up what the pages so far suggest, and weigh every company opened."""
        # Contacts count only from the shop's own pages and listings. Any page that
        # mentions the shop may suggest a company to look up.
        own = " \n".join([shop["text"]] + [said(r) for r in results if same_shop(name, str(r.get("title")))])
        near = " \n".join([shop["text"]] + [said(r) for r in results if key(name) in squeeze(said(r))])
        shop["phones"] |= phones(" / ".join(re.findall(r"(?:\+?855|\b0)[\d ().-]{7,14}\d", own)))
        shop["emails"] |= set(re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", own.lower()))
        shop["addresses"] = list(dict.fromkeys(shop["addresses"] + own.split("\n")))
        for n in lookups(shop, data.get("mentions", [])[:6], near):
            if n not in tried:
                tried.add(n)
                listed.update((c["_id"], c) for c in look(name=n))
        # A parent company often shares only the shop's address and trade.
        if any(road for _, road in map(street, shop["addresses"])):
            for t in set(data.get("trades", [])[:3]) - set(traded):
                traded[t] = look(trade=t, limit=100)
        listed.update((c["_id"], c) for row in traded.values() for c in row if neighbour(c))
        for id in sorted(listed, key=lambda i: -likeness(listed[i]))[:12]:
            if id not in opened:
                try:
                    opened[id] = company(client, id)
                except CLEAR:
                    gaps.append("register entry did not open")
        rows = [(sum(same.values()), likeness(listed[id]), same, seen, c) for id, c in opened.items()
                for same, seen in [weigh(shop, c, results)]]
        return sorted((r for r in rows if r[0]), key=lambda r: (-r[0], -r[1]))

    def settled(rows):
        return bool(rows) and proven(rows[0][2]) and rows[0][4]["status"] == "APPROVED" and not (
            len(rows) > 1 and rows[1][0] == rows[0][0])

    # Searches are few, so each one runs only while there is still a doubt.
    tried, traded = set(), {}
    rows = rank()
    if not settled(rows):
        try:
            listed_as = listings(shop)
        except CLEAR:
            listed_as = []
            gaps.append("the free list of places did not open")
        for r in listed_as:
            add(r)
            shop["names"].append(r["title"])
        if listed_as:
            rows = rank()
    if not settled(rows):
        for r in google("shops", name):
            if same_shop(name, r.get("title", "")):
                add(r)
        rows = rank()
    if not settled(rows):
        results += google("words", name + " Cambodia company")
        rows = rank()
    if not rows:
        # The name leads nowhere, so ask who is behind it.
        results += google("words", name + ' Cambodia operated by "Co., Ltd"')
        rows = rank()
    for _, _, same, _, c in rows[:2]:
        if not settled(rows) and not proven(same) and c["directors"]:
            people = [" ".join(w for w in p.split() if not w.isascii()) or p for p in c["directors"][:2]]
            results += google("words", " ".join([name, *people]))
            rows = rank()
    report = {"status": "not found", "points": 0, "needed": ENOUGH, "searches": len(searches),
              "seconds": round(time.monotonic() - began), "gaps": gaps}
    if rows:
        points, _, same, seen, c = rows[0]
        rivals = [r[4]["name"] for r in rows[1:] if r[0] == points]
        # A page that merely mentions both names is a lead to read, not a likely match.
        lead = set(same) == {"name"} and "name" in seen
        report |= {"status": "confirmed" if settled(rows) else "not found" if lead else "likely", "points": points, "same": same,
                   "seen": seen, "rivals": rivals[:3]}
        report |= {k: c[k] for k in ("number", "name", "khmer", "url")}
    return report


def register(client, data):
    """Compare a shop's public contacts with the Ministry of Commerce register.

    It matches only the start of a name or number. Directors' names are printed to
    compare with the people the shop itself names in public; nothing else about them is.
    """
    names = data["names"]
    if not 0 < len(names) <= 6:
        raise ValueError()
    shop_phones = phones(" / ".join(data.get("phones", [])))
    shop_emails = {e.strip().lower() for e in data.get("emails", [])}
    shop_emails |= {e.split("@")[-1] for e in shop_emails} - FREE_MAIL
    found, totals = {}, {}
    for name in names:
        if len(name.strip()) < 3:
            raise ValueError()
        result = companies_named(client, name.strip())
        totals[name] = result["pagination"]["total"]
        for c in result["companies"]:
            found[c["_id"]] = c
    companies = []
    for id in list(found)[:30]:
        c = company(client, id)
        held, email = c.pop("phones"), c.pop("email")
        c.pop("lot")
        c["same"] = [k for k, hit in (("phone", held & shop_phones),
                                      ("email", {email, email.split("@")[-1]} & (shop_emails - {""}))) if hit]
        companies.append(c)
    return {"totals": totals, "opened": len(companies), "companies": companies}


def makers(client, data):
    """Registered companies in a trade whose name holds one of the words, with the phone they registered."""
    trades, wanted = data["trades"], [w.strip().lower() for w in data["words"]]
    if not 0 < len(trades) <= 4 or not 0 < len(wanted) <= 12 or min(map(len, wanted)) < 3:
        raise ValueError()
    found = {}
    for trade in trades:
        if not re.fullmatch(r"\d{5}", trade):
            raise ValueError()
        for c in companies_named(client, trade=trade, limit=400)["companies"]:
            name = f"{c.get('name_en')} {c.get('name_kh')}".lower()
            if c.get("status") == "APPROVED" and any(w in name for w in wanted):
                found[c["_id"]] = c
    companies = []
    for id in list(found)[:15]:
        c = company(client, id)
        companies.append({k: c[k] for k in ("number", "name", "khmer", "registered", "address", "url")}
                         | {"phones": sorted("0" + p for p in c["phones"])})
    return {"total": len(found), "opened": len(companies), "companies": companies}
