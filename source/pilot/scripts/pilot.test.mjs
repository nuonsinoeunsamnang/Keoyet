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
