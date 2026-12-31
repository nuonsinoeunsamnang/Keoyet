import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) =>
  readFileSync(new URL("../_site/" + path, import.meta.url), "utf8");
const service = "https://keoyet.nuonsinoeunsamnang.workers.dev";

test("the public form targets the hosted request API", () => {
  assert.equal(read("CNAME").trim(), "keoyet.com");
  assert.ok(read("index.html").includes('src="/keoyet.js"'));
  assert.ok(read("keoyet.js").includes(service + "/api/requests"));
});

test("the automatic and fallback routes both open the private inbox", () => {
  const html = read("pilot/index.html");
  assert.equal(html.match(/http-equiv="refresh" content="0; url=([^"]+)"/i)?.[1], service + "/pilot");
  assert.equal(html.match(/<a href="([^"]+)"/i)?.[1], service + "/pilot");
});

test("only the public site is published", () => {
  assert.deepEqual(readdirSync(new URL("../_site", import.meta.url)).sort(), [
    "CNAME",
    "favicon.svg",
    "fonts",
    "index.html",
    "keoyet.css",
    "keoyet.js",
    "logo.svg",
    "og.png",
    "pilot",
    "sample-dispenser.jpg",
    "version.txt",
  ]);
  assert.match(read("version.txt"), /^[a-f0-9]{40}\n$/);
});
