import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../lib/catalog.ts";
import { current, entry } from "../lib/pilot.ts";
import { draftInquiry } from "../lib/research.ts";
import { shortlist } from "../lib/shortlist.ts";
import {
  buyerQuestions,
  buyerRecord,
  confirmation,
  deskSuppliers,
  followUpMessage,
  followUps,
  memoryText,
  messageText,
  nextMessage,
  readiness,
  savedLeads,
  supplierMemory,
} from "../lib/followup.ts";

const at = (d) => new Date(Date.parse("2027-02-01T00:00:00Z") + d * 86400000);
const now = at(10).getTime();
const base = { total: "", verified: false, next: "", note: "private note" };
let id = 0;
const log = (reference, supplier, d, value) => ({
  id: String(++id),
  reference,
  created: at(d).toISOString(),
  entry: { ...base, supplier, ...value },
});
const sent = {
  stage: "Outreach",
  sent: { channel: "Telegram", language: "km" },
};
const files = [{ name: "secret.pdf", bytes: 1, path: "/x" }];
const paper = (ref, supplier, d, kind, extra) =>
  log(ref, supplier, d, {
    stage: "Paper",
    paper: { kind, status: "Received", ...extra },
    files,
  });
const allPapers = (ref, supplier, d) => [
  paper(ref, supplier, d, "Registration"),
  paper(ref, supplier, d, "Patent tax", { year: 2027 }),
  paper(ref, supplier, d, "VAT"),
];
const offer = (ref, supplier, d, extra) =>
  log(ref, supplier, d, {
    stage: "Offer",
    offer: {
      line: 1,
      item: "Bottle",
      quantity: 100,
      unit: "pcs",
      unitPrice: 5,
      currency: "USD",
      vat: "Included",
      delivery: "30 days",
      payment: "50% deposit",
      written: true,
      ...extra,
    },
  });
const lead = {
  supplier: "Shop",
  telegram: "@shop_one",
  email: "shop@example.test",
  matches: [
    { line: 1, url: "https://example.org/", listing: "x", check: "Steel?" },
  ],
};
const request = (reference, extra = {}) => ({
  reference,
  name: "Dara",
  organization: "Secret NGO",
  contact: "dara@example.test",
  locale: "en",
  receivedAt: "2027-01-31 00:00:00",
  checkedAt: "2027-01-31T01:00:00Z",
  description: "",
  delivery: "Phnom Penh",
  neededBy: null,
  files: [],
  research: {
    items: [
      {
        name: "Bottle",
        khmer: { name: "ដបទឹក", unit: "ដប", specs: "២ លីត្រ" },
        quantity: 100,
        unit: "pcs",
        specs: "2 L",
        evidence: "Page 1",
        terms: ["steel bottle"],
      },
    ],
    leads: [lead],
    questions: ["Which steel grade?"],
  },
  ...extra,
});
const answers = {
  delivery: "Phnom Penh",
  neededBy: "10 February",
  payment: "30 days after delivery",
  invoice: "The buyer directly",
  clarified: true,
  items: [{ item: "Bottle", picture: "Clear", artwork: "Have it" }],
};
const brief = (ref, d, extra) =>
  log(ref, "Buyer", d, { stage: "Brief", brief: { ...answers, ...extra } });

test("a request is ready to quote only when every answer is in", () => {
  const r = request("KY-1");
  const open = readiness(r, []);
  assert.deepEqual(
    open.gaps.map((g) => g.en),
    [
      "Clear picture: Bottle",
      "Logo or printing: Bottle",
      "Date needed",
      "Payment terms",
      "Who gets the invoice",
      "1 open questions",
    ],
  );
  assert.match(buyerQuestions(r, [], "en"), /Which steel grade\?/);
  assert.match(buyerQuestions(r, [], "km"), /ដបទឹក/);
  assert.equal(readiness(r, [brief("KY-1", 1)]).ready, true);
  assert.equal(buyerQuestions(r, [brief("KY-1", 1)], "en"), "");
  // Another request's answers never count.
  assert.equal(readiness(r, [brief("KY-2", 1)]).ready, false);
  // The newest answers win, whatever order they arrive in.
  const cleared = [brief("KY-1", 1), brief("KY-1", 2, { payment: "" })];
  assert.deepEqual(
    readiness(r, cleared).gaps.map((g) => g.en),
    ["Payment terms"],
  );
  // New research reopens the questions, and a renamed item its answers.
  const again = { ...r, checkedAt: at(3).toISOString() };
  assert.deepEqual(
    readiness(again, [brief("KY-1", 1)]).gaps.map((g) => g.en),
    ["1 open questions"],
  );
  const renamed = structuredClone(r);
  renamed.research.items[0].name = "Flask";
  assert.equal(readiness(renamed, [brief("KY-1", 1)]).gaps.length, 2);
  const empty = { ...r, research: null };
  assert.equal(readiness(empty, [brief("KY-1", 1)]).ready, false);
});

test("the first message is short and never names the buyer", () => {
  const r = request("KY-1");
  for (const lang of ["en", "km"]) {
    const text = draftInquiry(lead, r.research.items, lang, {
      brief: answers,
    });
    assert.ok(text.length < 330, text);
    assert.doesNotMatch(text, /30 days|Phnom Penh|VAT|QR/);
    assert.match(text, lang === "km" ? /ឡូហ្គោ/ : /logo printing/);
    assert.doesNotMatch(text, /Secret NGO|Dara/);
  }
});

test("a supplier on the register is only asked about the quote", () => {
  const r = request("KY-1");
  r.research = structuredClone(r.research);
  r.research.leads[0].registration = {
    status: "confirmed",
    number: "00000000",
  };
  const state = (extra) =>
    followUps(
      r,
      [log("KY-1", "Shop", 1, sent), offer("KY-1", "Shop", 3, extra)],
      now,
    )[0];
  const open = state({ vat: "Unknown", payment: "" });
  for (const lang of ["en", "km"]) {
    const text = followUpMessage(open, lang);
    assert.match(text, /VAT/);
    assert.doesNotMatch(text, /ertificate|regist|patent|QR|ប៉ាតង់|ចុះបញ្ជី/);
  }
  assert.equal(state({}).state, "Complete");
});

test("supplier memory counts replies across requests", () => {
  const inbox = [
    request("KY-1"),
    request("KY-2"),
    request("KY-3"),
    request("KY-9", { description: "TEST ONLY" }),
  ];
  const history = [
    log("KY-1", "Shop", 1, sent),
    offer("KY-1", "Shop", 2),
    log("KY-2", " shop ", 3, sent),
    // Asked yesterday: not yet late, so not held against the supplier.
    log("KY-3", "Shop", 9, sent),
    log("KY-9", "Shop", 1, sent),
  ];
  const k = supplierMemory(inbox, history, now).get("shop");
  assert.deepEqual([k.asked, k.replied, k.days], [2, 1, 1]);
  assert.match(memoryText(k), /Replied to 1 of 2 requests · usually in 1 day/);
  assert.match(memoryText(k), /30 days · 50% deposit/);
  assert.equal(
    memoryText(supplierMemory([request("KY-1")], [], now).get("shop")),
    "No reply history yet",
  );
});

test("known suppliers return for the same goods, best repliers first", () => {
  const next = request("KY-2");
  next.research.items[0].name = "Water flask";
  next.research.leads = [];
  const inbox = [request("KY-1"), next];
  const history = [
    log("KY-1", "Quiet", 1, sent),
    offer("KY-1", "Quick", 1),
    log("KY-1", "Quick", 0, sent),
  ];
  const quiet = structuredClone(lead);
  Object.assign(quiet, { supplier: "Quiet", email: null, telegram: null });
  inbox[0].research.leads.push(quiet);
  const saved = savedLeads(next, supplierMemory(inbox, history, now), history);
  assert.deepEqual(
    saved.map((s) => s.lead.supplier),
    ["Quick", "Shop", "Quiet"],
  );
  assert.equal(saved[1].lead.telegram, "@shop_one");
  // The draft works without a listing to check.
  assert.match(draftInquiry(saved[0].lead, next.research.items), /Water flask/);
  const other = request("KY-3");
  other.research.items[0] = {
    ...other.research.items[0],
    name: "Cart",
    khmer: undefined,
    terms: ["cart"],
  };
  assert.equal(
    savedLeads(other, supplierMemory(inbox, history, now), history).length,
    0,
  );
});

test("saved papers count on a new request only after the owner confirms", () => {
  const r = request("KY-2");
  const history = [...allPapers("KY-1", "Shop", 1), offer("KY-2", "Shop", 2)];
  assert.equal(shortlist(r, history, now)[0].ready, 0);
  assert.equal(shortlist(r, history, now)[0].rows[0].share, false);
  const reuse = (ref, supplier) => log(ref, supplier, 3, { stage: "Reuse" });
  for (const wrong of [reuse("KY-1", "Shop"), reuse("KY-2", "Other")])
    assert.equal(shortlist(r, [...history, wrong], now)[0].ready, 0);
  assert.equal(
    shortlist(r, [...history, reuse("KY-2", "shop")], now)[0].ready,
    1,
  );
  // Prices never cross requests.
  const priced = [offer("KY-1", "Shop", 1), reuse("KY-2", "Shop")];
  assert.equal(shortlist(r, priced, now)[0].rows.length, 0);
});

test("follow-up shows whose turn it is until the quote is complete", () => {
  const r = request("KY-1");
  const state = (...h) => followUps(r, h, now)[0];
  assert.equal(followUps(r, [brief("KY-1", 1)], now).length, 0);
  assert.equal(state(log("KY-1", "Shop", 9, sent)).state, "Waiting");
  const late = state(log("KY-1", "Shop", 8, sent));
  assert.equal(late.state, "Follow up now");
  // Without a price, ask for the price and nothing else.
  assert.match(followUpMessage(late, "km"), /ដបទឹក៖ 100 ដប[\s\S]*តម្លៃប៉ុន្មាន/);
  assert.doesNotMatch(followUpMessage(late, "km"), /ប៉ាតង់|VAT/);
  const partial = state(
    log("KY-1", "Shop", 1, sent),
    ...allPapers("KY-1", "Shop", 2),
    offer("KY-1", "Shop", 3, { payment: "", written: false }),
  );
  assert.equal(partial.state, "Your turn");
  assert.deepEqual(
    partial.missing.map((g) => g.en),
    ["Price not in writing", "Payment terms unknown"],
  );
  assert.match(followUpMessage(partial, "en"), /Your payment terms/);
  // The price is in, so one message asks for everything still missing.
  const priced = followUps(
    r,
    [
      brief("KY-1", 1),
      log("KY-1", "Shop", 1, sent),
      offer("KY-1", "Shop", 3, { payment: "", delivery: "", vat: "Unknown" }),
    ],
    now,
  )[0];
  const rest = followUpMessage(priced, "en");
  assert.match(
    rest,
    /1\. Whether the price includes VAT, and if you can give a VAT invoice\n2\. Delivery cost.*to: Phnom Penh\n3\. Your payment.*\n4\. Certificate photos: business registration.*patent tax, VAT/,
  );
  assert.match(rest, /Needed by: 10 February/);
  assert.doesNotMatch(rest, /5\.|Secret NGO|Dara/);
  assert.match(
    confirmation(partial, "en"),
    /100 pcs × USD 5\.00 = USD 500\.00/,
  );
  const done = [
    log("KY-1", "Shop", 1, sent),
    ...allPapers("KY-1", "Shop", 2),
    offer("KY-1", "Shop", 3),
  ];
  assert.equal(state(...done).state, "Complete");
  assert.equal(followUpMessage(state(...done), "en"), "");
  assert.equal(
    state(...done, log("KY-1", "Shop", 4, { stage: "Declined" })).state,
    "Declined",
  );
  // A paper the supplier does not have is a gap, not something to ask again.
  const none = state(
    log("KY-1", "Shop", 1, sent),
    log("KY-1", "Shop", 2, {
      stage: "Paper",
      paper: { kind: "Patent tax", status: "None" },
    }),
  );
  assert.ok(none.missing.some((g) => g.en === "Patent tax not available"));
  const noPatent = state(
    log("KY-1", "Shop", 1, sent),
    log("KY-1", "Shop", 2, {
      stage: "Paper",
      paper: { kind: "Patent tax", status: "None" },
    }),
    offer("KY-1", "Shop", 3),
  );
  assert.match(followUpMessage(noPatent, "en"), /business registration/);
  assert.doesNotMatch(followUpMessage(noPatent, "en"), /patent/i);
});

test("the buyer record holds written offers only and no private notes", () => {
  const r = request("KY-1");
  const good = [...allPapers("KY-1", "Shop", 1), offer("KY-1", "Shop", 2)];
  const chat = [
    ...allPapers("KY-1", "Chat", 1),
    offer("KY-1", "Chat", 2, { written: false }),
  ];
  const text = buyerRecord(r, [...good, ...chat], "en", now);
  assert.match(text, /Shop: 100 pcs/);
  assert.doesNotMatch(text, /Chat|private note|secret\.pdf/);
  assert.equal(buyerRecord(r, chat, "en", now), "");
  assert.match(buyerRecord(r, good, "km", now), /ដបទឹក/);
});

test("answer and reuse records are strict and stay out of the reply log", () => {
  const ok = { ...base, supplier: "Buyer", stage: "Brief", brief: answers };
  assert.ok(entry.safeParse(ok).success);
  assert.ok(!entry.safeParse({ ...ok, brief: undefined }).success);
  assert.ok(!entry.safeParse({ ...ok, stage: "Lead" }).success);
  assert.ok(!entry.safeParse({ ...ok, total: "5" }).success);
  assert.ok(
    !entry.safeParse({ ...ok, brief: { ...answers, extra: 1 } }).success,
  );
  const reuse = { ...base, supplier: "Shop", stage: "Reuse" };
  assert.ok(entry.safeParse(reuse).success);
  assert.ok(!entry.safeParse({ ...reuse, verified: true }).success);
  const history = [
    brief("KY-1", 1),
    log("KY-1", "Shop", 1, { stage: "Reuse" }),
  ];
  assert.equal(current(history).length, 0);
  const r = request("KY-1");
  r.research.leads = [];
  assert.equal(catalog([r], history).length, 0);
});

test("one list holds every supplier, with the next message for each", () => {
  const r = request("KY-1");
  const list = (h, inbox = [r]) =>
    deskSuppliers(r, h, supplierMemory(inbox, h, now), now);
  const find = (name, h, inbox) =>
    list(h, inbox).find((s) => s.supplier === name);
  const match = (supplier, items) =>
    log("KY-1", supplier, 1, { stage: "Match", items });
  const contact = {
    stage: "Contact",
    contact: { email: null, telegram: "@found_one" },
  };

  // Research, a supplier the owner added, and one from an earlier request.
  const old = request("KY-0");
  old.research.leads = [{ ...lead, supplier: "Earlier", telegram: "@earlier" }];
  const added = [match("Found", ["Bottle"]), log("KY-1", "Found", 1, contact)];
  const history = [...added, offer("KY-0", "Earlier", -5)];
  const rows = list(history, [r, old]);
  assert.deepEqual(
    rows.map((s) => [s.supplier, s.state, s.lead.telegram, s.lines]),
    [
      ["Earlier", "Not asked", "@earlier", [1]],
      ["Shop", "Not asked", "@shop_one", [1]],
      ["Found", "Not asked", "@found_one", [1]],
    ],
  );
  // The owner's own item list outranks research.
  assert.deepEqual(find("Shop", [match("Shop", [])]).lines, []);

  // Ask for the price first time, even before the buyer has answered.
  assert.equal(nextMessage(find("Shop", [])), "quote");
  const ready = [brief("KY-1", 1)];
  const shop = find("Shop", ready);
  assert.equal(nextMessage(shop), "quote");
  const text = messageText("quote", r, ready, shop, "en");
  assert.match(text, /Bottle: 100 pcs[\s\S]*How much is one/);
  assert.doesNotMatch(text, /Secret NGO|Dara|certificate/i);

  // After any first message, follow up.
  const quoted = [
    ...ready,
    log("KY-1", "Shop", 9, {
      ...sent,
      sent: { ...sent.sent, message: "quote" },
    }),
  ];
  assert.equal(nextMessage(find("Shop", quoted)), "follow");
  assert.equal(find("Shop", quoted).state, "Waiting");
  // Only a price that is not in writing yet needs confirming.
  for (const written of [true, false]) {
    const h = [...quoted, offer("KY-1", "Shop", 9.5, { written })];
    const draft = messageText("confirm", r, h, find("Shop", h), "en");
    assert.equal(draft === "", written);
  }
});

test("a closed supplier leaves every request until it is opened again", () => {
  const r = request("KY-1");
  const shut = (d, closed) =>
    log("KY-2", "SHOP ", d, { stage: "Closed", closed });
  const state = (h) =>
    deskSuppliers(r, h, new Map(), now).find((s) => s.key === "shop")?.state;
  const priced = [offer("KY-1", "Shop", 2)];
  assert.equal(state([...priced, shut(3, true)]), "Closed");
  assert.equal(shortlist(r, [...priced, shut(3, true)], now)[0].rows.length, 0);
  // The latest word wins, in any order.
  const reopened = [shut(4, false), ...priced, shut(3, true)];
  assert.notEqual(state(reopened), "Closed");
  assert.equal(shortlist(r, reopened, now)[0].rows.length, 1);
});

test("a poor fit leaves only its own request, and its items stay", () => {
  const poor = (d, fit) =>
    log("KY-1", "SHOP ", d, { stage: "Fit", fit, items: [] });
  const find = (reference, h) =>
    deskSuppliers(request(reference), h, new Map(), now).find(
      (s) => s.key === "shop",
    );
  const priced = [offer("KY-1", "Shop", 2), offer("KY-2", "Shop", 2)];
  const out = [...priced, poor(3, false)];
  assert.equal(find("KY-1", out).state, "Not a fit");
  assert.deepEqual(find("KY-1", out).lines, find("KY-1", priced).lines);
  assert.equal(find("KY-2", out).state, find("KY-2", priced).state);
  const rows = (reference, h) =>
    shortlist(request(reference), h, now)[0].rows.length;
  assert.equal(rows("KY-1", out), 0);
  assert.equal(rows("KY-2", out), 1);
  assert.equal(rows("KY-1", [poor(4, true), ...out]), 1);
});

test("an item list is strict and is never a supplier reply", () => {
  const ok = { ...base, supplier: "Shop", stage: "Match", items: ["Bottle"] };
  assert.ok(entry.safeParse(ok).success);
  assert.ok(!entry.safeParse({ ...ok, items: undefined }).success);
  assert.ok(!entry.safeParse({ ...ok, stage: "Lead" }).success);
  assert.ok(!entry.safeParse({ ...ok, total: "5" }).success);
  assert.equal(current([{ entry: ok }]).length, 0);
  assert.equal(
    followUps(request("KY-1"), [log("KY-1", "Shop", 1, ok)]).length,
    0,
  );
});
