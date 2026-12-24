// One real browser goes through the product: a buyer sends a request, and the
// signed-in owner asks a supplier, saves the reply and opens the buyer's page.
// Set SHOTS to a folder to keep a screenshot of each step.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { startDev } from "./dev.mjs";

const executablePath = [
  process.env.CHROME_PATH,
  "/opt/pw-browsers/chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => path && fs.existsSync(path));
if (!executablePath) throw Error("Install Chrome or set CHROME_PATH.");

const { origin, close } = await startDev();
const browser = await chromium.launch({ executablePath });
const problems = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
    deviceScaleFactor: process.env.SHOTS ? 2 : 1,
  });
  context.setDefaultTimeout(10000);
  await context.route(
    (url) => url.origin !== origin,
    (route) => {
      problems.push("Left the local server: " + route.request().url());
      return route.abort();
    },
  );
  const open = async (path) => {
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(String(error)));
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    await page.goto(origin + path);
    return page;
  };
  const shot = async (page, name) => {
    if (!process.env.SHOTS) return;
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  };
  // Nothing may be wider than a phone.
  const fits = async (page, name) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const [content, screen] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    assert.ok(content <= screen, `${name} is ${content}px wide on a phone`);
    await shot(page, name + "-phone");
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  const site = await open("/");
  await fits(site, "site");
  await site.locator(".hero .primary").click();
  await site.locator("#brief").fill("12 office chairs");
  // One refused file never costs the buyer the good ones.
  const file = (name) => ({ name, mimeType: "", buffer: Buffer.from("x") });
  await site
    .locator("#files")
    .setInputFiles(
      ["TOR.DOC", "setup.exe", "RFQ carts.docx", "photos.zip"].map(file),
    );
  await site.getByText("setup.exe: We can’t open programs.").waitFor();
  assert.equal(await site.locator(".uploaded").count(), 3);
  await shot(site, "0-files");
  await site.getByRole("button", { name: "Continue" }).click();
  await site.getByLabel("Name", { exact: true }).fill("Journey buyer");
  await site.getByLabel("Phone, email, or Telegram").fill("@journey_buyer");
  await site.getByRole("button", { name: "Send request" }).click();
  await site.getByRole("heading", { name: "Request received" }).waitFor();
  assert.match(await site.locator(".ref").innerText(), /KY-[A-F0-9]{10}/);

  const desk = await open("/pilot");
  const requests = desk.getByLabel("Request", { exact: true });
  await requests.waitFor();
  const labels = await requests.locator("option").allInnerTexts();
  assert.ok(labels.some((l) => /^Journey buyer .* New$/.test(l)));
  await requests.selectOption({
    label: labels.find((l) => l.startsWith("Pilot rehearsal")),
  });
  const step = (name) =>
    desk.getByRole("navigation", { name: "Steps" }).getByText(name).click();
  const supplier = desk.locator(".names button", { hasText: "Supplier E" });

  await step("2. Suppliers");
  await supplier.click();
  await desk.getByLabel("Message", { exact: true }).selectOption("quote");
  await desk.getByRole("button", { name: "English" }).click();
  const draft = desk.getByLabel("Message to Supplier E");
  assert.match(await draft.inputValue(), /Water dispensers[^]*40 units/);
  await fits(desk, "desk");
  await shot(desk, "1-message");
  // Supplier E has a phone number only: call it, or open its Telegram chat.
  await desk.getByRole("button", { name: "Call" }).waitFor();
  await desk.getByRole("button", { name: "Telegram" }).waitFor();
  await desk.getByRole("button", { name: "Copy" }).click();
  await desk.getByRole("button", { name: "I sent it" }).click();
  await desk.getByText("Logged for Supplier E.").waitFor();

  await supplier.click();
  await desk.getByLabel("Paste what they wrote").fill("$131 each, in stock.");
  await desk.getByLabel("Price per units").fill("131");
  await desk.locator('[name="vat"]').selectOption("Included");
  // A voice note can be played and written down, and its price counts as spoken.
  // The writing itself needs a 27 MB model, so it is checked by hand.
  const attach = desk.getByLabel("Files, photos or voice notes they sent");
  const spoken = desk.getByLabel("They said this in a call or voice note");
  await attach.setInputFiles({
    name: "voice.oga",
    mimeType: "",
    buffer: Buffer.from("not a recording"),
  });
  assert.ok(await spoken.isChecked());
  await desk.getByRole("button", { name: "Write it down" }).click();
  await desk.getByText("This browser can’t open the recording.").waitFor();
  await spoken.uncheck();
  await attach.setInputFiles({
    name: "certificate.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.5 practice"),
  });
  assert.equal(await desk.getByLabel("Play voice.oga").count(), 0);
  await desk.getByLabel("Registration certificate").check();
  await shot(desk, "2-reply");
  await desk.getByRole("button", { name: "Save reply" }).click();
  await desk.getByText("Reply saved.").waitFor();

  // A closed shop leaves the list, and comes back.
  const shut = desk.locator(".names button", { hasText: "Supplier F" });
  await shut.click();
  await desk.getByRole("button", { name: "Mark as closed" }).click();
  await desk.getByText("Supplier F is off your lists.").waitFor();
  await desk.getByRole("heading", { name: "Closed · 1" }).waitFor();
  await shut.click();
  await shot(desk, "4-closed");
  await desk.getByRole("button", { name: "Open again" }).click();
  await desk.getByText("Supplier F is back on your list.").waitFor();

  // A poor fit leaves this request only, and comes back.
  await desk.getByRole("button", { name: "Not a great fit" }).click();
  await desk.getByText("Supplier F is off this request.").waitFor();
  await desk.getByRole("heading", { name: "Not a great fit · 1" }).waitFor();
  await shot(desk, "5-next");
  await desk.getByRole("button", { name: "Wrong product" }).click();
  await desk.getByText("Saved: Supplier F, Wrong product.").waitFor();
  await shut.click();
  await desk.getByText("Why: Wrong product.").waitFor();
  await shot(desk, "5-poor-fit");
  await desk.getByRole("button", { name: "Put back" }).click();
  await desk.getByText("Supplier F is back on your list.").waitFor();

  // A fresh load proves it was stored, not only shown.
  await desk.reload();
  await requests.selectOption({
    label: labels.find((l) => l.startsWith("Pilot rehearsal")),
  });
  await step("2. Suppliers");
  await supplier.click();
  await desk.locator(".have", { hasText: "131" }).waitFor();
  await step("3. Buyer");
  for (const name of ["Supplier C", "Supplier D", "Supplier E"])
    await desk.getByText(name).filter({ visible: true }).first().waitFor();
  await shot(desk, "3-buyer");
  assert.deepEqual(problems, []);
  console.log(
    "PASS: buyer sends a request; owner asks, saves the reply, compares",
  );
} finally {
  await browser.close();
  await close();
}
