// Build the public site into _site: the rendered page, its script and styles,
// and everything in site/. GitHub Pages publishes exactly this folder.
import { execFileSync } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const service = "https://keoyet.nuonsinoeunsamnang.workers.dev";
const out = "_site/";
const bundle = (contents, options) =>
  build({
    stdin: { contents, resolveDir: "source", loader: "tsx" },
    bundle: true,
    minify: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    ...options,
  }).then((r) => r.outputFiles[0].text);
const [server, client] = await Promise.all([
  bundle(
    'import Home from "./app/page";import {renderToString} from "react-dom/server.edge";export default renderToString(<Home/>);',
    { format: "esm", platform: "browser" },
  ),
  bundle(
    'import Home from "./app/page";import {hydrateRoot} from "react-dom/client";hydrateRoot(document.getElementById("root")!,<Home/>);',
  ),
]);
const { default: html } = await import(
  "data:text/javascript;base64," + Buffer.from(server).toString("base64")
);

rmSync(out, { recursive: true, force: true });
cpSync("site", out, { recursive: true });
cpSync("source/app/globals.css", out + "keoyet.css");
writeFileSync(
  out + "keoyet.js",
  client.replaceAll('"/api/', `"${service}/api/`),
);
// The commit this copy was built from, so anyone can see what is live.
writeFileSync(
  out + "version.txt",
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }),
);
writeFileSync(
  out + "index.html",
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content"><title>Keoyet — Registered Cambodian suppliers, papers checked</title><meta name="description" content="For NGOs and project teams in Cambodia. Send your purchase list in Khmer or English. Keoyet collects written quotes, checks registration papers and puts everything on one page. $99 pilot, paid only on delivery."><meta property="og:type" content="website"><meta property="og:url" content="https://keoyet.com/"><meta property="og:title" content="Keoyet — Registered Cambodian suppliers, papers checked"><meta property="og:description" content="Send your purchase list. We collect written quotes and tax papers, check what can be checked, and send one clear file. $99 pilot, paid only if we deliver 2+ eligible offers."><meta property="og:image" content="https://keoyet.com/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="https://keoyet.com/"><link rel="icon" href="/favicon.svg"><link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/khmer.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/keoyet.css"><script defer src="/keoyet.js"></script></head><body><div id="root">${html}</div></body></html>`,
);
