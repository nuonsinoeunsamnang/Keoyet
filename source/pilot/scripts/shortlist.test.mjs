import { test } from "node:test";
import assert from "node:assert/strict";
import { access } from "../lib/operator.ts";
import { catalog } from "../lib/catalog.ts";
import { current, entry } from "../lib/pilot.ts";
import {
  buyerDocument,
  trail,
  hasEvidence,
  papers,
  paperStatus,
  priceSummary,
  shortlist,
  vatOutlook,
} from "../lib/shortlist.ts";

const now = Date.parse("2027-02-10T03:00:00Z");
const file = [
  {
    name: "secret-name.pdf",
    bytes: 9,
    path: "/api/attachment/" + "a".repeat(64),
  },
];
const base = { total: "", verified: false, next: "", note: "private note" };
let tick = 0;
const log = (supplier, value) => ({
  id: String(++tick),
  reference: "KY-1",
  created: new Date(
    Date.parse("2027-02-01T00:00:00Z") + tick * 1000,
  ).toISOString(),
  entry: { ...base, supplier, ...value },
});
const paper = (supplier, kind, extra = {}) =>
  log(supplier, {
    stage: "Paper",
    paper: { kind, status: "Received", ...extra },
    files: file,
  });
const terms = {
  line: 1,
  item: "Fan",
  quantity: 10,
  unit: "units",
  unitPrice: 20,
  currency: "USD",
  vat: "Included",
  delivery: "3 days",
  payment: "30 days after delivery",
  written: true,
};
const offer = (supplier, extra = {}) =>
  log(supplier, { stage: "Offer", offer: { ...terms, ...extra } });
const complete = (supplier, extra) => [
  paper(supplier, "Registration"),
  paper(supplier, "Patent tax", { year: 2027 }),
  paper(supplier, "VAT"),
  offer(supplier, extra),
];
const request = {
  reference: "KY-1",
  name: "Buyer",
  organization: "NGO <script>",
  contact: "buyer@example.test",
  locale: "en",
  receivedAt: "2027-01-31 00:00:00",
  checkedAt: "2027-01-31T01:00:00Z",
  description: "",
  files: [],
  research: {
    items: [
      {
        name: "Fan",
        khmer: { name: "កង្ហារ", unit: "គ្រឿង", specs: "ពណ៌ខៀវ" },
        quantity: 10,
        unit: "units",
        specs: "Blue",
        evidence: "Page 1",
        terms: ["fan"],
      },
    ],
    leads: [],
    questions: [],
  },
};
const only = (updates, r = request, at = now) => shortlist(r, updates, at)[0];

test("three complete suppliers fill an item, cheapest first", () => {
  const line = only([
    ...complete("A", { unitPrice: 30 }),
    ...complete("B", { unitPrice: 10 }),
    ...complete("C"),
  ]);
  assert.equal(line.ready, 3);
  assert.deepEqual(
    line.rows.map((r) => r.supplier),
    ["B", "C", "A"],
  );
});

test("each missing fact is a named gap and stops a supplier from counting", () => {
  for (const [extra, gap] of [
    [{ written: false }, /writing/],
    [{ quantity: 4 }, /4 of 10/],
    [{ vat: "Unknown" }, /VAT/],
    [{ delivery: "" }, /Delivery/],
    [{ payment: "" }, /Payment/],
    [{ validUntil: "2027-02-09" }, /expired/],
  ]) {
    const line = only(complete("A", extra));
    assert.equal(line.ready, 0);
    assert.equal(line.rows[0].gaps.length, 1);
    assert.match(line.rows[0].gaps[0].en, gap);
  }
  assert.equal(only(complete("A", { validUntil: "2027-02-10" })).ready, 1);
  const bare = only([offer("A")]).rows[0];
  assert.equal(bare.gaps.length, 3);
  assert.equal(bare.share, false);
});

test("a price Claude read waits for the owner before a buyer sees it", () => {
  const differs = "Blue <b>only</b>, 84 cm";
  const read = complete("A", { unchecked: true, differs });
  const row = only(read).rows[0];
  assert.equal(row.share, false);
  assert.match(row.gaps[0].en, /Not checked/);
  assert.doesNotMatch(buyerDocument(request, read, "en", now), /84 cm/);
  const checked = [...read, offer("A", { differs })];
  assert.equal(only(checked).ready, 1);
  assert.match(
    buyerDocument(request, checked, "en", now),
    /Differs from the request<\/th><td>Blue &lt;b&gt;only&lt;\/b&gt;, 84 cm/,
  );
  // A newer reading replaces a checked price, so it waits again.
  assert.equal(
    only([...checked, offer("A", { unchecked: true })]).rows[0].share,
    false,
  );
});

test("one supplier's models stand side by side, and the buyer picks by code", () => {
  const facts = (load) => "Load: " + load + "\nBattery: 80 Ah <b>";
  const updates = [
    ...complete("A", { unitPrice: 5 }),
    offer("A", { model: "Small", unitPrice: 30, facts: facts("1 ton") }),
    offer("A", { model: "Large", unitPrice: 40, facts: "load: 2 tons" }),
    ...complete("B", { unitPrice: 35 }),
  ];
  const names = (line) => line.rows.map((x) => x.offer.model ?? x.supplier);
  // Naming the models replaces the older price without a name.
  assert.deepEqual(names(only(updates)), ["Small", "B", "Large"]);
  assert.equal(only(updates).ready, 2);
  const html = buyerDocument(request, updates, "en", now);
  // One supplier's models stay together.
  assert.match(html, /1A\. A<br>Small.*1B\. A<br>Large.*1C\. B/);
  assert.match(
    html,
    /Load<\/th><td>1 ton<\/td><td>2 tons<\/td><td>Not stated<\/td>/,
  );
  assert.doesNotMatch(html, /80 Ah <b>/);
  assert.match(html, /2 of 3 registered/);
  // A new price replaces only the model with that name.
  const again = [...updates, offer("A", { model: "small ", unitPrice: 50 })];
  assert.deepEqual(
    only(again).rows.map((x) => x.offer.unitPrice),
    [35, 40, 50],
  );
  // A price without a name replaces them all.
  assert.deepEqual(names(only([...again, offer("A", { unitPrice: 9 })])), [
    "A",
    "B",
  ]);
});

test("the newest suggestion stands, and an option left out stays private", () => {
  const model = (name, extra) => offer("A", { model: name, ...extra });
  const updates = [
    ...complete("A").slice(0, 3),
    model("Small", { pick: "Fits narrow roads", unitPrice: 10 }),
    model("Large", { pick: "Carries more", unitPrice: 20 }),
  ];
  const picks = (list) =>
    only(list).rows.map((x) => [x.offer.model, x.offer.pick]);
  assert.deepEqual(picks(updates), [
    ["Small", undefined],
    ["Large", "Carries more"],
  ]);
  const html = buyerDocument(request, updates, "en", now);
  assert.match(html, /Our suggestion: Carries more/);
  assert.doesNotMatch(html, /narrow roads/);
  const less = [...updates, model("Small", { out: true, unitPrice: 10 })];
  assert.equal(only(less).rows.length, 2);
  assert.doesNotMatch(buyerDocument(request, less, "en", now), /Small/);
  assert.deepEqual(priceSummary(shortlist(request, less, now)).lowest, [20]);
});

test("each option is checked against what the item must do", () => {
  const need = (en) => ({
    name: { en, km: "ខ្មែរ " + en },
    why: { en: "Why " + en, km: "ហេតុ" },
    ask: { en: "Is it " + en + "?", km: "មែនទេ?" },
  });
  const r = structuredClone(request);
  r.research.items[0].job = {
    goal: { en: "Cool a <b>classroom", km: "ធ្វើឱ្យត្រជាក់" },
    needs: [need("quiet"), need("strong")],
  };
  const read = (supplier, ...meets) =>
    log(supplier, {
      stage: "Proof",
      proof: {
        line: 1,
        meets: meets.map(([need, ok, en]) => ({
          need,
          ok,
          because: { en, km: "ព្រោះ" },
        })),
      },
    });
  const updates = [
    ...complete("Cheap", { unitPrice: 1 }),
    read("Cheap", ["quiet", false, "70 dB <i>"], ["strong", true, "50 W"]),
    ...complete("Good", { unitPrice: 9 }),
    read("Good", ["quiet", true, "30 dB"], ["gone", false, "Old need"]),
  ];
  const { rows } = only(updates, r);
  // Goods that fail a need go last, even at the lowest price.
  // An unknown need is shown, and never asked by itself.
  assert.deepEqual(
    rows.map((x) => [x.supplier, x.fails, x.gaps.map((g) => g.en)]),
    [
      ["Good", 0, []],
      ["Cheap", 1, []],
    ],
  );
  const html = buyerDocument(r, updates, "en", now);
  assert.match(html, /What it is for: <\/b>Cool a &lt;b&gt;classroom/);
  assert.match(
    html,
    /quiet<br><small>Why quiet<\/small><\/th><td>✓ 30 dB<\/td><td>✗ 70 dB &lt;i&gt;/,
  );
  assert.match(html, /<td>\? Not known yet<\/td><td>✓ 50 W/);
  assert.doesNotMatch(html, /Old need/);
  assert.match(buyerDocument(r, updates, "km", now), /✗ ព្រោះ/);
  // The price keeps its check when a reading is added.
  assert.equal(rows[0].share, true);
});

test("more than five options continue in a second table", () => {
  const updates = [
    ...complete("A").slice(0, 3),
    ...[1, 2, 3, 4, 5, 6].map((n) =>
      offer("A", { model: "M" + n, unitPrice: n }),
    ),
  ];
  const html = buyerDocument(request, updates, "en", now);
  assert.equal(html.match(/<table>/g).length, 2);
  assert.match(html, /1F\. A<br>M6/);
});

test("a price links to what the supplier last sent, never to a certificate", () => {
  const sent = (name) =>
    log("A", { stage: "Needs details", files: [{ ...file[0], name }] });
  const updates = [
    sent("old.pdf"),
    sent("quote.pdf"),
    paper("A", "Registration"),
    offer("A"),
    sent("later.pdf"),
  ];
  assert.deepEqual(
    only(updates).rows[0].files.map((f) => f.name),
    ["quote.pdf"],
  );
});

test("a price shows its photo, its proof and what is still to ask", () => {
  const files = ["goods.jpg", "voice.m4a"].map((name, n) => ({
    name,
    bytes: 1,
    path: "/api/attachment/" + String(n).repeat(64),
  }));
  const behind = (proof) =>
    log("A", { stage: "Proof", note: "Voice note, 1 Feb", proof, files });
  const ask = [{ en: "Battery included?", km: "មានថ្មទេ?" }];
  const updates = [
    ...complete("A", { model: "Small" }),
    log("A", { stage: "Needs details", note: "Twenty dollars" }),
    behind({
      line: 1,
      model: "small",
      photo: 0,
      proof: { file: 1, unitPrice: 20 },
      ask,
    }),
  ];
  const [row] = only(updates).rows;
  assert.equal(row.photo.name, "goods.jpg");
  assert.deepEqual(row.proof, { said: "Voice note, 1 Feb", file: files[1] });
  assert.ok(row.gaps.some((g) => g.en === "Battery included?" && g.ask));
  assert.deepEqual(
    trail(request, updates, row).map((t) => t.text),
    ["Twenty dollars", "USD 20.00 · private note"],
  );
  const html = buyerDocument(request, updates, "en", now);
  assert.ok(html.includes('src="' + files[0].path));
  assert.doesNotMatch(html, /1{64}|voice|Voice note/);
  // Another model has neither, and a new price needs new proof.
  const other = [...updates, offer("A", { model: "Large" })];
  assert.equal(
    only(other).rows.find((x) => x.offer.model === "Large").photo,
    undefined,
  );
  const [dearer] = only([
    ...updates,
    offer("A", { model: "Small", unitPrice: 25 }),
    behind({ line: 1, model: "Small", ask: [] }),
  ]).rows;
  assert.equal(dearer.photo.name, "goods.jpg");
  assert.equal(dearer.proof, undefined);
  assert.deepEqual(dearer.gaps, []);
});

test("a shop that showed the goods without a price is listed for the owner only", () => {
  const shown = (name, supplier = "B") =>
    log(supplier, {
      stage: "Proof",
      note: "Photo, no price",
      proof: { line: 1, photo: 0 },
      files: [{ name, bytes: 1, path: "/" + supplier + "/" + name }],
    });
  const updates = [
    ...complete("A"),
    shown("a.jpg", "A"),
    shown("one.jpg"),
    shown("two.jpg"),
    log("C", { stage: "Proof", proof: { line: 1, ask: [] } }),
  ];
  const { rows, noPrice, ready } = only(updates);
  // Not one that has a price already, or one we only have questions for.
  assert.deepEqual(
    noPrice.map((x) => [x.supplier, x.photos.map((f) => f.name)]),
    [["B", ["two.jpg", "one.jpg"]]],
  );
  assert.equal(rows.length, 1);
  assert.equal(ready, 1);
  assert.doesNotMatch(
    buyerDocument(request, updates, "en", now),
    /\/B\/|Photo, no price/,
  );
  // Gone once they refuse or name a price.
  for (const next of [log("B", { stage: "Declined" }), offer("B")])
    assert.deepEqual(only([...updates, next]).noPrice, []);
});

test("the price summary compares full dollar quotes and names what is missing", () => {
  const [fan] = request.research.items;
  const two = {
    ...request,
    research: { ...request.research, items: [fan, { ...fan, name: "Lamp" }] },
  };
  const updates = [
    offer("A", { unitPrice: 30 }),
    offer("B", { unitPrice: 25, unchecked: true }),
    offer("C", { unitPrice: 1, quantity: 2 }),
    offer("D", { unitPrice: 900, currency: "KHR" }),
  ];
  assert.deepEqual(priceSummary(shortlist(two, updates, now)), {
    lowest: [25, null],
    unpriced: ["Lamp"],
    total: 250,
    unchecked: 1,
  });
});

test("last year's patent stands through 31 March, Phnom Penh time", () => {
  const p = { kind: "Patent tax", status: "Received", year: 2026 };
  assert.match(paperStatus(p.kind, p, "2027-03-31").label.en, /renewal due/);
  assert.equal(paperStatus(p.kind, p, "2027-03-31").ok, true);
  assert.equal(paperStatus(p.kind, p, "2027-04-01").ok, false);
  assert.equal(
    paperStatus(p.kind, { ...p, year: 2025 }, "2027-01-02").ok,
    false,
  );
  const updates = [
    ...complete("A").filter((u) => u.entry.paper?.kind !== "Patent tax"),
    paper("A", "Patent tax", { year: 2026 }),
  ];
  assert.equal(
    only(updates, request, Date.parse("2027-03-31T16:59:00Z")).ready,
    1,
  );
  assert.equal(
    only(updates, request, Date.parse("2027-03-31T17:00:00Z")).ready,
    0,
  );
});

test("no VAT registration is shown, not rejected; a paper problem is", () => {
  const updates = complete("A");
  const none = log("A", {
    stage: "Paper",
    paper: { kind: "VAT", status: "None" },
  });
  assert.equal(only([...updates, none]).ready, 1);
  assert.match(
    buyerDocument(request, [...updates, none], "en", now),
    /Not VAT registered/,
  );
  const bad = log("A", {
    stage: "Paper",
    paper: { kind: "Registration", status: "Problem" },
  });
  const line = only([...updates, bad]);
  assert.equal(line.ready, 0);
  assert.equal(line.rows[0].share, false);
});

test("a supplier on the register is shown to the buyer without certificates", () => {
  const registration = {
    status: "confirmed",
    number: "00000000",
    name: "A CO., LTD.",
    url: "https://register.example.test/a",
    basis: ["phone"],
    checkedOn: "2027-02-01",
  };
  const lead = { supplier: "A", telegram: null, email: null, matches: [] };
  const found = (r) => ({
    ...request,
    research: { ...request.research, leads: [{ ...lead, registration: r }] },
  });
  const row = only([offer("A")], found(registration)).rows[0];
  assert.equal(row.share, true);
  assert.deepEqual(
    row.gaps.map((g) => [g.en, g.ask]),
    [
      ["Patent tax missing", undefined],
      ["VAT missing", undefined],
    ],
  );
  // It counts toward the three, since nobody will ask it for those papers.
  const counted = (history, r = registration) =>
    shortlist(found(r), history, now)[0].ready;
  assert.equal(counted([offer("A")]), 1);
  assert.equal(counted([offer("A", { payment: "" })]), 0);
  assert.equal(counted([offer("A", { unchecked: true })]), 0);
  const html = buyerDocument(found(registration), [offer("A")], "en", now);
  assert.match(html, /On the commerce register, no\. 00000000/);
  assert.match(html, /Patent tax missing/);
  // A similar name is not enough, and the owner's word outranks research.
  const likely = { ...registration, status: "likely", basis: [] };
  assert.equal(only([offer("A")], found(likely)).rows[0].share, false);
  assert.equal(counted([offer("A")], likely), 0);
  const own = (r) => log("A", { stage: "Registration", registration: r });
  assert.equal(
    only([offer("A"), own(registration)], found(likely)).rows[0].share,
    true,
  );
  assert.equal(
    only([offer("A"), own(likely)], found(registration)).rows[0].share,
    false,
  );
  // A paper with a problem still stops it.
  const bad = log("A", {
    stage: "Paper",
    paper: { kind: "Patent tax", status: "Problem" },
  });
  assert.equal(
    only([offer("A"), bad], found(registration)).rows[0].share,
    false,
  );
  assert.equal(counted([offer("A"), bad]), 0);
});

test("only a registered company is expected to give a VAT invoice", () => {
  const company = {
    status: "confirmed",
    number: "00000000",
    name: "A CO., LTD.",
  };
  const vat = (registration, own, paper) =>
    vatOutlook({ registration }, own, paper);
  const likely = "VAT invoice likely";
  const ask = "Ask about VAT";
  assert.equal(vat(company), likely);
  assert.equal(vat({ ...company, name: "A SHOP" }), ask);
  assert.equal(vat({ ...company, status: "likely" }), ask);
  assert.equal(vat(undefined), ask);
  // The owner's word counts, but not for a different company.
  const own = { status: "confirmed", number: "00000000" };
  assert.equal(vat({ ...company, status: "likely" }, own), likely);
  assert.equal(vat(company, { ...own, number: "11111111" }), ask);
  assert.equal(vat(company, { status: "not found" }), ask);
  // A certificate replaces the guess.
  assert.equal(vat(company, undefined, { status: "None" }), "No VAT invoice");
  assert.equal(vat(company, undefined, { status: "Problem" }), ask);
  assert.equal(
    vat({ ...company, name: "A SHOP" }, undefined, { status: "Received" }),
    "VAT certificate received",
  );
});

test("papers need a file for the same supplier, kind and year", () => {
  const saved = [paper("Shop  One", "Patent tax", { year: 2026 })];
  const claim = (supplier, year, kind = "Patent tax") => ({
    supplier,
    paper: {
      kind,
      year,
      status: "Checked",
      checkedOn: "2027-02-01",
      method: "App",
    },
  });
  assert.equal(hasEvidence(saved, claim("shop one", 2026)), true);
  assert.equal(hasEvidence(saved, claim("shop one", 2027)), false);
  assert.equal(hasEvidence(saved, claim("Shop Two", 2026)), false);
  assert.equal(hasEvidence(saved, claim("shop one", undefined, "VAT")), false);
  const checked = log("shop one", {
    stage: "Paper",
    paper: claim("", 2026).paper,
  });
  const held = papers([...saved, checked], "Shop One").find(
    (p) => p.kind === "Patent tax",
  );
  assert.equal(held.paper.status, "Checked");
  assert.equal(held.files.length, 1);
});

test("offers survive new research, but not a reworded item, a refusal or another request", () => {
  const updates = complete("A");
  assert.equal(only(updates, { ...request, queued: 1 }).rows.length, 1);
  const later = structuredClone({
    ...request,
    checkedAt: "2027-02-05T00:00:00.000Z",
  });
  assert.equal(only(updates, later).rows.length, 1);
  later.research.items[0].correctedAt = "2027-02-05T00:00:00.000Z";
  assert.equal(only(updates, later).rows.length, 0);
  assert.equal(
    only(updates.map((u) => ({ ...u, reference: "KY-2" }))).rows.length,
    0,
  );
  assert.equal(
    only([...updates, log("a", { stage: "Declined" })]).rows.length,
    0,
  );
  const again = [
    ...updates,
    log("A", { stage: "Declined" }),
    offer("A", { unitPrice: 25 }),
  ];
  assert.equal(only(again).rows[0].offer.unitPrice, 25);
});

test("the buyer document escapes text and leaves private data out", () => {
  const updates = [
    ...complete("<img src=x>"),
    offer("Unregistered shop"),
    log("<img src=x>", {
      stage: "Contact",
      contact: { email: "sales@example.test", telegram: null },
    }),
  ];
  for (const lang of ["en", "km"]) {
    const html = buyerDocument(request, updates, lang, now);
    assert.doesNotMatch(
      html,
      /<img|<script|private note|secret-name|attachment|Unregistered/,
    );
    assert.match(html, /&lt;img src=x&gt;/);
    assert.match(html, /sales@example\.test/);
    assert.match(html, /USD 200\.00/);
  }
  assert.match(buyerDocument(request, updates, "en", now), /1 of 3 registered/);
  assert.match(buyerDocument(request, updates, "km", now), /កង្ហារ/);
});

test("paper and offer records are strict and never act as supplier replies", () => {
  const ok = (value) =>
    entry.safeParse({ ...base, supplier: "A", ...value }).success;
  const p = { kind: "Patent tax", status: "Received", year: 2027 };
  assert.ok(ok({ stage: "Paper", paper: p }));
  assert.ok(!ok({ stage: "Paper", paper: { ...p, year: undefined } }));
  assert.ok(!ok({ stage: "Paper", paper: { ...p, status: "Checked" } }));
  assert.ok(!ok({ stage: "Paper" }));
  assert.ok(!ok({ stage: "Lead", paper: p }));
  assert.ok(ok({ stage: "Offer", offer: terms }));
  assert.ok(!ok({ stage: "Offer", offer: terms, total: "5" }));
  const facts = (text) =>
    ok({ stage: "Offer", offer: { ...terms, facts: text } });
  assert.ok(facts("Load: 1.5 tons\nRange: 120 km"));
  assert.ok(!facts("Carries a lot"));
  assert.ok(!facts(Array(9).fill("Load: 1").join("\n")));
  assert.ok(!ok({ stage: "Offer", offer: terms, files: file }));
  const updates = [...complete("A"), log("Buyer", { stage: "Shared" })];
  assert.equal(current(updates).length, 0);
  const [group, ...rest] = catalog([request], updates);
  assert.equal(rest.length, 0);
  assert.deepEqual(
    group.map((row) => [row.kind, row.perUnit]),
    [["Quoted", 20]],
  );
});

test("file uploads need the owner and the same origin", () => {
  const url = "https://example.test";
  const upload = (origin, type) =>
    access(
      new Request(url, {
        method: "POST",
        headers: {
          origin,
          "content-type": type,
          "x-keoyet-verified-email": "o@example.test",
        },
      }),
      "o@example.test",
    );
  assert.equal(upload(url, "multipart/form-data; boundary=x"), 200);
  assert.equal(
    upload("https://evil.test", "multipart/form-data; boundary=x"),
    403,
  );
  assert.equal(upload(url, "text/plain"), 403);
});

test("a buyer who accepts any shop sees unregistered ones, labelled", () => {
  const rule = (extra) =>
    log("Buyer", {
      stage: "Brief",
      brief: {
        delivery: "",
        neededBy: "",
        payment: "",
        invoice: "",
        clarified: false,
        items: [],
        ...extra,
      },
    });
  const row = (updates) => shortlist(request, updates, now)[0].rows[0];
  const family = offer("Family shop");
  // Required is the default, before and after the answers are saved.
  assert.equal(row([family]).share, false);
  assert.equal(row([family, rule()]).share, false);

  const open = [family, rule({ anyShop: true })];
  assert.equal(row(open).share, true);
  assert.deepEqual(
    row(open).gaps.map((g) => [g.en, g.ask]),
    [["Not confirmed as registered", undefined]],
  );
  assert.equal(shortlist(request, open, now)[0].ready, 1);
  const page = buyerDocument(request, open, "en", now);
  assert.match(page, /Not confirmed as registered/);
  assert.match(page, /1 of 3 suppliers found so far/);
  // Going back to required hides it again.
  assert.equal(row([...open, rule()]).share, false);

  // Papers a shop did send still count, and a bad one still hides the price.
  const good = [...complete("Family shop"), rule({ anyShop: true })];
  assert.deepEqual(row(good).gaps, []);
  const bad = paper("Family shop", "Registration", { status: "Problem" });
  assert.equal(row([...open, bad]).share, false);
  // A spoken price stays hidden under either rule.
  const spoken = offer("Family shop", { written: false });
  assert.equal(row([spoken, rule({ anyShop: true })]).share, false);
});
