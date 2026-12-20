import { test } from "node:test";
import assert from "node:assert/strict";
import { access } from "../lib/operator.ts";
import { current, entry, question } from "../lib/pilot.ts";
const owner = "owner@example.test",
  url = "https://example.test",
  headers = {
    "oai-authenticated-user-id": "1",
    "oai-authenticated-user-email": owner,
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
  assert.match(question(e), /payment/);
  const next = { ...e, stage: "For review" };
  assert.ok(!entry.safeParse(next).success);
  assert.ok(!entry.safeParse({ ...next, verified: true, total: "" }).success);
  assert.ok(entry.safeParse({ ...next, verified: true }).success);
  assert.equal(
    current([{ entry: next }, { entry: { ...e, supplier: "a" } }]).length,
    1,
  );
});

import { report, draftInquiry } from "../lib/research.ts";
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
  assert.equal(text.match(/Can you supply/g).length, 1);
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
  assert.match(km, /7 គ្រឿង · កង្ហារ F3/);
  assert.match(km, /ពណ៌ខៀវ/);
  assert.match(km, /មានក្នុងស្តុក/);
  assert.doesNotMatch(km, /internal|private|In stock/);
  assert.match(draftInquiry(lead, [item], "en"), /7 units · Fan F3/);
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

import { rankedLeads } from "../lib/research.ts";
import { buyerDraft } from "../lib/pilot.ts";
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
test("buyer email excludes stale, withdrawn and other buyers' offers", () => {
  const r = { reference: "r", name: "Test", checkedAt: "2026-12-20T01:00:00Z" };
  const good = {
    reference: "r",
    created: "2026-12-20T02:00:00Z",
    entry: {
      supplier: "Shop",
      stage: "For review",
      verified: true,
      total: "500",
      note: "PRIVATE",
    },
  };
  assert.equal(buyerDraft(r, [{ ...good, reference: "other" }]), "");
  assert.equal(
    buyerDraft(r, [{ ...good, created: "2026-12-19T00:00:00Z" }]),
    "",
  );
  assert.equal(
    buyerDraft(r, [
      { ...good, entry: { ...good.entry, stage: "Declined" } },
      good,
    ]),
    "",
  );
  assert.match(buyerDraft(r, [good]), /500\.00/);
  assert.doesNotMatch(buyerDraft(r, [good]), /PRIVATE/);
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
  assert.equal(buyerDraft(r, history), buyerDraft(r, [q]));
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
