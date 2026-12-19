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
