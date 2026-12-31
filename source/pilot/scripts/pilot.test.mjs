import { test } from "node:test";
import assert from "node:assert/strict";
import { access, hasToken } from "../lib/operator.ts";
import { correctionFor, current, entry, supplierKey } from "../lib/pilot.ts";
const owner = "owner@example.test",
  url = "https://example.test",
  headers = {
    "x-keoyet-verified-email": owner,
  };
test("owner access fails closed and rejects external writes", () => {
  assert.equal(access(new Request(url), owner), 401);
  assert.equal(access(new Request(url, { headers })), 403);
  assert.equal(
    access(new Request(url, { headers }), "another@example.test"),
    403,
  );
  assert.equal(access(new Request(url, { headers }), owner), 200);
  const submit = (origin) =>
    new Request(url, {
      method: "POST",
      headers: { ...headers, origin, "content-type": "application/json" },
    });
  assert.equal(access(submit("https://elsewhere.test"), owner), 403);
  assert.equal(access(submit(url), owner), 200);
});
test("one latest offer per supplier, total and manual checks required", () => {
  const e = {
    supplier: "A",
    total: "5200",
    stage: "Payment conflict",
    note: "Deposit",
    next: "",
    verified: false,
  };
  assert.ok(entry.safeParse(e).success);
  const next = { ...e, stage: "For review" };
  assert.ok(!entry.safeParse(next).success);
  assert.ok(!entry.safeParse({ ...next, verified: true, total: "" }).success);
  assert.ok(entry.safeParse({ ...next, verified: true }).success);
  assert.equal(
    current([{ entry: next }, { entry: { ...e, supplier: "a" } }]).length,
    1,
  );
});

import {
  draftInquiry,
  registrationText,
  report,
  summary,
} from "../lib/research.ts";
test("one inquiry covers two lines without buyer data or a supposed quote", () => {
  const item = {
    name: "Paper",
    quantity: 12,
    unit: "boxes",
    specs: "A4",
    evidence: "Page 1",
    terms: ["paper"],
  };
  const match = {
    line: 1,
    url: "https://shop.example.test/product",
    listing: "Advertised",
    check: "Can you supply all units?",
  };
  const lead = {
    supplier: "Test shop",
    telegram: null,
    email: null,
    matches: [match, { ...match, line: 2 }],
  };
  const data = {
    items: [item, { ...item, name: "Pens" }],
    leads: [lead],
    questions: [],
  };
  assert.ok(report.safeParse(data).success);
  const text = draftInquiry(lead, data.items);
  assert.ok(text.includes("Paper") && text.includes("Pens"));
  assert.ok(!text.includes("Advertised"));
  // The question to check stays on the desk, out of a short first message.
  assert.doesNotMatch(text, /Can you supply|VAT|deliver|regist/i);
  assert.ok(!report.safeParse({ ...data, items: [item] }).success);
  assert.ok(
    !report.safeParse({
      ...data,
      leads: [lead, { ...lead, supplier: "TEST SHOP" }],
    }).success,
  );
  assert.ok(
    !report.safeParse({
      ...data,
      leads: [{ ...lead, matches: [{ ...match, url: "javascript:alert(1)" }] }],
    }).success,
  );
});

test("a registration needs a company, and confirmed needs matching evidence", () => {
  const company = {
    number: "00012345",
    name: "TEST CO., LTD.",
    url: "https://register.example.test/entry",
    checkedOn: "2026-12-24",
  };
  const valid = (registration) =>
    report.safeParse({
      items: [
        {
          name: "Pens",
          quantity: 1,
          unit: "box",
          specs: "Blue",
          evidence: "Page 1",
          terms: ["pens"],
        },
      ],
      leads: [
        {
          supplier: "Test shop",
          telegram: null,
          email: null,
          registration,
          matches: [
            {
              line: 1,
              url: "https://shop.example.test/",
              listing: "Pens",
              check: "In stock?",
            },
          ],
        },
      ],
      questions: [],
    }).success;
  const confirmed = { ...company, status: "confirmed", basis: ["phone"] };
  const likely = { ...company, status: "likely", basis: [] };
  const missing = {
    status: "not found",
    basis: [],
    checkedOn: company.checkedOn,
  };
  for (const ok of [undefined, confirmed, likely, missing])
    assert.ok(valid(ok));
  for (const bad of [
    { ...confirmed, basis: [] },
    { ...confirmed, number: undefined },
    { ...likely, basis: ["phone"] },
    { ...missing, number: company.number },
  ])
    assert.ok(!valid(bad));
  assert.equal(registrationText(confirmed), "Registered as TEST CO., LTD. · Same phone");
  const owner = { ...confirmed, basis: ["address", "owner"] };
  assert.ok(valid(owner));
  assert.equal(
    registrationText(owner),
    "Registered as TEST CO., LTD. · Same address, owner",
  );
  assert.match(registrationText(likely), /^TEST CO.*confirm$/);
  assert.match(registrationText(missing), /certificate/);
});

test("bilingual inquiries keep quantity, model and seller question separate from internal notes", () => {
  const item = {
    name: "Fan F3",
    unit: "units",
    quantity: 7,
    specs: "Blue",
    terms: ["Fan", "កង្ហារ"],
    evidence: "private page",
    khmer: { name: "កង្ហារ F3", unit: "គ្រឿង", specs: "ពណ៌ខៀវ" },
  };
  const match = {
    line: 1,
    url: "https://shop.example.test/",
    listing: "internal",
    check: "In stock?",
    checkKm: "មានក្នុងស្តុកទេ?",
  };
  const lead = { supplier: "A", telegram: null, email: null, matches: [match] };
  const data = { version: 2, items: [item], leads: [lead], questions: [] };
  assert.ok(report.safeParse(data).success);
  assert.ok(
    !report.safeParse({ ...data, items: [{ ...item, khmer: undefined }] })
      .success,
  );
  const km = draftInquiry(lead, [item], "km");
  assert.match(km, /កង្ហារ F3៖ 7 គ្រឿង/);
  assert.match(km, /ពណ៌ខៀវ/);
  assert.match(km, /តម្លៃប៉ុន្មាន/);
  assert.doesNotMatch(km, /internal|private|In stock/);
  assert.match(draftInquiry(lead, [item], "en"), /Fan F3: 7 units/);
  for (const photo of [
    { line: 1, label: "Fan", data: "data:image/svg+xml;base64,PHN2Zz4=" },
    { line: 1, label: "Fan", data: "https://example.test/tracker.jpg" },
    {
      line: 2,
      label: "Fan",
      data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    },
  ])
    assert.equal(report.safeParse({ ...data, photos: [photo] }).success, false);
});

test("one product for three places is one line with a total and a split", () => {
  const table = (place, khmer, quantity) => ({
    name: "Table, " + place,
    quantity,
    unit: "units",
    specs: "Steel, 1 m x 2 m. Price delivery to " + place + " separately.",
    khmer: { name: "តុ, " + khmer, unit: "គ្រឿង", specs: "អ៊ីណុក។" },
  });
  const items = [
    table("Takeo", "តាកែវ", 5),
    table("Kampot", "កំពត", 3),
    table("Pursat", "ពោធិ៍សាត់", 4),
  ];
  const lead = {
    supplier: "Shop",
    matches: items.map((_, n) => ({
      line: n + 1,
      check: "Do you make tables?",
    })),
  };
  const places = "takeo, Kampot and Pursat";
  const en = draftInquiry(lead, items, "en", { places });
  assert.match(en, /• Table: 12 units\nSteel, 1 m x 2 m\.\n/);
  const km = draftInquiry(lead, items, "km", { places });
  assert.match(km, /• តុ៖ 12 គ្រឿង\nអ៊ីណុក។\n/);
  assert.deepEqual(
    goods(items, "km", places)[0].places.map((p) => p.name + " " + p.quantity),
    ["តាកែវ 5", "កំពត 3", "ពោធិ៍សាត់ 4"],
  );
  // Colours, different specifications and unknown places are not combined.
  assert.equal(goods(items, "en").length, 3);
  const other = { ...items[1], specs: "Wood." };
  assert.equal(goods([items[0], other, items[2]], "en", places).length, 2);
  assert.equal(
    goods([items[0], { ...items[1], quantity: null }], "en", places)[0]
      .quantity,
    null,
  );
  assert.equal(goods([items[0]], "en", places)[0].name, "Table, Takeo");
});

import { goods, rankedLeads } from "../lib/research.ts";
test("shop-type leads remain distinct and rank below direct evidence for each line", () => {
  const shop = {
    supplier: "installer",
    matches: [
      { line: 1, basis: "shop" },
      { line: 2, basis: "model" },
    ],
  };
  const model = { supplier: "dealer", matches: [{ line: 1, basis: "model" }] };
  assert.deepEqual(rankedLeads([shop, model], 1), [model, shop]);
  assert.deepEqual(rankedLeads([shop, model], 2), [shop]);
});
import { catalog } from "../lib/catalog.ts";
test("supplier history keeps quantities, currencies, listing sources and verified offers separate", () => {
  const r = {
    reference: "A",
    description: "Paper",
    checkedAt: "2026-01-02T00:00:00Z",
    research: {
      items: [
        {
          name: "Paper",
          unit: "ream",
          quantity: 20,
          terms: ["ក្រដាស"],
          categories: ["Office shop"],
        },
      ],
      leads: [
        {
          supplier: "Paper Shop",
          matches: [
            {
              line: 1,
              listing: "Public ad",
              url: "https://example.test/",
              check: "Stock?",
            },
          ],
        },
      ],
    },
  };
  const q = {
    reference: "A",
    created: "2026-01-03T00:00:00Z",
    entry: {
      supplier: "Paper Shop",
      stage: "For review",
      verified: true,
      total: "100",
      note: "Written offer",
      next: "",
    },
  };
  const price = {
    kind: "Paid",
    currency: "KHR",
    unitPrice: 17500,
    date: "2026-01-04",
    quantity: 15,
    unit: "ream",
    item: "Paper",
    specs: "A4",
    terms: "Delivered",
  };
  const paid = {
    reference: "A",
    created: "2026-01-05T00:00:00Z",
    entry: {
      supplier: "paper shop",
      stage: "Price record",
      total: "",
      note: "Receipt",
      next: "",
      verified: false,
      price,
    },
  };
  assert.ok(entry.safeParse(paid.entry).success);
  assert.ok(
    !entry.safeParse({ ...paid.entry, price: { ...price, quantity: 0 } })
      .success,
  );
  assert.ok(
    !entry.safeParse({
      ...paid.entry,
      stage: "For review",
      verified: true,
      total: "1",
    }).success,
  );
  const history = [paid, q];
  for (const term of ["paper shop", "paper"]) {
    const groups = catalog([r], history, term);
    assert.equal(groups.length, 1);
    assert.deepEqual(
      groups[0].map((x) => [x.kind, x.perUnit]),
      [
        ["Paid", 17500],
        ["Reviewed quote", 5],
        ["Public listing", undefined],
      ],
    );
    assert.equal(groups[0][0].currency, "KHR");
  }
  assert.equal(catalog([r], history, "ក្រដាស").length, 1);
  assert.equal(catalog([r], history, "office shop")[0].length, 1);
  const multi = {
    ...r,
    research: {
      ...r.research,
      items: [...r.research.items, ...r.research.items],
    },
  };
  assert.equal(catalog([multi], [q])[0][0].perUnit, undefined);
  assert.equal(
    catalog([{ ...r, description: "TEST ONLY" }], history).length,
    0,
  );
});
test("supplier name lookup does not match isolated letters in other fields", () => {
  const r = { reference: "A", description: "normal" };
  const updates = ["Supplier C", "Supplier D"].map((supplier) => ({
    reference: "A",
    entry: { supplier, stage: "Lead", note: "Check delivery" },
    created: "2026-01-01",
  }));
  assert.deepEqual(
    catalog([r], updates, "supplier c").map((rows) => rows[0].supplier),
    ["Supplier C"],
  );
});

import { compose, phoneNumber } from "../lib/outreach.ts";
import { benchmarks } from "../lib/catalog.ts";
import { synthesize } from "../lib/voice.ts";

test("compose preserves edits, Khmer Unicode and a single intended recipient", () => {
  const contact = {
    email: "hello+orders@example.test",
    telegram: "@test_shop",
  };
  const text = "សួស្តី & ? # 40\nBcc: example@test.invalid";
  const mail = new URL(compose("Email", contact, text, "km").url);
  assert.equal(mail.pathname, contact.email);
  assert.deepEqual([...mail.searchParams.keys()], ["subject", "body"]);
  assert.equal(mail.searchParams.get("body"), text.replace("\n", "\r\n"));
  const telegram = new URL(compose("Telegram", contact, text).url);
  assert.equal(telegram.pathname, "/test_shop");
  assert.equal(telegram.searchParams.get("text"), text);
  assert.equal(compose("Telegram", { telegram: "@test?x=bad" }), null);
  assert.equal(compose("Email", { email: "hi@example.test?bcc=x" }), null);
  assert.equal(compose("Email", {}), null);
  const long = compose("Telegram", contact, "ក".repeat(4100));
  assert.ok(long.copyFirst);
  assert.equal(long.url, "https://t.me/test_shop");
});
test("a price request reads the way a shop talks", () => {
  const item = {
    name: "Heavy duty gloves",
    quantity: 436,
    unit: "units (EA)",
    specs: "Heavy duty gloves.",
    khmer: { name: "ស្រោមដៃធុនធ្ងន់", unit: "ឯកតា (EA)", specs: "ស្រោមដៃធុនធ្ងន់។" },
    evidence: "p. 1",
    terms: ["gloves"],
  };
  const lead = {
    supplier: "A",
    telegram: null,
    email: null,
    matches: [
      { line: 1, url: "https://example.org/", listing: "x", check: "" },
    ],
  };
  assert.equal(summary(item), "Heavy duty gloves: 436 units");
  assert.match(
    draftInquiry(lead, [item], "en", { pictures: true }),
    /gloves: 436 units \(price per pair\)\nThe photo only shows the shape/,
  );
  assert.match(draftInquiry(lead, [item], "km"), /436 គ្រឿង \(តម្លៃក្នុងមួយគូ\)/);
  assert.doesNotMatch(
    draftInquiry(lead, [{ ...item, unit: "pairs" }], "en"),
    /per pair/,
  );
});
test("a phone number alone is enough to call or open Telegram", () => {
  for (const typed of [
    "012 345 678",
    "+855 12-345-678",
    "85512345678",
    "0085512345678",
  ])
    assert.equal(phoneNumber(typed), "+85512345678");
  for (const typed of ["", "12", "+66 81 234 5678", "012 345 678 ext 9"])
    assert.equal(phoneNumber(typed), null);
  const phone = phoneNumber("012 345 678");
  assert.equal(compose("Phone", { phone }).url, "tel:+85512345678");
  assert.equal(
    compose("Telegram", { phone }, "សួស្តី").url,
    "https://t.me/+85512345678?text=" + encodeURIComponent("សួស្តី"),
  );
  // A username is surer than a number, and an office line has no Telegram.
  assert.match(
    compose("Telegram", { phone, telegram: "@shop_one" }).url,
    /shop_one$/,
  );
  assert.equal(
    compose("Telegram", { phone: phoneNumber("023 214 178") }),
    null,
  );
  assert.equal(compose("Phone", { phone: "+855;x" }), null);
});
test("outbound confirmations never supersede a supplier offer", () => {
  const outbound = {
    stage: "Outreach",
    supplier: "Shop",
    sent: { channel: "Telegram", language: "km" },
    note: "sent",
    verified: false,
    total: "",
    next: "",
  };
  assert.ok(entry.safeParse(outbound).success);
  assert.ok(!entry.safeParse({ ...outbound, sent: undefined }).success);
  assert.ok(!entry.safeParse({ ...outbound, stage: "Lead" }).success);
  const offer = {
    entry: {
      supplier: "Shop",
      stage: "For review",
      verified: true,
      total: "200",
    },
  };
  assert.deepEqual(current([{ entry: outbound }, offer]), [offer]);
});
test("benchmarks need three suppliers and keep receipts separate from quotes", () => {
  const now = Date.parse("2026-06-01T03:00:00Z");
  const sample = {
    supplier: "Shop",
    kind: "Quoted",
    checked: true,
    item: "Paper",
    quantity: 20,
    unit: "ream",
    currency: "USD",
    market: "Siem Reap",
    terms: "COD",
    specs: "A4 80 gsm",
    perUnit: 5,
    date: "2026-05-31",
    logged: "2026-06-01T01:00Z",
  };
  const other = { ...sample, supplier: "Other", perUnit: 7 };
  const rows = [
    sample,
    other,
    { ...sample, supplier: " shop ", date: "2026-05-29", perUnit: 399 },
    { ...sample, perUnit: 100, logged: "2026-05-31T22:00Z" },
    { ...sample, supplier: "Missing", checked: false },
    { ...sample, supplier: "Listing", kind: "Advertised" },
    { ...sample, supplier: "Old", date: "2026-03-03" },
    { ...sample, supplier: "Later", date: "2026-06-02" },
    { ...sample, supplier: "Unknown", terms: "unknown" },
  ];
  assert.equal(benchmarks(rows, now).length, 1);
  assert.equal(benchmarks(rows, now)[0].median, null);
  const third = { ...sample, supplier: "Third", perUnit: 6 };
  for (const change of [
    { kind: "Paid" },
    { unit: "box" },
    { currency: "KHR" },
    { quantity: 40 },
    { market: "Phnom Penh" },
    { terms: "prepaid" },
    { specs: "A5" },
    { item: "Card" },
  ]) {
    const results = benchmarks([...rows, { ...third, ...change }], now);
    assert.equal(results.length, 2);
    assert.ok(results.every((r) => r.median === null));
  }
  assert.equal(benchmarks([...rows, third], now)[0].median, 6);
  assert.equal(
    benchmarks(
      [...rows, third, { ...third, supplier: "Fourth", perUnit: 9 }],
      now,
    )[0].median,
    6.5,
  );
});
test("speech fails closed, escapes SSML, chooses an explicit voice and streams without storage", async () => {
  const settings = {
    AZURE_SPEECH_KEY: "synthetic",
    AZURE_SPEECH_REGION: "eastus",
  };
  const data = { text: "សួស្តី & <audio src='bad'/>", lang: "km" };
  assert.equal((await synthesize(data, {})).status, 503);
  assert.equal(
    (await synthesize({ ...data, text: "x".repeat(2501) }, settings)).status,
    400,
  );
  assert.equal(
    (await synthesize({ ...data, lang: "other" }, settings)).status,
    400,
  );
  let request;
  const res = await synthesize(data, settings, async (url, options) => {
    request = { url, ...options };
    return new Response("test audio", {
      headers: { "content-type": "audio/mpeg" },
    });
  });
  assert.match(request.url, /^https:\/\/eastus\.tts\.speech\.microsoft\.com\//);
  assert.match(request.body, /km-KH-SreymomNeural/);
  assert.match(request.body, /&amp; &lt;audio/);
  assert.doesNotMatch(request.body, /<audio/);
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.equal(await res.text(), "test audio");
  assert.equal(
    (
      await synthesize(
        data,
        settings,
        async () => new Response("denied", { status: 403 }),
      )
    ).status,
    502,
  );
});

test("operator contact corrections are scoped to supplier and request and never count as replies", () => {
  const request = {
    reference: "A",
    description: "demo",
    receivedAt: "2026-06-01",
    research: {
      items: [{ name: "Fan", terms: [] }],
      leads: [
        {
          supplier: "Shop",
          email: "old@example.test",
          matches: [{ line: 1, listing: "Fan" }],
        },
      ],
    },
  };
  const event = {
    id: "contact",
    reference: "A",
    created: "2026-06-03",
    entry: {
      supplier: "Shop",
      stage: "Contact",
      contact: { email: "new@example.test", telegram: "@demo_shop" },
      note: "Verified public directory",
      verified: false,
      total: "",
      next: "",
    },
  };
  assert.ok(entry.safeParse(event.entry).success);
  assert.equal(
    entry.safeParse({
      ...event.entry,
      contact: { email: null, telegram: "@x?text=a" },
    }).success,
    false,
  );
  assert.deepEqual(current([event]), []);
  const rows = catalog([request, { ...request, reference: "B" }], [event])[0];
  assert.ok(
    rows
      .filter((r) => r.reference === "A")
      .every(
        (r) => r.email === "new@example.test" && r.telegram === "@demo_shop",
      ),
  );
  assert.ok(
    rows
      .filter((r) => r.reference === "B")
      .every((r) => r.email === "old@example.test" && !r.telegram),
  );
  const cleared = {
    ...event,
    id: "cleared",
    entry: { ...event.entry, contact: { email: null, telegram: null } },
  };
  assert.ok(
    catalog([request], [cleared, event])[0].every(
      (r) => !r.email && !r.telegram,
    ),
  );
});

test("the owner's registration correction needs a source and applies by supplier name", () => {
  const event = {
    id: "fix",
    reference: "A",
    created: "2026-12-24",
    entry: {
      supplier: "Shop Co., Ltd",
      stage: "Registration",
      registration: { status: "confirmed", number: "00013678" },
      note: "Saw the certificate",
      verified: false,
      total: "",
      next: "",
    },
  };
  const valid = (change) =>
    entry.safeParse({ ...event.entry, ...change }).success;
  assert.ok(valid({}));
  assert.ok(valid({ registration: { status: "not found" } }));
  assert.ok(!valid({ note: "" }));
  assert.ok(!valid({ registration: undefined }));
  assert.ok(!valid({ stage: "Lead" }));
  assert.ok(!valid({ verified: true }));
  assert.ok(
    !valid({ registration: { status: "confirmed", url: "http://shop.test" } }),
  );
  // Newest first, across requests, and only for the same supplier name.
  const older = { ...event, id: "old", reference: "B" };
  assert.equal(correctionFor([event, older], "shop co.,  ltd")?.id, "fix");
  assert.equal(correctionFor([event], "Shop"), undefined);
  // It is neither a reply nor a catalog price line.
  assert.deepEqual(current([event]), []);
  const request = { reference: "A", description: "demo", receivedAt: "2026" };
  assert.deepEqual(catalog([request], [event]), []);
});

import {
  normalizeSpeech,
  speechChunks,
  voiceIds,
} from "../lib/speech/voice-text.mjs";
import { Mp3Encoder } from "@breezystack/lamejs";

test("voice reads Khmer quantities, decimals, units and prices", () => {
  assert.equal(normalizeSpeech("៤០ គ្រឿង", "km"), "សែសិប គ្រឿង");
  assert.equal(normalizeSpeech("280 m³", "km"), "ពីររយ ប៉ែតសិប ម៉ែត្រគូប");
  assert.equal(
    normalizeSpeech("$1,250.50", "km"),
    "មួយពាន់ ពីររយ ហាសិប ចុច ប្រាំ សូន្យ ដុល្លារ",
  );
  assert.equal(
    normalizeSpeech("អាករលើតម្លៃបន្ថែម (VAT) 10%", "km"),
    "អាករលើតម្លៃបន្ថែម ដប់ ភាគរយ",
  );
  assert.equal(normalizeSpeech("២៨០ m³", "en"), "280 cubic meters");
});

test("voice splits sentences while preserving quantity and model token boundaries", () => {
  assert.deepEqual(speechChunks("Price 12.50.\nIn stock?", "en"), [
    "Price 12.50.",
    "In stock?",
  ]);
  assert.deepEqual(speechChunks("សួស្តី។ អរគុណ!", "km"), ["សួស្តី។", "អរគុណ!"]);
  assert.deepEqual(speechChunks(" ... ", "km"), []);
  assert.deepEqual(voiceIds("ក", "km"), [3, 66, 3]);
  assert.deepEqual(voiceIds("a", "en"), [1, 0, 14, 0, 2]);
  const long = "សូមអរគុណ ".repeat(60);
  const parts = speechChunks(long, "km");
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= 135));
  assert.equal(parts.join("").replaceAll(" ", ""), long.replaceAll(" ", ""));
});

test("speech encoder produces MP3 frames from synthesized samples", () => {
  const encoder = new Mp3Encoder(1, 22050, 64);
  const samples = Int16Array.from({ length: 11025 }, (_, i) =>
    Math.round(9000 * Math.sin(i / 8)),
  );
  const mp3 = Buffer.concat([
    Buffer.from(encoder.encodeBuffer(samples)),
    Buffer.from(encoder.flush()),
  ]);
  assert.ok(mp3.length > 3500);
  assert.equal(mp3[0], 0xff);
  assert.equal(mp3[1] & 0xe0, 0xe0);
});

test("supplierKey folds Khmer zero-width spaces and spelling variants like places.py", () => {
  assert.equal(supplierKey("អ៊ីណុក"), supplierKey("អុីណុក"));
  assert.equal(supplierKey("ហាង\u200bគំរូ\ufeff"), supplierKey("ហាងគំរូ"));
  assert.equal(supplierKey("សម្អាត"), supplierKey("សំអាត"));
  assert.equal(supplierKey("Shop   A"), "shop a");
});

test("hasToken checks bearer secrets without leaking mismatches or short secrets", async () => {
  const secret = "s".repeat(32);
  const req = (auth) =>
    new Request(url, auth ? { headers: { authorization: auth } } : undefined);
  assert.equal(await hasToken(req(`Bearer ${secret}`), secret), true);
  assert.equal(await hasToken(req(`Bearer ${"x".repeat(32)}`), secret), false);
  assert.equal(await hasToken(req(`Bearer ${secret}x`), secret), false);
  assert.equal(await hasToken(req(`Bearer ${"s".repeat(20)}`), "s".repeat(20)), false);
  assert.equal(await hasToken(req()), false);
});

import { addResearch } from "../lib/research.ts";
test("new research adds to the suppliers a request already has", () => {
  const item = (name) => ({ name, terms: [name] });
  const lead = (supplier, lines, more) => ({
    supplier,
    telegram: null,
    email: null,
    matches: lines.map((line) => ({ line, listing: supplier })),
    ...more,
  });
  const before = {
    items: [item("Cart"), { ...item("Boots"), correctedAt: "2027-02-01" }],
    leads: [
      lead("Shop A", [1, 2], { phone: "+85512345678" }),
      lead("Shop B", [2]),
    ],
    photos: [
      { line: 1, label: "cart" },
      { line: 2, label: "boots" },
    ],
  };
  // Shop A comes back under the name on its sign.
  const after = addResearch(before, {
    items: [item("Cart"), item("Boots"), item("Hat")],
    leads: [
      lead("A Workshop", [1, 3], { phone: "+85512345678", telegram: "@shopa" }),
      lead("Shop C", [3]),
    ],
    photos: [{ line: 1, label: "new" }],
  });
  assert.deepEqual(
    after.leads.map((l) => [l.supplier, l.matches.map((m) => m.line)]),
    [
      ["Shop A", [1, 3, 2]],
      ["Shop C", [3]],
      ["Shop B", [2]],
    ],
  );
  assert.equal(after.leads[0].telegram, "@shopa");
  assert.equal(after.items[1].correctedAt, "2027-02-01");
  assert.deepEqual(
    after.photos.map((p) => p.label),
    ["new", "boots"],
  );
  // A missing, moved or renamed item would hide its prices, so it is refused.
  for (const items of [["Cart"], ["Boots", "Cart"], ["Cart", "Boot"]])
    assert.equal(
      addResearch(before, { items: items.map(item), leads: [] }),
      null,
    );
});
