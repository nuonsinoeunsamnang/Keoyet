// Build the files that ship: dist/server is the Worker, dist/client its pages.
// Tests run this same output.
import { execFileSync } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
execFileSync(
  process.execPath,
  ["lib/speech/assets.mjs", "dist/client/voice-v1"],
  { stdio: "inherit" },
);
const shared = {
  bundle: true,
  format: "esm",
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
};
await build({
  ...shared,
  entryPoints: ["app/pilot/main.tsx"],
  outfile: "dist/client/desk.js",
});
await build({
  ...shared,
  entryPoints: ["app/buyer/main.tsx"],
  outfile: "dist/client/buyer.js",
});
await build({
  ...shared,
  entryPoints: ["worker.ts"],
  outfile: "dist/server/index.js",
  platform: "neutral",
  mainFields: ["module", "main"],
  conditions: ["workerd", "worker", "import"],
  external: ["cloudflare:workers"],
});
for (const [from, to] of [
  ["static", ""],
  ["app/pilot/pilot.css", "pilot.css"],
  ["app/buyer/buyer.css", "buyer.css"],
  ["../../site/logo.svg", "logo.svg"],
  ["../app/globals.css", "globals.css"],
  ["../../site/favicon.svg", "favicon.svg"],
  ["../../site/fonts", "fonts"],
])
  cpSync(from, "dist/client/" + to, { recursive: true });
// The commit this copy was built from. The release checks it once live.
writeFileSync(
  "dist/client/version.txt",
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }),
);
