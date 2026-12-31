// One real browser goes through the product: a buyer sends a request, and the
// signed-in owner asks a supplier, saves the reply and shares the buyer's page.
// Set SHOTS to a folder to keep a screenshot of each step.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { startDev } from "./dev.mjs";
import { researchToken } from "./local.mjs";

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
  await site.locator("[data-open-form]").first().click();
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

  // Several items from one supplier: each says whether it needs a logo, and
  // can be asked about, priced with a logo or taken off alone.
  await desk.locator(".names button", { hasText: "Supplier G" }).click();
  const poncho = desk.getByRole("group", { name: "Rain poncho" });
  await desk.getByRole("button", { name: "English" }).click();
  const both = desk.getByLabel("Message to Supplier G");
  await desk.getByText("Logo or printing: buyer requires it").waitFor();
  await poncho.getByText("No logo mentioned by the buyer").waitFor();
  assert.match(await both.inputValue(), /with logo printing[^]*no logo/);
  await poncho.getByRole("button", { name: "Price with a logo" }).click();
  await poncho.getByText("Logo: our assumption").waitFor();
  assert.doesNotMatch(await both.inputValue(), /no logo/);
  await fits(desk, "items");
  await shot(desk, "9-items");
  await desk.getByLabel("Write about Steel water bottle").uncheck();
  assert.doesNotMatch(await both.inputValue(), /bottle/);
  await desk.getByLabel("Write about Steel water bottle").check();
  await poncho.getByRole("button", { name: "They can’t supply" }).click();
  await desk.getByText("Rain poncho · Not from this supplier").waitFor();
  assert.doesNotMatch(await both.inputValue(), /poncho/);
  await shot(desk, "9-item-off");
  await desk.getByRole("button", { name: "Put back" }).click();
  await poncho.waitFor();

  // A fresh load proves it was stored, not only shown.
  await desk.reload();
  await requests.selectOption({
    label: labels.find((l) => l.startsWith("Pilot rehearsal")),
  });
  await step("2. Suppliers");
  await supplier.click();
  await desk.locator(".have", { hasText: "131" }).waitFor();

  // Claude saves a supplier's quotation. The owner sees where prices stand,
  // compares them with the original and lets the buyer see them.
  const claude = { authorization: "Bearer " + researchToken };
  const { past } = await (
    await fetch(origin + "/api/research", { headers: claude })
  ).json();
  const list = past.find((p) => p.items[0]?.name === "Water dispensers");
  const terms = {
    currency: "USD",
    vat: "Included",
    delivery: "Phnom Penh, included",
    payment: "50% deposit, 50% on delivery",
    written: true,
  };
  const quote = new FormData();
  quote.set(
    "quote",
    JSON.stringify({
      reference: list.reference,
      completed: list.completed,
      id: crypto.randomUUID(),
      supplier: "Supplier G",
      reply: "Practice quotation no. 1, valid 7 days.",
      offers: [
        { ...terms, line: 2, quantity: 60, unitPrice: 12.9, differs: "Wide bottle, 2 L" },
        ...[
          ["Small", 4.25, "Load: 1 ton\nRange: 80 km", "Smallest, for narrow roads"],
          ["Medium", 5.5, "Load: 1.5 tons\nRange: 120 km"],
          ["Large", 7, "Load: 2 tons"],
        ].map(([model, unitPrice, facts, pick]) => ({
          ...terms,
          line: 3,
          quantity: 60,
          model,
          unitPrice,
          facts,
          pick,
        })),
      ],
      proofs: [
        {
          said: "Voice note, 3 January, 9:41 AM: “four dollars twenty-five”",
          about: {
            line: 3,
            model: "Small",
            photo: 1,
            proof: { file: 2, unitPrice: 4.25 },
            ask: [{ en: "Is the pouch included?", km: "មានថង់ទេ?" }],
          },
        },
      ],
    }),
  );
  quote.append("file", new Blob(["%PDF-1.5 practice"]), "quotation.pdf");
  const picture = await site.screenshot({
    clip: { x: 0, y: 0, width: 600, height: 450 },
  });
  quote.append("file", new Blob([picture]), "poncho.png");
  quote.append("file", new Blob(["practice sound"]), "price.m4a");
  const saved = await fetch(origin + "/api/quotes", {
    method: "POST",
    headers: claude,
    body: quote,
  });
  assert.equal(saved.status, 201);
  // Another shop shows the goods and names no price.
  const photo = new FormData();
  photo.append(
    "quote",
    JSON.stringify({
      ...JSON.parse(quote.get("quote")),
      id: crypto.randomUUID(),
      supplier: "Supplier F",
      reply: undefined,
      offers: undefined,
      proofs: [{ said: "Photo only, 60 cm.", about: { line: 3, photo: 0 } }],
    }),
  );
  photo.append("file", new Blob([picture]), "shop.png");
  const seen = await fetch(origin + "/api/quotes", {
    method: "POST",
    headers: claude,
    body: photo,
  });
  assert.equal(seen.status, 201);
  await desk.reload();
  await requests.selectOption({
    label: labels.find((l) => l.startsWith("Pilot rehearsal")),
  });
  await step("3. Buyer");
  const unpriced = desk.locator(".shortlist tr", { hasText: "Photo only" });
  await unpriced.getByText("Price not given yet").waitFor();
  await unpriced.getByText("Hidden from the buyer").waitFor();
  await unpriced.getByRole("button", { name: "Ask for the price" }).click();
  await unpriced.getByLabel("Message to Supplier F").waitFor();
  await unpriced.getByRole("button", { name: "Ask for the price" }).click();
  for (const name of ["Supplier C", "Supplier D", "Supplier E"])
    await desk.getByText(name).filter({ visible: true }).first().waitFor();
  await desk.getByText("3 of 3 items have a price").waitFor();
  await desk.getByText("4 prices need your check.").waitFor();
  await desk.getByText("quotation.pdf").first().waitFor();
  // The photo, the proof and the trail are all here, with nothing to download.
  const small = desk.locator(".shortlist tr", { hasText: "Smallest" });
  await small.locator("audio").first().waitFor();
  await small.getByText("four dollars twenty-five").waitFor();
  const enlarge = small.getByRole("button", { name: "Enlarge: Small" });
  await enlarge.scrollIntoViewIfNeeded();
  await desk.waitForFunction(
    (img) => img.complete && img.naturalWidth > 0,
    await enlarge.locator("img").elementHandle(),
  );
  await enlarge.click();
  await small.getByRole("button", { name: "Close" }).click();
  await small.getByText("How we got this price").click();
  await small.getByText("Practice quotation no. 1, valid 7 days.").waitFor();
  await small.getByRole("button", { name: "Ask for the rest" }).click();
  const rest = await small.getByLabel("Message to Supplier G").inputValue();
  assert.match(rest, /មានថង់ទេ/);
  assert.doesNotMatch(rest, /QR/, "Papers wait until the goods are clear");
  await shot(desk, "3-photo-and-proof");
  await small.getByRole("button", { name: "Ask for the rest" }).click();
  await fits(desk, "prices");
  await desk.locator(".shortlist").scrollIntoViewIfNeeded();
  await shot(desk, "3-buyer");
  const right = desk.getByRole("button", { name: "Price is right" });
  for (const left of ["3 prices need", "2 prices need", "1 price needs"]) {
    await right.first().click();
    await desk.getByText(left + " your check.").waitFor();
  }
  const large = desk.locator(".shortlist tr", { hasText: "Large" });
  await large.getByRole("button", { name: "Leave out" }).click();
  await large.getByText("You left this out").waitFor();
  await large.getByRole("button", { name: "Put back" }).click();
  const medium = desk.locator(".shortlist tr", { hasText: "Medium" });
  await medium.getByRole("button", { name: "Suggest this one" }).click();
  await medium.getByLabel("Why you suggest it").fill("Carries more");
  await medium.getByRole("button", { name: "Save", exact: true }).click();
  await medium.getByText("We suggest this: Carries more").waitFor();
  await desk.getByText("We suggest this: Smallest").waitFor({ state: "detached" });
  await fits(desk, "options");
  await shot(desk, "3-price-checked");

  // The owner checks the buyer's page before it is live. The buyer opens the
  // link with no sign-in, answers one question, and the owner sees it.
  const say = (en) => ({ en, km: "ទំនិញ" });
  await desk.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: "page.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        title: say("2 quick questions"),
        intro: say("Tap one answer for each."),
        questions: [
          {
            name: say("Water dispensers"),
            ask: say("Which type?"),
            why: say("The request does not say."),
            options: [
              { label: say("Floor standing") },
              { label: say("Another type"), prompt: say("Which type is it?") },
            ],
          },
          {
            name: say("Delivery"),
            ask: say("When do you need them?"),
            why: say("No date was given."),
            options: [
              { label: say("Within 30 days") },
              { label: say("Later") },
            ],
          },
        ],
        assumed: [say("Delivery to Phnom Penh.")],
        footer: say("These are price requests only, not an order."),
      }),
    ),
  });
  await desk.getByRole("heading", { name: "Check it first" }).waitFor();
  await shot(desk, "6-check-page");
  await desk.getByRole("button", { name: "Make it live" }).click();
  await desk.getByText("The page is live.").waitFor();
  const link = await desk.getByLabel("Link for the buyer").inputValue();
  const buyer = await open(link.slice(origin.length));
  await buyer.getByRole("button", { name: "English" }).click();
  await buyer.getByLabel("Another type").check();
  await buyer.getByLabel("Which type is it?").fill("Table top");
  await fits(buyer, "buyer");
  // Unsent taps survive a closed page. Sent ones come back from the server.
  await buyer.reload();
  await buyer.getByRole("button", { name: "English" }).click();
  const typed = buyer.getByLabel("Which type is it?");
  assert.equal(await typed.inputValue(), "Table top");
  await buyer.getByRole("button", { name: "use your guesses" }).click();
  await buyer.getByText("Thank you, we have your answers.").waitFor();
  await shot(buyer, "7-buyer-sent");
  await buyer.evaluate(() => localStorage.clear());
  await buyer.reload();
  await buyer.getByRole("button", { name: "English" }).click();
  assert.equal(await typed.inputValue(), "Table top");
  await desk.reload();
  await requests.selectOption({
    label: labels.find((l) => l.startsWith("Pilot rehearsal")),
  });
  await step("3. Buyer");
  await desk.getByText("Another type: Table top").waitFor();
  await desk.getByText("Within 30 days (our guess, not confirmed)").waitFor();
  await shot(desk, "8-buyer-answered");

  // A buyer who also buys from family businesses sees prices that were hidden.
  const hidden = desk.getByText("Hidden from the buyer");
  const before = await hidden.count();
  assert.ok(before > 0);
  await step("1. Request");
  await desk.getByRole("button", { name: "Update answers" }).click();
  await desk.getByLabel("Supplier registration").selectOption("yes");
  await fits(desk, "registration");
  await shot(desk, "10-registration");
  await desk.getByRole("button", { name: "Save answers" }).click();
  await desk.getByText("Saved.").waitFor();
  await step("3. Buyer");
  await desk.getByText("Not confirmed as registered").first().waitFor();
  assert.ok((await hidden.count()) < before);
  await desk.locator(".shortlist").scrollIntoViewIfNeeded();
  await shot(desk, "10-shown");
  await desk.getByRole("button", { name: "Switch off" }).click();
  await desk.getByText("Switched off.").waitFor();
  assert.deepEqual(problems, []);
  await buyer.reload();
  await buyer.getByText("This link no longer works.").waitFor();
  console.log(
    "PASS: buyer sends a request; owner asks, saves the reply, compares; buyer answers on a private page",
  );
} finally {
  await browser.close();
  await close();
}
