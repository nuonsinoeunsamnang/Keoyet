import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerLines,
  buyerView,
  latestAnswer,
  openPage,
  readPageFile,
} from "../lib/buyer.ts";
import { examples, sample } from "../app/pilot/sample.ts";

const say = (en) => ({ en, km: en });
const token = "a1".repeat(32);
const photo = "data:image/jpeg;base64,AAAA";
const file = {
  title: say("Title"),
  intro: say("Intro"),
  footer: say("Footer"),
  assumed: [],
  questions: ["One", "Two"].map((name, n) => ({
    name: say(name),
    ask: say("Which?"),
    why: say("Why"),
    options: [
      { label: say("Guess") },
      { label: say("Other"), prompt: say("?") },
    ],
    ...(n && { photos: [{ from: "buyer", data: photo }] }),
  })),
};
const made = readPageFile(JSON.stringify(file), token);
const saved = (id, created, value) => ({
  id,
  reference: sample.reference,
  created,
  entry: {
    supplier: "Buyer",
    note: "n",
    total: "",
    next: "",
    verified: false,
    ...value,
  },
});
const live = saved("p1", "2027-01-01T00:00:00Z", {
  stage: "Page",
  page: made.page,
});

test("a page file becomes a page and its pictures", () => {
  assert.deepEqual(made.photos, [photo]);
  assert.deepEqual(made.page.questions[1].photos, [{ from: "buyer", file: 0 }]);
  const bad = (change) =>
    assert.throws(() =>
      readPageFile(JSON.stringify({ ...file, ...change }), token),
    );
  bad({ questions: [] });
  bad({ secret: 1 });
  bad({
    questions: [
      {
        ...file.questions[0],
        photos: [{ from: "buyer", data: "data:image/svg+xml;base64,AAAA" }],
      },
    ],
  });
});

test("the newest page wins, and switching it off closes it", () => {
  assert.equal(openPage(sample, [live]).id, "p1");
  const off = saved("p2", "2027-01-02T00:00:00Z", {
    stage: "Page",
    page: { ...made.page, on: false },
  });
  assert.equal(openPage(sample, [live, off]), undefined);
  assert.equal(buyerView(sample, [live, off], String), undefined);
});

test("the buyer sees counts, never a supplier, price or note", () => {
  const view = buyerView(sample, [live, ...examples], () => photo);
  assert.deepEqual(view.progress[0], {
    name: { en: "Water dispensers", km: "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់" },
    quantity: 40,
    found: 5,
    asked: 3,
    prices: 2,
  });
  assert.doesNotMatch(JSON.stringify(view), /Supplier [A-F]|13[046]|Fictional/);
});

test("an answer stays with its questions, and a skipped one is not confirmed", () => {
  const answer = {
    page: "p1",
    picks: [{ question: 1, option: 1, text: "Slim" }],
    note: "",
  };
  const sent = saved("a1", "2027-01-02T00:00:00Z", { stage: "Answer", answer });
  const newer = saved("p3", "2027-01-03T00:00:00Z", {
    stage: "Page",
    page: made.page,
  });
  const seen = (...log) => buyerView(sample, log, String).answer;
  assert.equal(seen(live, sent).picks[0].text, "Slim");
  assert.equal(seen(live, sent, newer), undefined);
  assert.deepEqual(answerLines(latestAnswer(sample, [live, sent, newer])), [
    { name: "One", confirmed: false, text: "Guess" },
    { name: "Two", confirmed: true, text: "Other: Slim" },
  ]);
  // Answers saved when every page first asked "still needed?" keep their meaning.
  const bought = (needed) =>
    answerLines({ answer: { ...answer, needed }, page: made.page }).length;
  assert.deepEqual([bought(true), bought(false)], [2, 0]);
});
