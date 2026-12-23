// Run from a tested checkout of main. Only copy files tracked in this commit.
import { execFileSync as run } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL("../", import.meta.url));
const git = (...args) =>
  run("git", args, { cwd: here, encoding: "utf8" }).trim();
const target = resolve(process.argv[2] || ".");
const revision = git("rev-parse", "HEAD");
if (
  !existsSync(join(target, ".openai/hosting.json")) ||
  revision !== process.argv[3] ||
  git("status", "--porcelain")
)
  throw Error(
    "Pass the hosted checkout and the tested SHA from a clean checkout.",
  );
const files = git(
  "ls-files",
  "app",
  "db",
  "drizzle",
  "lib",
  "operations",
  "scripts/pilot.test.mjs",
  "scripts/shortlist.test.mjs",
  "scripts/pilot-integration.mjs",
).split("\n");
for (const path of files) {
  const file = join(target, path);
  mkdirSync(dirname(file), { recursive: true });
  const bytes = run("git", ["show", revision + ":source/pilot/" + path], {
    cwd: here,
  });
  writeFileSync(file, bytes);
  if (!bytes.equals(readFileSync(file)))
    throw Error("Release mismatch: " + path);
}
mkdirSync(join(target, "public"), { recursive: true });
writeFileSync(join(target, "public/keoyet-revision.txt"), revision + "\n");
console.log("Verified", files.length, "pilot files at", revision);
