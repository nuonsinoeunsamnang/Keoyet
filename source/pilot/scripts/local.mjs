// Run the built Worker with isolated storage, as Cloudflare would. The tests and
// `npm run dev` share it. Nothing here can reach production.
import fs from "node:fs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { Miniflare, Response as MfResponse } from "miniflare";

export const owner = "test@example.test";
export const researchToken = "r".repeat(40);
const team = "https://team.cloudflareaccess.test";

export async function startWorker() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "1", alg: "RS256" };
  const signIn = async (email, claims = {}, key = privateKey) =>
    "CF_Authorization=" +
    (await new SignJWT({ email })
      .setProtectedHeader({ alg: "RS256", kid: "1" })
      .setIssuer(claims.issuer ?? team)
      .setAudience(claims.audience ?? "desk")
      .setExpirationTime(claims.expires ?? "5m")
      .sign(key));
  const mf = new Miniflare({
    modules: [{ type: "ESModule", path: "dist/server/index.js" }],
    modulesRoot: "dist/server",
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
    r2Buckets: ["BUCKET"],
    bindings: {
      PILOT_OWNER_EMAIL: owner,
      TEAM_DOMAIN: team,
      ACCESS_AUD: "desk",
      RESEARCH_TOKEN: researchToken,
    },
    outboundService: (req) =>
      req.url === team + "/cdn-cgi/access/certs"
        ? MfResponse.json({ keys: [jwk] })
        : new MfResponse(null, { status: 502 }),
  });
  const db = await mf.getD1Database("DB");
  for (const f of fs
    .readdirSync("drizzle")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    for (const sql of fs
      .readFileSync("drizzle/" + f, "utf8")
      .split("--> statement-breakpoint"))
      await db.prepare(sql.trim()).run();
  return { mf, db, signIn };
}
