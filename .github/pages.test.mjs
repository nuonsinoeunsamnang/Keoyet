import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = path => readFileSync(path, "utf8");
const service = "https://keoyet.nutmegperiwinkle10.chatgpt.site";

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
