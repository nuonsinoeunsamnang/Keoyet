import assert from "node:assert/strict";
import test from "node:test";
import {
  attachmentObjectKeys,
  hasPendingMigrations,
  healthForRelease,
  runWithRollback,
} from "./release.mjs";
import { runSmoke } from "./smoke.mjs";

test("hasPendingMigrations detects new or unknown migration state", () => {
  assert.equal(hasPendingMigrations([], []), false);
  assert.equal(
    hasPendingMigrations(["0000.sql", "0001.sql"], ["0000.sql", "0001.sql"]),
    false,
  );
  assert.equal(
    hasPendingMigrations(["0000.sql", "0001.sql"], ["0000.sql"]),
    true,
  );
  assert.equal(hasPendingMigrations(["0000.sql"], null), true);
});

test("healthForRelease blocks database/storage failures but warns on stale_job only", () => {
  assert.deepEqual(healthForRelease(200, { ok: true, failed: [] }), {
    ok: true,
    warning: "",
    reason: "",
  });
  const stale = healthForRelease(503, { ok: false, failed: ["stale_job"] });
  assert.equal(stale.ok, true);
  assert.match(stale.warning, /2 hours/);
  assert.equal(
    healthForRelease(503, { ok: false, failed: ["database"] }).ok,
    false,
  );
  assert.equal(
    healthForRelease(503, { ok: false, failed: ["stale_job", "storage"] }).ok,
    false,
  );
  assert.equal(healthForRelease(502, null).ok, false);
  assert.equal(healthForRelease(500, { ok: true, failed: [] }).ok, false);
});

test("runWithRollback reverts only when no migration was applied", async () => {
  let rolled = 0;
  await runWithRollback({
    verify: async () => {},
    migrationsChanged: false,
    rollback: async () => {
      rolled++;
    },
  });
  assert.equal(rolled, 0);

  const logs = [];
  await assert.rejects(
    runWithRollback({
      verify: async () => {
        throw Error("smoke failed");
      },
      migrationsChanged: false,
      rollback: async () => {
        rolled++;
      },
      log: (m) => logs.push(m),
    }),
    /smoke failed/,
  );
  assert.equal(rolled, 1);
  assert.match(logs[0], /rolled back/);

  const migLogs = [];
  await assert.rejects(
    runWithRollback({
      verify: async () => {
        throw Error("post-migration fail");
      },
      migrationsChanged: true,
      rollback: async () => {
        rolled++;
      },
      log: (m) => migLogs.push(m),
    }),
    /post-migration fail/,
  );
  assert.equal(rolled, 1);
  assert.match(migLogs[0], /migrations/);

  await assert.rejects(
    runWithRollback({
      verify: async () => {
        throw Error("original");
      },
      migrationsChanged: false,
      rollback: async () => {
        throw Error("rollback boom");
      },
      log: () => {},
    }),
    /original/,
  );
});

test("attachmentObjectKeys keeps only valid inquiry attachment keys", () => {
  const hash = "a".repeat(64);
  assert.deepEqual(
    attachmentObjectKeys([
      { path: "/api/attachment/" + hash },
      { path: "/api/attachment/bad" },
      { path: "../secret" },
      {},
    ]),
    ["inquiries/" + hash],
  );
  assert.deepEqual(attachmentObjectKeys(null), []);
});

test("runSmoke verifies intake receipt, CORS and private desk", async () => {
  const fake = (cors = "https://keoyet.com", pilotStatus = 401, ref = "KY-0123456789") =>
    async (url) => {
      if (String(url).endsWith("/api/requests"))
        return new Response(JSON.stringify({ reference: ref }), {
          status: 200,
          headers: { "access-control-allow-origin": cors },
        });
      return new Response(null, { status: pilotStatus });
    };
  assert.deepEqual(await runSmoke({ origin: "https://ex.test", fetchImpl: fake() }), {
    reference: "KY-0123456789",
  });
  await assert.rejects(
    runSmoke({ origin: "https://ex.test", fetchImpl: fake("https://evil.test") }),
    /Intake failed/,
  );
  await assert.rejects(
    runSmoke({ origin: "https://ex.test", fetchImpl: fake("https://keoyet.com", 200) }),
    /inbox is open/,
  );
});
