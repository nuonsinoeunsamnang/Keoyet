import { Miniflare } from "miniflare";
import fs from "node:fs";
import assert from "node:assert/strict";
const owner = "test@example.test";
const mf = new Miniflare({
  modules: [
    "index.js",
    ...fs
      .readdirSync("dist/server", { recursive: true })
      .filter((f) => f.endsWith(".js") && f !== "index.js"),
  ].map((f) => ({ type: "ESModule", path: "dist/server/" + f })),
  modulesRoot: "dist/server",
  modulesRules: [{ type: "ESModule", include: ["**/*.js"], fallthrough: true }],
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  bindings: { PILOT_OWNER_EMAIL: owner },
});
try {
  const db = await mf.getD1Database("DB");
  for (const f of fs
    .readdirSync("drizzle")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    for (const sql of fs
      .readFileSync("drizzle/" + f, "utf8")
      .split("--> statement-breakpoint"))
      await db.prepare(sql.trim()).run();
  const origin = "https://example.test",
    url = origin + "/api/pilot",
    headers = {
      "oai-authenticated-user-id": "mock-local",
      "oai-authenticated-user-email": owner,
    };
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
        "oai-authenticated-user-email": "other@example.test",
      },
    },
    403,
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
  body.set("attachment", new Blob(["%PDF-1.5 test"]), "sample.pdf");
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
  assert.equal(
    await (await check(origin + inbox[0].files[0].path, {}, 200)).text(),
    "%PDF-1.5 test",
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
  console.log(
    "PASS: anonymous and nonowner denied, PDF-only submission, inbox, download, supplier log, history",
  );
} finally {
  await mf.dispose();
}
