"use client";
import { useRef, useState } from "react";
import {
  artworkAnswers,
  pictureAnswers,
  type Entry,
  type Inquiry,
  type Update,
} from "@/lib/pilot";
import type { Language } from "@/lib/outreach";
import { buyerQuestions, readiness } from "@/lib/followup";

const failed =
  "Save could not be confirmed. Check the history before retrying.";

export function LanguageChoice({
  lang,
  choose,
}: {
  lang: Language;
  choose: (lang: Language) => void;
}) {
  return (
    <div className="choose-lang" role="group" aria-label="ភាសា / Language">
      {(["km", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === lang}
          onClick={() => choose(code)}
        >
          {code === "km" ? "ខ្មែរ" : "English"}
        </button>
      ))}
    </div>
  );
}

// An editable draft to copy. Give it a key made from its text, so a new draft
// replaces an old one.
export function MessageDraft({
  label,
  text: original,
  lang,
}: {
  label: string;
  text: string;
  lang?: Language;
}) {
  const [text, edit] = useState(original);
  const [message, notify] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied. Nothing sent.");
    } catch {
      field.current?.select();
      notify("Copy the selected text.");
    }
  }
  return (
    <div className="outreach">
      <textarea
        ref={field}
        aria-label={label}
        lang={lang}
        rows={Math.min(16, text.split("\n").length + 3)}
        value={text}
        onChange={(e) => {
          edit(e.target.value);
          notify("");
        }}
      />
      <div className="line">
        <button type="button" onClick={copy} disabled={!text.trim()}>
          Copy
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}

export function QuoteReady({
  request: r,
  history,
  save,
}: {
  request: Inquiry;
  history: Update[];
  save: (brief: NonNullable<Entry["brief"]>) => Promise<void>;
}) {
  const [editing, edit] = useState(false);
  const [lang, choose] = useState<Language>(r.locale === "km" ? "km" : "en");
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  if (!r.research?.items.length || r.queued) return null;
  const { brief, gaps, ready } = readiness(r, history);
  const questions = buyerQuestions(r, history, lang);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    lock(true);
    try {
      await save({
        delivery: text("delivery"),
        neededBy: text("neededBy"),
        payment: text("payment"),
        invoice: text("invoice"),
        clarified: fields.has("clarified"),
        ...(fields.get("anyShop") && { anyShop: true }),
        items: brief.items.map(({ item }, n) => ({
          item,
          picture: text("picture" + n) as (typeof pictureAnswers)[number],
          artwork: text("artwork" + n) as (typeof artworkAnswers)[number],
        })),
      });
      edit(false);
      notify("Saved.");
    } catch {
      notify(failed);
    } finally {
      lock(false);
    }
  }
  const input = (
    name: "delivery" | "neededBy" | "payment" | "invoice",
    label: string,
    placeholder: string,
    max: number,
  ) => (
    <label>
      {label}
      <input
        name={name}
        maxLength={max}
        defaultValue={brief[name]}
        placeholder={placeholder}
      />
    </label>
  );
  return (
    <div className="ready">
      <div className="bar">
        <h3>
          {ready
            ? "✓ Ready to quote"
            : "Not ready to quote · " + gaps.length + " missing"}
        </h3>
        <button type="button" onClick={() => edit(!editing)} disabled={busy}>
          {editing ? "Cancel" : "Update answers"}
        </button>
      </div>
      {editing ? (
        <form onSubmit={submit}>
          <p>
            Suppliers see the first four answers in the quote request. Leave the
            buyer’s name out until the buyer agrees to share it.
          </p>
          <div className="pair">
            {input("delivery", "Deliver to", "Phnom Penh, one address", 500)}
            {input("neededBy", "Needed by", "10 February 2027", 120)}
            {input(
              "payment",
              "Buyer’s payment terms",
              "30 days after delivery, no deposit",
              240,
            )}
            {input("invoice", "Invoice to", "The buyer directly", 240)}
          </div>
          <label>
            Supplier registration
            <select name="anyShop" defaultValue={brief.anyShop ? "yes" : ""}>
              <option value="">Required: hide shops without proof</option>
              <option value="yes">Not required: show them with a label</option>
            </select>
          </label>
          {brief.items.map((item, n) => (
            <fieldset key={item.item + n}>
              <legend>{item.item}</legend>
              <div className="pair">
                <label>
                  Picture
                  <select name={"picture" + n} defaultValue={item.picture}>
                    {pictureAnswers.map((x) => (
                      <option key={x} value={x}>
                        {x === "Needed" ? "Missing or unclear" : x}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Logo or printing
                  <select name={"artwork" + n} defaultValue={item.artwork}>
                    {artworkAnswers.map((x) => (
                      <option key={x} value={x}>
                        {
                          {
                            Unknown: "Not asked yet",
                            "Not needed": "Buyer did not ask for one",
                            Needed: "Needed, no artwork yet",
                            "Have it": "Needed, artwork held",
                          }[x]
                        }
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </fieldset>
          ))}
          {!!r.research.questions.length && (
            <label className="check">
              <input
                type="checkbox"
                name="clarified"
                defaultChecked={brief.clarified}
              />
              The buyer answered the questions under “To clarify”.
            </label>
          )}
          <small>Change quantities and specifications in Edit items.</small>
          <button className="action" disabled={busy}>
            {busy ? "Saving…" : "Save answers"}
          </button>
        </form>
      ) : (
        !ready && (
          <>
            <ul>
              {gaps.map((g) => (
                <li key={g.en}>{g.en}</li>
              ))}
            </ul>
            <details>
              <summary>Ask the buyer</summary>
              <LanguageChoice lang={lang} choose={choose} />
              <MessageDraft
                key={questions}
                label="Questions for the buyer"
                text={questions}
                lang={lang}
              />
            </details>
          </>
        )
      )}
      <div role="status">{message}</div>
    </div>
  );
}
