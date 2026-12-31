import { draftInquiry } from "../lib/research.ts";
import { buyerDocument, shortlist } from "../lib/shortlist.ts";
import { generateKeyPair } from "jose";
import fs from "node:fs";
import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import { owner, researchToken, startWorker } from "./local.mjs";
const { mf, db, signIn } = await startWorker();
try {
  const origin = "https://example.test",
    url = origin + "/api/pilot",
    headers = { cookie: await signIn(owner) };
  const check = async (url, options, status) => {
    const res = await mf.dispatchFetch(url, options);
    if (res.status !== status)
      throw Error(res.status + " " + (await res.text()).slice(0, 300));
    return res;
  };
  await check(url, {}, 401);
  await check(
    url,
    {
      headers: {
        ...headers,
        cookie: await signIn("other@example.test"),
      },
    },
    403,
  );
  // Forged, expired and misdirected sign-ins are all anonymous.
  const forger = (await generateKeyPair("RS256")).privateKey;
  for (const bad of [
    { cookie: await signIn(owner, {}, forger) },
    { cookie: await signIn(owner, { audience: "another-app" }) },
    { cookie: await signIn(owner, { issuer: "https://evil.test" }) },
    { cookie: await signIn(owner, { expires: "-5m" }) },
    { "x-keoyet-verified-email": owner },
    { "oai-authenticated-user-id": "1", "oai-authenticated-user-email": owner },
  ])
    await check(url, { headers: bad }, 401);
  const speechPost = {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ lang: "km", text: "សួស្តី" }),
  };
  await check(url + "?voice=1", speechPost, 401);
  await check(
    url + "?voice=1",
    {
      ...speechPost,
      headers: {
        ...speechPost.headers,
        ...headers,
        cookie: await signIn("other@example.test"),
      },
    },
    403,
  );
  await check(
    url + "?voice=1",
    {
      ...speechPost,
      headers: {
        ...speechPost.headers,
        ...headers,
        origin: "https://other.test",
      },
    },
    403,
  );
  await check(
    url + "?voice=1",
    { ...speechPost, headers: { ...speechPost.headers, ...headers } },
    503,
  );
  const body = new FormData();
  for (const [k, v] of Object.entries({
    submissionId: crypto.randomUUID(),
    name: "Test",
    contact: owner,
    organization: "",
    locale: "en",
    description: "",
    delivery: "",
    neededBy: "",
  }))
    body.set(k, v);
  const pdf = process.env.SYNTHETIC_PDF
    ? fs.readFileSync(process.env.SYNTHETIC_PDF)
    : Buffer.from("%PDF-1.5 test");
  body.set("attachment", new Blob([pdf]), "sample.pdf");
  // A real tender: many files, old Word, a ZIP and types nobody planned for.
  for (const name of [
    "TOR.DOC",
    "all.zip",
    "old.xls",
    "photo.heic",
    "voice.m4a",
    "ទំនិញ".repeat(60) + ".docx",
  ])
    body.append("attachment", new Blob(["any content"]), name);
  const form = new Response(body);
  const { reference } = await (
    await check(
      origin + "/api/requests",
      {
        method: "POST",
        headers: {
          origin: "https://keoyet.com",
          "Content-Type": form.headers.get("content-type"),
        },
        body: await form.arrayBuffer(),
      },
      200,
    )
  ).json();
  const fetchData = async () =>
    await (await check(url, { headers }, 200)).json();
  const { inbox } = await fetchData();
  assert.equal(inbox[0].reference, reference);
  assert.equal(inbox[0].files[0].name, "sample.pdf");
  assert.equal(inbox[0].files.length, 7);
  assert.match(inbox[0].files[6].name, /ទំនិញ\.docx$/);
  const original = origin + inbox[0].files[0].path;
  await check(original, {}, 404);
  await check(
    original,
    {
      headers: {
        ...headers,
        cookie: await signIn("wrong@example.test"),
      },
    },
    404,
  );
  assert.deepEqual(
    Buffer.from(await (await check(original, { headers }, 200)).arrayBuffer()),
    pdf,
  );
  await check(
    url,
    {
      method: "POST",
      headers: { ...headers, origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        reference,
        id: crypto.randomUUID(),
        entry: {
          supplier: "Shop",
          stage: "Needs details",
          total: "",
          note: "Check availability",
          next: "",
          verified: false,
        },
      }),
    },
    201,
  );
  assert.equal((await fetchData()).history[0].entry.supplier, "Shop");
  const endpoint = origin + "/api/research";
  const job = () =>
    db
      .prepare("SELECT * FROM research_jobs WHERE reference=?")
      .bind(reference)
      .first();
  const key = (await job()).write_key;
  assert.ok(key);
  const scoped = { "X-Research-Reference": reference, "X-Research-Key": key };
  await check(
    original,
    { headers: { ...scoped, "X-Research-Reference": "KY-0000000000" } },
    404,
  );
  await check(
    original,
    { headers: { ...scoped, "X-Research-Key": crypto.randomUUID() } },
    404,
  );
  const bytes = Buffer.from(
    await (await check(original, { headers: scoped }, 200)).arrayBuffer(),
  );
  assert.deepEqual(bytes, pdf);
  assert.equal(inbox[0].queued, 1);
  assert.ok(!JSON.stringify(inbox).includes(key));
  // Research access sees the waiting job, never who the buyer is.
  await check(endpoint, {}, 401);
  await check(endpoint, { headers }, 401);
  await check(endpoint, { headers: { authorization: "Bearer wrong" } }, 401);
  const queue = await (
    await check(
      endpoint,
      { headers: { authorization: "Bearer " + researchToken } },
      200,
    )
  ).json();
  assert.equal(queue.jobs[0].write_key, key);
  assert.equal(queue.jobs[0].reference, reference);
  assert.ok(!JSON.stringify(queue).includes(owner));
  await check(
    url,
    { headers: { authorization: "Bearer " + researchToken } },
    401,
  );
  const report = {
    items: [
      {
        name: "Sample",
        quantity: 5,
        unit: "sets",
        specs: "Red",
        terms: ["Sample"],
        evidence: "Page 1",
      },
    ],
    leads: [],
    questions: ["Confirm delivery."],
  };
  const send = (key, report, status) =>
    check(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reference, report, write_key: key }),
      },
      status,
    );
  await send(undefined, report, 401);
  await send(crypto.randomUUID(), report, 403);
  await send(key, {}, 422);
  await send(key, report, 204);
  await send(key, report, 403);
  await check(original, { headers: scoped }, 404);
  const saved = (await fetchData()).inbox[0];
  assert.deepEqual(saved.research, report);
  assert.equal(saved.queued, 0);
  assert.equal((await job()).write_key, null);
  const upgrade = (timestamp, id = body.get("submissionId"), status = 204, token = researchToken) =>
    check(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && { authorization: "Bearer " + token }),
        },
        body: JSON.stringify({
          prepare: true,
          reference,
          submissionId: id,
          upgradeFrom: timestamp,
        }),
      },
      status,
    );
  await upgrade(saved.checkedAt, body.get("submissionId"), 401, null);
  await upgrade(saved.checkedAt, crypto.randomUUID());
  assert.equal((await job()).write_key, null);
  await upgrade(saved.checkedAt);
  const key2 = (await job()).write_key;
  assert.ok(key2 && key2 !== key);
  await upgrade(saved.checkedAt);
  assert.equal((await job()).write_key, key2);
  const picture = {
    line: 1,
    label: "Sample",
    data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  };
  if (process.env.SYNTHETIC_PDF) {
    const { execFileSync } = await import("node:child_process");
    const tmp = fs.mkdtempSync("/tmp/keoyet-fixture-");
    try {
      execFileSync("pdfimages", ["-png", "-", tmp + "/item"], { input: bytes });
      const data = execFileSync("python3", [
        "-B",
        "-c",
        "from operations.research_io import clean_photo; import sys; sys.stdout.buffer.write(clean_photo(sys.argv[1],80000))",
        tmp + "/item-000.png",
      ]);
      assert.ok(data.length > 100 && data.length <= 80000);
      picture.data = "data:image/jpeg;base64," + data.toString("base64");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  await send(
    key2,
    {
      ...report,
      version: 2,
      items: [
        {
          ...report.items[0],
          khmer: { name: "គំរូ", unit: "ឈុត", specs: "ពណ៌ក្រហម" },
        },
      ],
      leads: [
        {
          supplier: "Shop",
          email: null,
          telegram: null,
          matches: [
            {
              basis: "shop",
              line: 1,
              url: "https://shop.example.test/",
              listing: "Office supplies",
              check: "Can you supply five sets?",
              checkKm: "តើមានប្រាំឈុតទេ?",
            },
          ],
        },
      ],
      photos: [picture],
    },
    204,
  );
  const next = (await fetchData()).inbox[0];
  await upgrade(next.checkedAt);
  assert.equal((await job()).write_key, null);
  assert.ok(!JSON.stringify(next).includes("base64"));
  // Photos must live in R2 rather than inline base64 inside D1 JSON.
  assert.ok(!(await job()).report.includes("base64"));
  assert.equal(JSON.parse((await job()).photo_keys).length, 1);
  const copiesWithPhotos = await db
    .prepare("SELECT report FROM research_copies WHERE reference=?")
    .bind(reference)
    .all();
  assert.ok(copiesWithPhotos.results.every((c) => !c.report.includes("base64")));
  const imageUrl = origin + next.research.photos[0].data;
  await check(imageUrl, {}, 401);
  await check(
    imageUrl,
    {
      headers: {
        ...headers,
        cookie: await signIn("other@example.test"),
      },
    },
    403,
  );
  const img = await check(imageUrl, { headers }, 200);
  assert.equal(
    img.headers.get("Content-Type"),
    process.env.SYNTHETIC_PDF ? "image/jpeg" : "image/png",
  );
  // Read the streamed R2 response body right away rather than holding it open across later requests.
  const imgBytes = Buffer.from(await img.arrayBuffer());
  assert.match(
    draftInquiry(next.research.leads[0], next.research.items, "km"),
    /គំរូ/,
  );
  const price = {
    kind: "Paid",
    currency: "KHR",
    unitPrice: 5000,
    date: "2025-12-01",
    quantity: 5,
    unit: "set",
    item: "Sample",
    specs: "Red",
    terms: "Delivered",
  };
  await check(
    url,
    {
      method: "POST",
      headers: { ...headers, origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        reference,
        id: crypto.randomUUID(),
        entry: {
          supplier: "Shop",
          stage: "Price record",
          price,
          total: "",
          note: "Receipt in private ledger",
          verified: false,
          next: "",
        },
      }),
    },
    201,
  );
  const saveEvent = (entry, status = 201) =>
    check(
      url,
      {
        method: "POST",
        headers: { ...speechPost.headers, ...headers },
        body: JSON.stringify({ reference, id: crypto.randomUUID(), entry }),
      },
      status,
    );
  const event = {
    supplier: "Shop",
    stage: "Outreach",
    verified: false,
    total: "",
    note: "Manual confirmation",
    next: "",
    sent: { channel: "Email", language: "km" },
  };
  await saveEvent(event);
  const contact = {
    supplier: "Shop",
    stage: "Contact",
    verified: false,
    total: "",
    note: "Supplier directory",
    next: "",
    contact: { email: "orders@example.test", telegram: "@example_shop" },
  };
  await saveEvent(
    { ...contact, contact: { email: "bad", telegram: null } },
    400,
  );
  await saveEvent(
    { ...contact, contact: { ...contact.contact, phone: "012 345 678" } },
    400,
  );
  await saveEvent({
    ...contact,
    contact: { ...contact.contact, phone: "+85512345678" },
  });
  await saveEvent(contact);
  const correction = {
    supplier: "Shop",
    stage: "Registration",
    verified: false,
    total: "",
    note: "Saw the certificate",
    next: "",
    registration: { status: "confirmed", number: "00013678" },
  };
  await saveEvent({ ...correction, note: "" }, 400);
  await saveEvent(correction);
  const shut = {
    ...correction,
    note: "Marked closed.",
    stage: "Closed",
    registration: undefined,
  };
  await saveEvent(shut, 400);
  await saveEvent({ ...shut, closed: true });
  await saveEvent({ ...shut, closed: false });
  const poor = { ...shut, stage: "Fit", fit: false, note: "Not a great fit." };
  await saveEvent(poor, 400);
  const why = { ...poor, items: ["Projector"], reason: "Wrong product" };
  await saveEvent({ ...why, reason: "Rude" }, 400);
  await saveEvent({ ...why, fit: true }, 400);
  await saveEvent(why);
  // Research learns from the owner's corrections.
  const learned = await (
    await check(
      origin + "/api/research",
      { headers: { authorization: "Bearer " + researchToken } },
      200,
    )
  ).json();
  const [ruled] = learned.suppliers.filter((x) => x.stage === "Fit");
  assert.equal(ruled.reason, "Wrong product");
  assert.deepEqual(ruled.items, ["Projector"]);
  assert.ok(ruled.reference);
  assert.ok(learned.suppliers.some((x) => x.registration?.status));
  await saveEvent({ ...why, fit: true, reason: undefined });
  const answers = {
    supplier: "Buyer",
    stage: "Brief",
    verified: false,
    total: "",
    note: "Quote details updated.",
    next: "",
    brief: {
      delivery: "Phnom Penh",
      neededBy: "",
      payment: "30 days after delivery",
      invoice: "The buyer directly",
      clarified: false,
      items: [],
    },
  };
  await saveEvent({ ...answers, brief: undefined }, 400);
  await saveEvent(answers);
  const quote = {
    supplier: "Shop",
    stage: "Price record",
    verified: false,
    total: "",
    note: "Written quote",
    next: "",
    price: { ...price, kind: "Quoted", market: "Siem Reap", confirmed: true },
  };
  await saveEvent(
    { ...quote, price: { ...quote.price, kind: "Advertised" } },
    400,
  );
  const savedQuote = await (await saveEvent(quote)).json();
  const payment = {
    ...quote,
    note: "Payment receipt",
    price: {
      ...quote.price,
      kind: "Paid",
      unitPrice: 4900,
      quoteId: savedQuote.id,
    },
  };
  await saveEvent({ ...payment, supplier: "Another shop" }, 400);
  await saveEvent(
    { ...payment, price: { ...payment.price, quantity: 50 } },
    400,
  );
  await saveEvent(
    { ...payment, price: { ...payment.price, quoteId: crypto.randomUUID() } },
    400,
  );
  await saveEvent(payment);
  const ledger = (await fetchData()).history;
  assert.deepEqual(ledger.find((h) => h.entry.contact)?.entry, contact);
  assert.deepEqual(ledger.find((h) => h.entry.registration)?.entry, correction);
  assert.deepEqual(ledger.find((h) => h.entry.brief)?.entry, answers);
  assert.deepEqual(ledger.find((h) => h.entry.sent).entry.sent, event.sent);
  assert.deepEqual(
    ledger.find((h) => h.entry.price?.kind === "Quoted").entry.price,
    quote.price,
  );
  assert.deepEqual(
    ledger.find((h) => h.entry.price?.kind === "Paid" && !h.entry.price.quoteId)
      ?.entry.price,
    price,
  );
  assert.deepEqual(
    ledger.find((h) => h.entry.price?.quoteId === savedQuote.id)?.entry,
    payment,
  );
  console.log(
    "PASS: contacts, answers, corrections and linked payments persist",
  );
  assert.equal(
    imgBytes.toString("base64"),
    picture.data.split(",")[1],
  );
  // Verify dual-read: a legacy row with inline base64 photo still serves through ?photo=.
  const legacyWithInline = {
    ...next.research,
    photos: [picture],
  };
  await db
    .prepare("UPDATE research_jobs SET report=?, photo_keys=NULL WHERE reference=?")
    .bind(JSON.stringify(legacyWithInline), reference)
    .run();
  const legacyImg = await check(origin + next.research.photos[0].data, { headers }, 200);
  assert.equal(
    Buffer.from(await legacyImg.arrayBuffer()).toString("base64"),
    picture.data.split(",")[1],
  );
  // Replay the old report in isolated storage. Photo repair must not reset
  // the existing supplier information, matching timestamp or quote eligibility.
  const legacy = {
    items: report.items,
    questions: report.questions,
    leads: next.research.leads,
  };
  await db
    .prepare("UPDATE research_jobs SET report=?, photo_keys=NULL WHERE reference=?")
    .bind(JSON.stringify(legacy), reference)
    .run();
  await upgrade(next.checkedAt);
  const repairKey = (await job()).write_key;
  const repair = (photos, code, at = next.checkedAt) =>
    check(
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference,
          write_key: repairKey,
          photoFor: at,
          photos,
        }),
      },
      code,
    );
  await repair([{ ...picture, line: 2 }], 422);
  await repair([picture], 403, "2020-01-01T00:00:00Z");
  await repair([picture], 204);
  await repair([picture], 403);
  await upgrade(next.checkedAt);
  assert.equal((await job()).write_key, null);
  const fixed = (await fetchData()).inbox[0];
  assert.deepEqual(fixed.research.leads, legacy.leads);
  assert.deepEqual(fixed.research.photoLines, [1]);
  assert.equal(fixed.checkedAt, next.checkedAt);
  await check(origin + fixed.research.photos[0].data, { headers }, 200);
  console.log(
    "PASS: image-only upgrade preserves offers and leads, refuses stale writes and repeats",
  );
  // Papers and offers, with the supplier's own files, through to the shortlist.
  const attach = async (entry, files, status, extra = {}, id, also) => {
    const form = new FormData();
    form.set(
      "update",
      JSON.stringify({
        reference,
        id: id ?? crypto.randomUUID(),
        entry,
        also,
      }),
    );
    for (const [name, bytes] of files)
      form.append("file", new Blob([bytes]), name);
    const encoded = new Response(form);
    return check(
      url,
      {
        method: "POST",
        headers: {
          ...headers,
          origin,
          "Content-Type": encoded.headers.get("content-type"),
          ...extra,
        },
        body: await encoded.arrayBuffer(),
      },
      status,
    );
  };
  const bucket = await mf.getR2Bucket("BUCKET");
  const count = async () => (await bucket.list()).objects.length;
  const base = { supplier: "Shop", total: "", verified: false, next: "" };
  const year = new Date(Date.now() + 7 * 3600000).getUTCFullYear();
  const paper = (kind, extra = {}) => ({
    ...base,
    stage: "Paper",
    note: "private note",
    paper: { kind, status: "Received", ...extra },
  });
  const scan = ["certificate.pdf", Buffer.from("%PDF-1.5 certificate")];
  const before = await count();
  await saveEvent(paper("Registration"), 400);
  await attach(paper("Registration"), [["quote.pdf", "MZ program"]], 400);
  await attach(paper("Registration"), [scan], 403, {
    origin: "https://other.test",
  });
  await attach(paper("Registration"), [scan], 403, {
    cookie: await signIn("other@example.test"),
  });
  await saveEvent(
    { ...paper("VAT", { status: "None" }), files: [{ name: "x" }] },
    400,
  );
  assert.equal(await count(), before);
  const id = crypto.randomUUID();
  const kept = await (
    await attach(paper("Registration"), [scan], 201, {}, id)
  ).json();
  await attach(paper("Registration"), [scan], 409, {}, id);
  assert.equal(await count(), before + 1);
  const proof = origin + kept.entry.files[0].path;
  await check(proof, {}, 404);
  await check(
    proof,
    {
      headers: {
        ...headers,
        cookie: await signIn("other@example.test"),
      },
    },
    404,
  );
  assert.deepEqual(
    Buffer.from(await (await check(proof, { headers }, 200)).arrayBuffer()),
    scan[1],
  );
  await saveEvent(
    paper("Registration", {
      status: "Checked",
      checkedOn: year + "-01-01",
      method: "Registry",
    }),
  );
  await attach(paper("Patent tax", { year }), [scan], 201);
  await saveEvent(paper("Patent tax", { year: year + 1 }), 400);
  await saveEvent(paper("VAT", { status: "None" }));
  await attach(
    {
      ...base,
      stage: "Offer",
      note: "private note",
      offer: {
        line: 1,
        item: "Sample",
        quantity: 5,
        unit: "sets",
        unitPrice: 25,
        currency: "USD",
        vat: "Not charged",
        delivery: "3 days",
        payment: "30 days",
        written: true,
      },
    },
    [["reply.png", Buffer.from(picture.data.split(",")[1], "base64")]],
    201,
  );
  const filled = await fetchData();
  const [line] = shortlist(filled.inbox[0], filled.history);
  assert.equal(line.ready, 1);
  const document = buyerDocument(filled.inbox[0], filled.history, "en");
  assert.match(document, /Registration checked/);
  assert.doesNotMatch(document, /private note|certificate\.pdf|attachment/);
  console.log(
    "PASS: private supplier papers, evidence rule, per-item offer and buyer shortlist",
  );
  // One reply saves its words, papers and prices together, or nothing at all.
  const reply = (also, status, files = [scan], id) => {
    const entry = { ...base, supplier: "Store B", note: "We have it" };
    return attach(
      { ...entry, stage: "Needs details" },
      files,
      status,
      {},
      id,
      also.map((x) => ({ id: crypto.randomUUID(), entry: { ...entry, ...x } })),
    );
  };
  const offered = {
    stage: "Offer",
    offer: {
      line: 1,
      item: "Sample",
      quantity: 5,
      unit: "sets",
      unitPrice: 20,
      currency: "USD",
      vat: "Included",
      delivery: "2 days",
      payment: "On delivery",
      written: true,
    },
  };
  const certificate = {
    stage: "Paper",
    paper: { kind: "Registration", status: "Received" },
  };
  const size = (await fetchData()).history.length;
  await reply([certificate, { ...offered, offer: undefined }], 400);
  await reply([certificate, offered], 400, []);
  await reply(
    [{ stage: "Price record", price: { ...price, date: "2025-12-01" } }],
    400,
  );
  assert.equal((await fetchData()).history.length, size);
  const once = crypto.randomUUID();
  const both = await (
    await reply([certificate, offered], 201, [scan], once)
  ).json();
  await reply([certificate, offered], 409, [scan], once);
  assert.equal((await fetchData()).history.length, size + 3);
  assert.equal(both.id, once);
  // The files prove the reply and the certificate, not the price.
  const [certified, priced] = both.also;
  assert.deepEqual(certified.entry.files, both.entry.files);
  assert.equal(priced.entry.files, undefined);
  console.log(
    "PASS: a reply with papers and prices is saved whole or not at all",
  );
  const registration = {
    status: "confirmed",
    number: "00012345",
    name: "SHOP CO., LTD.",
    url: "https://register.example.test/entry",
    basis: ["phone"],
    checkedOn: "2026-12-24",
  };
  const recheck = (
    status,
    checks,
    token = researchToken,
    completed = next.checkedAt,
  ) =>
    check(
      origin + "/api/research",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && { authorization: "Bearer " + token }),
        },
        body: JSON.stringify({ reference, completed, registrations: checks }),
      },
      status,
    );
  const known = [{ supplier: "Shop", registration }];
  await recheck(401, known, null);
  await recheck(401, known, "wrong");
  await recheck(422, [{ supplier: "Stranger", registration }]);
  await recheck(422, [
    { supplier: "Shop", registration: { ...registration, basis: [] } },
  ]);
  await recheck(409, known, researchToken, new Date(0).toISOString());
  const unchecked = (await fetchData()).inbox[0];
  await recheck(204, known);
  const checked = (await fetchData()).inbox[0];
  assert.deepEqual(checked.research.leads[0].registration, registration);
  delete checked.research.leads[0].registration;
  assert.deepEqual(checked, unchecked);
  console.log(
    "PASS: register checks need the research token, a known supplier and evidence, and change nothing else",
  );
  {
    const add = (
      status,
      leads,
      token = researchToken,
      completed = next.checkedAt,
    ) =>
      check(
        origin + "/api/research",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token && { authorization: "Bearer " + token }),
          },
          body: JSON.stringify({ reference, completed, leads }),
        },
        status,
      );
    const existing = (await fetchData()).inbox[0].research.leads[0];
    const found = {
      ...existing,
      supplier: 'New "Shop" ហាង',
      phone: "+85512999001",
      telegram: "@new_shop_test",
      email: null,
      registration,
    };
    await attach(
      {
        ...base,
        supplier: "Added by hand",
        stage: "Contact",
        note: "Market",
        contact: { phone: "+85512999002", telegram: null, email: null },
      },
      [],
      201,
    );
    const before = await fetchData();
    await add(401, [found], null);
    await add(422, []);
    await add(422, [{ ...found, supplier: existing.supplier }]);
    await add(422, [{ ...found, phone: "+85512999002" }]);
    await add(422, [
      { ...found, matches: [{ ...found.matches[0], line: 99 }] },
    ]);
    await add(409, [found], researchToken, new Date(0).toISOString());
    assert.deepEqual(await fetchData(), before);
    await add(204, [found]);
    await add(422, [found]);
    // A second addition still works after names with quotes and Khmer.
    await add(204, [
      { ...found, supplier: "Second", phone: null, telegram: "@second_test" },
    ]);
    const after = await fetchData();
    assert.deepEqual(after.history, before.history);
    assert.deepEqual(after.inbox[0].research.leads.splice(-2)[0], found);
    assert.deepEqual(after.inbox, before.inbox);
    console.log(
      "PASS: research adds new suppliers to finished research once, and changes nothing else",
    );
  }
  {
    const both = (en) => ({ en, km: "ខ្មែរ" });
    const job = {
      goal: both("Keep hands safe"),
      needs: [{ name: both("Thick"), why: both("Glass"), ask: both("Thick?") }],
    };
    const set = (status, needs, token = researchToken) =>
      check(
        origin + "/api/research",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token && { authorization: "Bearer " + token }),
          },
          body: JSON.stringify({
            reference,
            completed: next.checkedAt,
            needs,
          }),
        },
        status,
      );
    const before = await fetchData();
    await set(401, [{ line: 1, job }], null);
    await set(422, []);
    await set(422, [{ line: 99, job }]);
    await set(422, [{ line: 1, job: { ...job, needs: [] } }]);
    assert.deepEqual(await fetchData(), before);
    await set(204, [{ line: 1, job }]);
    const after = await fetchData();
    assert.deepEqual(after.inbox[0].research.items[0].job, job);
    delete after.inbox[0].research.items[0].job;
    assert.deepEqual(after, before);
    console.log("PASS: an item's job is added to finished research, alone");
  }
  {
    const quote = {
      reference,
      completed: next.checkedAt,
      id: crypto.randomUUID(),
      supplier: " shop ",
      reply: "Quotation 301",
      offers: [
        {
          line: 1,
          quantity: 5,
          unitPrice: 4.25,
          currency: "USD",
          vat: "Included",
          delivery: "Phnom Penh",
          payment: "",
          written: true,
          differs: "Thinner",
        },
      ],
    };
    const send = async (status, over = {}, token = researchToken, file) => {
      const form = new FormData();
      form.set("quote", JSON.stringify({ ...quote, ...over }));
      form.append("file", new Blob([file ?? "%PDF quote"]), "quote.pdf");
      const encoded = new Response(form);
      await check(
        origin + "/api/quotes",
        {
          method: "POST",
          headers: {
            "Content-Type": encoded.headers.get("content-type"),
            ...(token && { authorization: "Bearer " + token }),
          },
          body: await encoded.arrayBuffer(),
        },
        status,
      );
    };
    const before = await fetchData();
    const [offer] = quote.offers;
    await send(401, {}, null);
    await send(401, {}, "wrong");
    await send(409, { completed: new Date(0).toISOString() });
    for (const over of [
      { supplier: "Stranger" },
      { supplier: "Buyer" },
      { offers: [{ ...offer, line: 99 }] },
      { offers: [offer, offer] },
      { offers: [offer, { ...offer, model: "Large" }] },
      { offers: [1, 2].map(() => ({ ...offer, model: "Large" })) },
      { offers: [{ ...offer, out: true }] },
      { offers: [{ ...offer, unchecked: false }] },
      { offers: [{ ...offer, unitPrice: 0 }] },
      { declined: true },
      { entry: {} },
    ])
      await send(422, over);
    await send(422, {}, researchToken, "MZ program");
    assert.deepEqual(await fetchData(), before);
    await send(201);
    await send(409);
    const after = await fetchData();
    assert.deepEqual(after.inbox, before.inbox);
    assert.equal(after.history.length, before.history.length + 2);
    const added = after.history.filter(
      (u) => !before.history.some((b) => b.id === u.id),
    );
    const reply = added.find((u) => u.id === quote.id).entry;
    const price = added.find((u) => u.entry.offer).entry;
    assert.equal(reply.supplier, "Shop");
    assert.equal(price.offer.unchecked, true);
    assert.equal(price.offer.item, after.inbox[0].research.items[0].name);
    await check(origin + reply.files[0].path, { headers }, 200);
    await check(origin + reply.files[0].path, {}, 404);
    // Photo, proof and questions are added later without touching the price.
    const late = async (status, about, over = {}) => {
      const form = new FormData();
      const { offers, reply, ...rest } = quote;
      form.set(
        "quote",
        JSON.stringify({
          ...rest,
          id: crypto.randomUUID(),
          proofs: [{ said: "Voice note, 1 Jan", about }],
          ...over,
        }),
      );
      form.append("file", new Blob(["picture"]), "goods.jpg");
      form.append("file", new Blob(["0123456789"]), "voice.m4a");
      form.append("file", new Blob(["<script>"]), "page.html");
      const encoded = new Response(form);
      await check(
        origin + "/api/quotes",
        {
          method: "POST",
          headers: {
            "Content-Type": encoded.headers.get("content-type"),
            authorization: "Bearer " + researchToken,
          },
          body: await encoded.arrayBuffer(),
        },
        status,
      );
    };
    const about = { line: 1, photo: 0, proof: { file: 1, unitPrice: 4.25 } };
    for (const wrong of [
      { line: 1 },
      { ...about, line: 99 },
      { ...about, photo: 1 },
      { ...about, photo: 9 },
      { ...about, proof: { file: 2, unitPrice: 4.25 } },
      { ...about, proof: { file: 1 } },
    ])
      await late(422, wrong);
    await late(422, about, { proofs: [] });
    await late(422, about, { declined: true });
    await late(201, about);
    const { history } = await fetchData();
    assert.equal(history.length, after.history.length + 1);
    const { files } = history.find((u) => u.entry.proof).entry;
    const part = await mf.dispatchFetch(origin + files[1].path, {
      headers: { ...headers, range: "bytes=2-4" },
    });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-type"), "audio/mp4");
    assert.equal(part.headers.get("content-range"), "bytes 2-4/10");
    assert.equal(await part.text(), "234");
    const page = await mf.dispatchFetch(origin + files[2].path, { headers });
    assert.equal(page.headers.get("content-type"), "application/octet-stream");
    await check(origin + files[1].path, { headers: { range: "bytes=0-" } }, 404);
    // The token adds replies here and opens nothing else.
    await check(
      url,
      { headers: { authorization: "Bearer " + researchToken } },
      401,
    );
    console.log(
      "PASS: a quote read by Claude is saved once, with its file, and waits for the owner",
    );
  }
  {
    const shop = {
      supplier: "Old Chat Shop",
      phone: "+85512000111",
      seen: "2026-12-12",
      sells: [
        {
          item: "Water dispenser",
          categories: ["Appliance shops"],
          how: "said",
          note: "Asked by chat",
          price: {
            unitPrice: 91,
            currency: "USD",
            quantity: 40,
            written: false,
            on: "2026-12-12",
          },
        },
      ],
    };
    const remember = (status, book, token = researchToken) =>
      check(
        origin + "/api/research",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token && { authorization: "Bearer " + token }),
          },
          body: JSON.stringify({ book }),
        },
        status,
      );
    const before = await fetchData();
    await remember(401, [shop], null);
    await remember(422, [{ ...shop, sells: [] }]);
    await remember(204, [shop]);
    // The same phone under another name is the same shop.
    await remember(422, [{ ...shop, supplier: "Other name" }]);
    // A later look adds an item and keeps the price.
    const fan = { item: "Fan", categories: ["Appliance shops"], how: "seen", note: "Seen" };
    await remember(204, [
      { supplier: "old chat shop", seen: "2026-12-20", sells: [fan] },
    ]);
    const after = await fetchData();
    assert.equal(after.book.length, 1);
    assert.equal(after.book[0].phone, "+85512000111");
    assert.deepEqual(
      after.book[0].sells.map((g) => [g.item, g.price?.unitPrice]),
      [
        ["Fan", undefined],
        ["Water dispenser", 91],
      ],
    );
    assert.deepEqual({ ...after, book: [] }, { ...before, book: [] });
    console.log(
      "PASS: suppliers from outside a request are remembered, updated and never dropped",
    );
  }
  const patch = {
    method: "PATCH",
    headers: { ...headers, origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      reference,
      completed: next.checkedAt,
      items: [{ ...report.items[0], quantity: 7, specs: "Blue" }],
    }),
  };
  await check(
    endpoint,
    { ...patch, headers: { ...patch.headers, origin: "https://other.test" } },
    403,
  );
  const names = (r) => r.research.leads.map((l) => l.supplier).sort();
  const had = names((await fetchData()).inbox[0]);
  assert.ok(had.length);
  await check(endpoint, patch, 204);
  await check(endpoint, patch, 409);
  await check(imageUrl, { headers }, 404);
  const changed = await fetchData();
  assert.equal(shortlist(changed.inbox[0], changed.history)[0].rows.length, 0);
  assert.equal(changed.inbox[0].research.items[0].khmer, undefined);
  // Asking for more research never removes a supplier, before or after it runs.
  assert.deepEqual(names(changed.inbox[0]), had);
  const more = {
    ...changed.inbox[0].research.leads[0],
    supplier: "Another Shop",
    phone: null,
  };
  await send(
    (await job()).write_key,
    { ...report, items: changed.inbox[0].research.items, leads: [more] },
    204,
  );
  const searched = (await fetchData()).inbox[0];
  assert.deepEqual(names(searched), [...had, "Another Shop"].sort());
  assert.ok(searched.research.items[0].correctedAt);
  // Each change kept what it replaced, and the owner can go back.
  const versions = async () =>
    (
      await check(origin + "/api/pilot?versions=" + reference, { headers }, 200)
    ).json();
  await check(origin + "/api/pilot?versions=" + reference, {}, 401);
  const earlier = await versions();
  assert.equal(earlier[0].suppliers, had.length);
  const restore = (id, code, extra = {}) =>
    check(
      endpoint,
      {
        method: "PATCH",
        headers: {
          ...headers,
          origin,
          "Content-Type": "application/json",
          ...extra,
        },
        body: JSON.stringify({ reference, restore: id }),
      },
      code,
    );
  await restore(earlier[0].id, 403, { origin: "https://other.test" });
  await restore(999999, 404);
  await restore(earlier[0].id, 204);
  assert.deepEqual(names((await fetchData()).inbox[0]), had);
  const undo = await versions();
  assert.equal(undo.length, earlier.length + 1);
  await restore(undo[0].id, 204);
  assert.deepEqual(names((await fetchData()).inbox[0]), names(searched));
  console.log(
    "PASS: legacy upgrade once, private image download, corrections clear stale translations and pictures and keep every supplier, and earlier versions come back",
  );
  {
    // The buyer's page opens with its link alone, and shows nothing private.
    const buyerUrl = origin + "/api/buyer";
    const token = "a1".repeat(32);
    const said = (en) => ({ en, km: "ខ្មែរ " + en });
    const page = {
      token,
      on: true,
      title: said("Check"),
      intro: said("Intro"),
      footer: said("Footer"),
      assumed: [said("Assumed")],
      questions: [
        {
          name: said("Shop chairs"),
          ask: said("Which color?"),
          why: said("Why"),
          photos: [{ file: 0, from: "buyer" }],
          options: [
            { label: said("Green") },
            { label: said("Other"), prompt: said("Which?") },
          ],
        },
      ],
    };
    const savePage = async (entry, status = 201, photo = false) => {
      const update = JSON.stringify({
        reference,
        id: crypto.randomUUID(),
        entry: {
          supplier: "Buyer",
          note: "secret owner note",
          total: "",
          next: "",
          verified: false,
          ...entry,
        },
      });
      const sent = new FormData();
      sent.set("update", update);
      if (photo) sent.append("file", new Blob(["photo"]), "secret-name.jpg");
      const encoded = new Response(sent);
      return (
        await check(
          url,
          {
            method: "POST",
            headers: {
              ...headers,
              origin,
              "Content-Type": photo
                ? encoded.headers.get("content-type")
                : "application/json",
            },
            body: photo ? await encoded.arrayBuffer() : update,
          },
          status,
        )
      ).json();
    };
    const pass = { "x-page-key": token };
    await check(buyerUrl, { headers: pass }, 404);
    await savePage({ stage: "Page", page: { ...page, token: "short" } }, 400);
    const { id: pageId } = await savePage({ stage: "Page", page }, 201, true);
    const anyone = await check(buyerUrl, { headers: pass }, 200);
    assert.match(anyone.headers.get("cache-control"), /no-store/);
    const seen = await anyone.json();
    assert.deepEqual(Object.keys(seen).sort(), [
      "assumed",
      "footer",
      "id",
      "intro",
      "locale",
      "progress",
      "questions",
      "title",
    ]);
    assert.equal(
      seen.questions[0].photos[0].src,
      "data:image/jpeg;base64," + Buffer.from("photo").toString("base64"),
    );
    for (const hidden of [token, reference, owner, "secret", "/api/"])
      assert.ok(!JSON.stringify(seen).includes(hidden), hidden + " leaked");
    // The link opens this page and nothing else.
    for (const wrong of ["", "b2".repeat(32), reference, "%"])
      await check(buyerUrl, { headers: { "x-page-key": wrong } }, 404);
    await check(buyerUrl, {}, 404);
    await check(url, { headers: pass }, 401);
    await check(endpoint, { headers: pass }, 401);
    const respond = (
      over = {},
      status = 201,
      from = {},
      id = crypto.randomUUID(),
    ) =>
      check(
        buyerUrl,
        {
          method: "POST",
          headers: {
            ...pass,
            origin,
            "Content-Type": "application/json",
            ...from,
          },
          body: JSON.stringify({
            id,
            answer: {
              page: pageId,
              picks: [{ question: 0, option: 1, text: "Blue" }],
              note: "",
              ...over,
            },
          }),
        },
        status,
      );
    await respond({}, 404, { "x-page-key": "b2".repeat(32) });
    await respond({}, 403, { origin: "https://evil.test" });
    await respond({ page: crypto.randomUUID() }, 409);
    const pick = { question: 0, option: 1, text: "" };
    for (const picks of [
      [{ ...pick, question: 1 }],
      [{ ...pick, option: 2 }],
      [{ ...pick, text: "x".repeat(501) }],
      [pick, pick],
    ])
      await respond({ picks }, 400);
    await respond({ extra: 1 }, 400);
    await respond({ note: "x".repeat(70000) }, 413);
    const once = crypto.randomUUID();
    await respond({}, 201, {}, once);
    await respond({}, 201, {}, once);
    const answers = (await fetchData()).history.filter((u) => u.entry.answer);
    assert.equal(answers.length, 1);
    assert.equal(answers[0].reference, reference);
    assert.equal(answers[0].entry.answer.picks[0].text, "Blue");
    // Not even the owner's desk can write words in the buyer's name.
    await savePage({ stage: "Answer", answer: answers[0].entry.answer }, 400);
    const back = await (await check(buyerUrl, { headers: pass }, 200)).json();
    assert.equal(back.answer.picks[0].text, "Blue");
    await savePage({ stage: "Page", page: { ...page, on: false } });
    await check(buyerUrl, { headers: pass }, 404);
    await respond({}, 404);
    console.log(
      "PASS: the buyer's link opens one page, saves answers once, hides private data and can be switched off",
    );
  }
  {
    // Verify secondary indexes are used instead of full-table scans on pilot_updates and research_copies.
    const explain = async (query, ...params) =>
      (await db.prepare("EXPLAIN QUERY PLAN " + query).bind(...params).all())
        .results.map((r) => r.detail)
        .join(" | ");
    assert.match(
      await explain(
        "SELECT * FROM pilot_updates WHERE reference=? ORDER BY created DESC",
        reference,
      ),
      /idx_pilot_updates_ref_created/,
    );
    assert.match(
      await explain(
        "SELECT reference FROM pilot_updates WHERE json_extract(entry, '$.page.token') = ?",
        "a1".repeat(32),
      ),
      /idx_pilot_updates_page_token/,
    );
    assert.match(
      await explain(
        "SELECT * FROM pilot_updates WHERE json_extract(entry, '$.stage') IN ('Closed', 'Registration') ORDER BY created DESC",
      ),
      /idx_pilot_updates_stage_created/,
    );
    const buyerPlan = await explain(
      "SELECT * FROM pilot_updates WHERE reference=? OR json_extract(entry, '$.stage') IN ('Closed', 'Registration') ORDER BY created DESC",
      reference,
    );
    assert.doesNotMatch(buyerPlan, /SCAN pilot_updates/);
    assert.match(
      await explain(
        "SELECT id FROM research_copies WHERE reference=? ORDER BY id DESC LIMIT 30",
        reference,
      ),
      /idx_research_copies_ref_id/,
    );
    console.log(
      "PASS: secondary indexes cover buyer lookup, request history, owner decisions and report versions",
    );
  }
  {
    // A large quote reply (1 reply + 20 offers + 20 proofs = 41 rows, 123 bound params)
    // must save atomically without hitting D1's 100-parameter statement limit.
    const bigId = crypto.randomUUID();
    const bigQuote = {
      reference,
      completed: (await job()).completed,
      id: bigId,
      supplier: "Shop",
      reply: "Full catalog reply",
      offers: Array.from({ length: 20 }, (_, i) => ({
        line: 1,
        model: "Model " + (i + 1),
        quantity: 7,
        unitPrice: i + 1,
        currency: "USD",
        vat: "Included",
        delivery: "Phnom Penh",
        payment: "",
        written: true,
      })),
      proofs: Array.from({ length: 20 }, (_, i) => ({
        said: "Message line " + (i + 1),
        about: { line: 1, model: "Model " + (i + 1), proof: { unitPrice: i + 1 } },
      })),
    };
    const bigForm = new FormData();
    bigForm.set("quote", JSON.stringify(bigQuote));
    bigForm.append("file", new Blob(["%PDF catalog"]), "catalog.pdf");
    const bigEncoded = new Response(bigForm);
    await check(
      origin + "/api/quotes",
      {
        method: "POST",
        headers: {
          "Content-Type": bigEncoded.headers.get("content-type"),
          authorization: "Bearer " + researchToken,
        },
        body: await bigEncoded.arrayBuffer(),
      },
      201,
    );
    const savedRows = await db
      .prepare("SELECT COUNT(*) AS n FROM pilot_updates WHERE reference=?")
      .bind(reference)
      .first();
    assert.ok(savedRows.n >= 41);
    // Owner-wide Closed and Registration decisions must still appear in GET /api/research
    // even when more than 500 newer Fit/Offer rows exist.
    const fillerIds = [];
    const inserts = [];
    const future = "2099-01-01T00:00:00.000Z";
    for (let i = 0; i < 505; i++) {
      const fid = crypto.randomUUID();
      fillerIds.push(fid);
      inserts.push(
        db
          .prepare(
            "INSERT INTO pilot_updates (id, reference, created, entry) VALUES (?, ?, ?, ?)",
          )
          .bind(
            fid,
            reference,
            future,
            JSON.stringify({
              supplier: "Filler",
              stage: "Fit",
              fit: false,
              items: ["Sample"],
              note: "Noise " + i,
              total: "",
              next: "",
              verified: false,
            }),
          ),
      );
    }
    await db.batch(inserts);
    try {
      const full = await (
        await check(
          origin + "/api/research",
          { headers: { authorization: "Bearer " + researchToken } },
          200,
        )
      ).json();
      assert.ok(full.suppliers.some((x) => x.stage === "Closed"));
      assert.ok(full.suppliers.some((x) => x.stage === "Registration"));
    } finally {
      await db.batch(
        fillerIds.map((fid) =>
          db.prepare("DELETE FROM pilot_updates WHERE id=?").bind(fid),
        ),
      );
    }
    console.log(
      "PASS: 41-row quote replies save atomically and Closed/Registration survive >500 newer rows",
    );
  }
  assert.equal((await fetchData()).inbox[0].research.items[0].quantity, 7);
  assert.notEqual((await job()).write_key, key);
  console.log(
    "PASS: auto-queue, private readback, invalid writes, one-use key, owner correction and requeue",
  );
  console.log(
    "PASS: anonymous and nonowner denied, PDF-only submission, inbox, download, supplier log, history",
  );
  // Health check reports only pass/fail and failed component names, never PII or counts.
  const healthUrl = origin + "/api/health";
  const okHealth = await check(healthUrl, {}, 200);
  assert.equal(okHealth.headers.get("cache-control"), "no-store");
  assert.equal(okHealth.headers.get("x-robots-tag"), "noindex");
  assert.equal(okHealth.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(await okHealth.json(), { ok: true, failed: [] });
  await check(healthUrl, { method: "POST" }, 404);
  const staleRef = "KY-DEADBEEF01";
  await db.batch([
    db
      .prepare(
        "INSERT INTO sourcing_requests (reference, submission_id, received_at, name, contact, locale, description, attachments) VALUES (?, ?, datetime('now', '-3 hours'), 'Secret Buyer', '@secret', 'en', 'Private text', '[]')",
      )
      .bind(staleRef, crypto.randomUUID()),
    db
      .prepare(
        "INSERT INTO research_jobs (reference, write_key, completed) VALUES (?, ?, NULL)",
      )
      .bind(staleRef, crypto.randomUUID()),
  ]);
  const staleBody = await (await check(healthUrl, {}, 503)).text();
  assert.deepEqual(JSON.parse(staleBody), { ok: false, failed: ["stale_job"] });
  assert.ok(!staleBody.includes(staleRef) && !staleBody.includes("Secret"));
  // Owner re-queues of previously completed requests do not falsely trigger stale_job.
  await db
    .prepare("UPDATE research_jobs SET completed = '2026-12-30T00:00:00.000Z' WHERE reference = ?")
    .bind(staleRef)
    .run();
  assert.deepEqual(await (await check(healthUrl, {}, 200)).json(), {
    ok: true,
    failed: [],
  });
  // Unmigrated DB and missing R2 bucket report database + storage cleanly with 503.
  const broken = new Miniflare({
    modules: [{ type: "ESModule", path: "dist/server/index.js" }],
    modulesRoot: "dist/server",
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
  });
  try {
    const res = await broken.dispatchFetch(healthUrl);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), {
      ok: false,
      failed: ["database", "storage"],
    });
    const saveForm = new FormData();
    for (const [k, v] of Object.entries({
      submissionId: crypto.randomUUID(),
      name: "Buyer",
      contact: "@buyer",
      organization: "",
      locale: "en",
      description: "Private save test",
      delivery: "",
      neededBy: "",
    }))
      saveForm.set(k, v);
    const wrapped = new Response(saveForm);
    const saveRes = await broken.dispatchFetch(origin + "/api/requests", {
      method: "POST",
      headers: { "Content-Type": wrapped.headers.get("content-type") },
      body: await wrapped.arrayBuffer(),
    });
    assert.equal(saveRes.status, 503);
    assert.deepEqual(await saveRes.json(), { error: "unavailable" });
  } finally {
    await broken.dispose();
  }
  console.log("PASS: health check reports ok, stale_job, database and storage without leaks");
} finally {
  await mf.dispose();
}
