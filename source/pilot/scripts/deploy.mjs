// Create anything missing in the Cloudflare account, then release. Safe to rerun.
// Needs CLOUDFLARE_API_TOKEN and PILOT_OWNER_EMAIL. RESEARCH_TOKEN is optional.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import {
  attachmentObjectKeys,
  hasPendingMigrations,
  healthForRelease,
  runWithRollback,
} from "./release.mjs";
import { runSmoke } from "./smoke.mjs";

const name = "keoyet";
const { CLOUDFLARE_API_TOKEN: token, PILOT_OWNER_EMAIL: owner } = process.env;
if (!token || !owner)
  throw Error("Set CLOUDFLARE_API_TOKEN and PILOT_OWNER_EMAIL.");
const base =
  process.env.CLOUDFLARE_API_BASE_URL ?? "https://api.cloudflare.com/client/v4";

async function api(path, { method = "GET", body, missing } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.success) return data.result;
  if (missing?.includes(res.status)) return null;
  const reason = data.errors?.map((e) => e.code + " " + e.message).join("; ");
  throw Error(`${method} ${path}: ${res.status} ${reason ?? ""}`);
}

const accounts = await api("/accounts");
if (accounts.length !== 1)
  throw Error("Limit the API token to one Cloudflare account.");
const account = "/accounts/" + accounts[0].id;

const subdomain = (
  await api(account + "/workers/subdomain", { missing: [404] })
)?.subdomain;
if (!subdomain)
  throw Error(
    "Open Workers & Pages once in Cloudflare to get a workers.dev name.",
  );
const host = `${name}.${subdomain}.workers.dev`;

const team = (
  await api(account + "/access/organizations", { missing: [403, 404] })
)?.auth_domain;
if (!team)
  throw Error("Open Zero Trust once in Cloudflare and choose the free plan.");

const databases = await api(account + "/d1/database?name=" + name);
const database =
  databases.find((d) => d.name === name) ??
  (await api(account + "/d1/database", { method: "POST", body: { name } }));

if (!(await api(account + "/r2/buckets/" + name, { missing: [404] })))
  await api(account + "/r2/buckets", { method: "POST", body: { name } });

// Only the owner can sign in, and only /pilot asks for it. The Worker checks the
// signed token on every private route.
if (!(await api(account + "/access/identity_providers")).length)
  await api(account + "/access/identity_providers", {
    method: "POST",
    body: { name: "Email code", type: "onetimepin", config: {} },
  });
const domain = host + "/pilot";
const apps = await api(account + "/access/apps?per_page=100");
let app = apps.find((a) => a.domain === domain);
if (!app) {
  const policy = await api(account + "/access/policies", {
    method: "POST",
    body: {
      name: "Keoyet owner",
      decision: "allow",
      include: [{ email: { email: owner } }],
    },
  });
  app = await api(account + "/access/apps", {
    method: "POST",
    body: {
      name: "Keoyet desk",
      type: "self_hosted",
      domain,
      session_duration: "168h",
      http_only_cookie_attribute: true,
      same_site_cookie_attribute: "lax",
      policies: [{ id: policy.id, precedence: 1 }],
    },
  });
}

const config = "wrangler.generated.json";
const secrets = ".secrets.generated.json";
writeFileSync(
  config,
  JSON.stringify({
    name,
    account_id: accounts[0].id,
    main: "dist/server/index.js",
    no_bundle: true,
    compatibility_date: "2026-05-15",
    compatibility_flags: ["nodejs_compat"],
    workers_dev: true,
    preview_urls: false,
    observability: { enabled: true },
    assets: { directory: "dist/client", run_worker_first: ["/api/*"] },
    d1_databases: [
      {
        binding: "DB",
        database_name: name,
        database_id: database.uuid,
        migrations_dir: "drizzle",
      },
    ],
    r2_buckets: [{ binding: "BUCKET", bucket_name: name }],
    ratelimits: [
      {
        name: "INTAKE_LIMIT",
        namespace_id: "1",
        simple: { limit: 10, period: 60 },
      },
      {
        name: "BUYER_LIMIT",
        namespace_id: "2",
        simple: { limit: 60, period: 60 },
      },
    ],
    vars: { TEAM_DOMAIN: "https://" + team, ACCESS_AUD: app.aud },
  }),
);
writeFileSync(
  secrets,
  JSON.stringify({
    PILOT_OWNER_EMAIL: owner,
    ...(process.env.RESEARCH_TOKEN && {
      RESEARCH_TOKEN: process.env.RESEARCH_TOKEN,
    }),
  }),
  { mode: 0o600 },
);
const wrangler = (...args) =>
  execFileSync("npx", ["wrangler", ...args, "--config", config], {
    stdio: "inherit",
  });
const dry = process.argv.includes("--dry-run");
const queryD1 = async (sql, params = []) =>
  api(`${account}/d1/database/${database.uuid}/query`, {
    method: "POST",
    body: { sql, params },
  });
const cleanupSmoke = async (reference) => {
  const rows = await queryD1(
    "SELECT attachments FROM sourcing_requests WHERE reference = ? AND description LIKE 'TEST ONLY%'",
    [reference],
  );
  const raw = rows?.[0]?.results?.[0]?.attachments;
  let files = [];
  try {
    files = raw ? JSON.parse(raw) : [];
  } catch {
    files = [];
  }
  await queryD1(
    "DELETE FROM sourcing_requests WHERE reference = ? AND description LIKE 'TEST ONLY%'",
    [reference],
  );
  for (const key of attachmentObjectKeys(files)) {
    const res = await fetch(
      `${base}${account}/r2/buckets/${name}/objects/${key}`,
      { method: "DELETE", headers: { Authorization: "Bearer " + token } },
    ).catch(() => null);
    if (!res || (!res.ok && res.status !== 404))
      console.warn(
        `::warning::Could not remove smoke attachment (${res?.status ?? "network"}).`,
      );
  }
};
let migrationsChanged = false;
try {
  if (!dry) {
    const localFiles = readdirSync("drizzle")
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const appliedNames = await queryD1("SELECT name FROM d1_migrations")
      .then((res) => (res?.[0]?.results ?? []).map((r) => r.name))
      .catch(() => null);
    migrationsChanged = hasPendingMigrations(localFiles, appliedNames);
    wrangler("d1", "migrations", "apply", name, "--remote");
  }
  wrangler("deploy", "--secrets-file", secrets, ...(dry ? ["--dry-run"] : []));
} finally {
  rmSync(secrets, { force: true });
}
if (dry) process.exit();

// The release fails loudly if version, sign-in, health or live intake fails.
// When no D1 migration was applied, revert the Worker automatically.
const probe = async (path) => {
  for (let i = 0; ; i++) {
    const res = await fetch("https://" + host + path, {
      redirect: "manual",
    }).catch(() => null);
    if ((res && res.status < 500 && res.status !== 404) || i === 10) return res;
    await new Promise((done) => setTimeout(done, 3000));
  }
};
const built = readFileSync("dist/client/version.txt", "utf8").trim();
await runWithRollback({
  migrationsChanged,
  rollback: () =>
    wrangler(
      "rollback",
      "--yes",
      "-m",
      "Auto-rollback after failed release check",
    ),
  verify: async () => {
    // Wait until the new version reaches every location before probing behavior.
    for (let i = 0; ; i++) {
      const live = await fetch("https://" + host + "/version.txt?" + i)
        .then((res) => res.text())
        .catch(() => "");
      if (live.trim() === built) break;
      if (i === 10) throw Error(`Live version is not ${built}.`);
      await new Promise((done) => setTimeout(done, 3000));
    }
    const api401 = (await probe("/api/pilot"))?.status;
    const login = await probe("/pilot");
    const to = login?.headers.get("location") ?? "";
    if (api401 !== 401 || !to.startsWith("https://" + team + "/"))
      throw Error(`Sign-in check failed: API ${api401}, desk ${login?.status}.`);
    const healthRes = await fetch("https://" + host + "/api/health");
    const healthBody = await healthRes.json().catch(() => null);
    const health = healthForRelease(healthRes.status, healthBody);
    if (!health.ok) throw Error(health.reason);
    if (health.warning) console.warn("::warning::" + health.warning);
    const { reference } = await runSmoke({ origin: "https://" + host });
    try {
      await cleanupSmoke(reference);
    } catch (cleanupErr) {
      console.warn(
        `::warning::Smoke cleanup failed for ${reference}: ${cleanupErr?.message ?? cleanupErr}`,
      );
    }
  },
});
console.log(`Released ${built} at https://${domain} (smoke request cleaned up)`);
