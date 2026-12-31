// The whole product on one local address: the public site at /, and the desk at
// /pilot, already signed in and filled with the practice request.
// Run `npm run dev`. The browser test starts the same server.
import fs from "node:fs";
import http from "node:http";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";
import { examples, sample } from "../app/pilot/sample.ts";
import { owner, researchToken, startWorker } from "./local.mjs";

const service = "https://keoyet.nuonsinoeunsamnang.workers.dev";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".txt": "text/plain",
};

function asset(pathname) {
  const path = normalize(
    pathname === "/pilot" || pathname === "/buyer"
      ? pathname + ".html"
      : pathname === "/"
        ? "/index.html"
        : pathname,
  );
  for (const root of ["../../_site", "dist/client"]) {
    const file = join(root, path);
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) continue;
    const body = fs.readFileSync(file);
    return {
      type: types[extname(file)] ?? "application/octet-stream",
      // Never let a local form post to the live inbox.
      body:
        path === "/keoyet.js" ? body.toString().replaceAll(service, "") : body,
    };
  }
}

// Put the practice request through the real intake and research routes.
async function seed(mf, db) {
  const origin = "http://localhost";
  const send = async (path, init) => {
    const res = await mf.dispatchFetch(origin + path, init);
    if (!res.ok) throw Error(`${path}: ${res.status} ${await res.text()}`);
    return res;
  };
  const form = new FormData();
  for (const key of ["name", "organization", "locale", "delivery", "description"])
    form.set(key, sample[key]);
  form.set("contact", owner);
  form.set("neededBy", "");
  form.set("submissionId", crypto.randomUUID());
  const encoded = new Response(form);
  const { reference } = await (
    await send("/api/requests", {
      method: "POST",
      headers: { "Content-Type": encoded.headers.get("content-type") },
      body: await encoded.arrayBuffer(),
    })
  ).json();
  const research = { authorization: "Bearer " + researchToken };
  const { jobs } = await (
    await send("/api/research", { headers: research })
  ).json();
  await send("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      reference,
      write_key: jobs[0].write_key,
      report: sample.research,
    }),
  });
  // The practice answers came after this research, so they still count.
  await db
    .prepare("UPDATE research_jobs SET completed = ? WHERE reference = ?")
    .bind(sample.checkedAt, reference)
    .run();
  await db.batch(
    examples.map((u) =>
      db
        .prepare(
          "INSERT INTO pilot_updates (id, reference, created, entry) VALUES (?, ?, ?, ?)",
        )
        .bind(u.id, reference, u.created, JSON.stringify(u.entry)),
    ),
  );
}

export async function startDev(port = 0) {
  const { mf, db, signIn } = await startWorker();
  await seed(mf, db);
  const cookie = await signIn(owner, { expires: "30d" });
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://" + req.headers.host);
      if (!url.pathname.startsWith("/api/")) {
        const found = asset(url.pathname);
        res.writeHead(found ? 200 : 404, found && { "Content-Type": found.type });
        return res.end(found?.body);
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { host, connection, "transfer-encoding": _, ...headers } =
        req.headers;
      const reply = await mf.dispatchFetch(url, {
        method: req.method,
        headers: { ...headers, cookie },
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      res.end(Buffer.from(await reply.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return {
    origin: "http://localhost:" + server.address().port,
    async close() {
      server.closeAllConnections();
      server.close();
      await mf.dispose();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin } = await startDev(Number(process.env.PORT) || 8787);
  console.log(`Site  ${origin}/\nDesk  ${origin}/pilot (signed in, practice data)`);
}
