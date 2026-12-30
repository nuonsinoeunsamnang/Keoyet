"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Entry, Inquiry, Update } from "@/lib/pilot";
import {
  answerLines,
  buyerView,
  latestAnswer,
  openPage,
  readPageFile,
} from "@/lib/buyer";
import BuyerPage from "../buyer/page";
import type { Save } from "./suppliers";

type Draft = ReturnType<typeof readPageFile>;
const newToken = () =>
  (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");

// A phone-sized frame with the buyer's own styles, so the desk's cannot leak in.
function Phone({ children }: { children: React.ReactNode }) {
  const [body, mount] = useState<HTMLElement>();
  return (
    <iframe
      title="The buyer’s page"
      srcDoc='<!doctype html><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/buyer.css"><body>'
      onLoad={(e) => mount(e.currentTarget.contentDocument!.body)}
    >
      {body && createPortal(children, body)}
    </iframe>
  );
}

// Nothing is open to the buyer until the owner has seen it and pressed the
// button. Switching it off closes that link for good.
export default function SharePage({
  request: r,
  history,
  save,
}: {
  request: Inquiry;
  history: Update[];
  save: Save;
}) {
  const [draft, open] = useState<Draft>();
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const live = openPage(r, history);
  const page = live?.entry.page;
  const last = latestAnswer(r, history);
  const link = page && location.origin + "/buyer#" + page.token;
  async function store(next: Entry["page"], photos: string[], done: string) {
    lock(true);
    try {
      const files = photos.map(
        (data, n) =>
          new File(
            [Uint8Array.from(atob(data.split(",")[1]), (c) => c.charCodeAt(0))],
            "page-" + (n + 1) + ".jpg",
            { type: "image/jpeg" },
          ),
      );
      await save(
        [{ supplier: "Buyer", stage: "Page", page: next, note: done }],
        files,
      );
      open(undefined);
      notify(done);
    } catch {
      notify("Save could not be confirmed. Reload before retrying.");
    } finally {
      lock(false);
    }
  }
  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      open(readPageFile(await file.text(), page?.token ?? newToken()));
      notify("");
    } catch {
      open(undefined);
      notify("This is not a page file.");
    }
  }
  const preview =
    draft &&
    buyerView(
      r,
      [
        ...history.filter(
          (u) => !(u.reference === r.reference && u.entry.page),
        ),
        {
          id: "draft",
          reference: r.reference,
          created: "",
          entry: {
            supplier: "Buyer",
            stage: "Page",
            page: draft.page,
            note: "",
            total: "",
            next: "",
            verified: false,
          },
        },
      ],
      (n) => draft.photos[n],
    );
  return (
    <div className="ready">
      <div className="bar">
        <h3>{page ? "✓ Buyer’s page is live" : "Buyer’s page"}</h3>
        <label className="channel">
          {page ? "Replace it" : "Open a page file"}
          <input type="file" accept=".json" hidden onChange={choose} />
        </label>
      </div>
      {link && (
        <div className="line">
          <input readOnly aria-label="Link for the buyer" value={link} />
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(link).then(
                () => notify("Copied. Nothing sent."),
                () => notify("Copy the link by hand."),
              )
            }
          >
            Copy link
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => store({ ...page, on: false }, [], "Switched off.")}
          >
            Switch off
          </button>
        </div>
      )}
      <p>
        {page
          ? "Anyone with this link can read the page and answer. Suppliers’ names and your notes are not on it."
          : "One private link for the buyer, with no sign-in. Nothing is shared until you make it live."}
      </p>
      {last && (
        <div className="answer">
          <b>
            {last.answer.needed === false
              ? "Already bought"
              : "The buyer answered"}
          </b>
          <small>
            Answered{" "}
            {new Date(last.on).toLocaleString("en-GB", {
              timeZone: "Asia/Phnom_Penh",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            in Phnom Penh
          </small>
          <ul>
            {answerLines(last).map((x) => (
              <li key={x.name}>
                {x.name}: <b>{x.text}</b>
                {!x.confirmed && " (our guess, not confirmed)"}
              </li>
            ))}
            {last.answer.note && <li>Also: {last.answer.note}</li>}
          </ul>
        </div>
      )}
      {preview && draft && (
        <>
          <div className="bar">
            <h3>Check it first</h3>
            <button
              className="action"
              disabled={busy}
              onClick={() =>
                store(draft.page, draft.photos, "The page is live.")
              }
            >
              {page ? "Update the live page" : "Make it live"}
            </button>
          </div>
          <Phone>
            <BuyerPage key={draft.photos.join().length} view={preview} />
          </Phone>
        </>
      )}
      <div role="status">{message}</div>
    </div>
  );
}
