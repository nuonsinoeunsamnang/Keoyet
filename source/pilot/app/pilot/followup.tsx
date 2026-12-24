"use client";
import { useRef, useState } from "react";
import {
  artworkAnswers,
  pictureAnswers,
  type Entry,
  type Inquiry,
  type Update,
} from "@/lib/pilot";
import type { Channel, Contact, Language } from "@/lib/outreach";
import {
  buyerQuestions,
  confirmation,
  followUpMessage,
  followUps,
  readiness,
  type FollowUp,
} from "@/lib/followup";
import { ContactButtons } from "./contact";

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

// An editable draft. Nothing leaves this page until the owner sends it.
// Give it a key made from its text, so a new draft replaces an old one.
export function MessageDraft({
  label,
  text: original,
  lang,
  contact,
  demo = false,
  onSent,
}: {
  label: string;
  text: string;
  lang?: Language;
  contact?: Contact;
  demo?: boolean;
  onSent?: (channel: Channel) => Promise<void>;
}) {
  const [text, edit] = useState(original);
  const [opened, open] = useState<Channel>();
  const [busy, lock] = useState(false);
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
    if (onSent)
      open(contact?.telegram || !contact?.email ? "Telegram" : "Email");
  }
  async function confirm() {
    if (!opened || !onSent) return;
    lock(true);
    try {
      await onSent(opened);
      open(undefined);
      notify("Sent message logged.");
    } catch {
      notify(failed);
    } finally {
      lock(false);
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
        {contact && (
          <ContactButtons
            contact={contact}
            text={text}
            lang={lang}
            demo={demo}
            onOpen={(channel) => {
              open(channel);
              notify("");
            }}
          />
        )}
        <button type="button" onClick={copy} disabled={!text.trim()}>
          Copy
        </button>
        {opened && (
          <button className="action" disabled={busy} onClick={confirm}>
            {busy ? "Saving…" : "I sent it · Log " + opened}
          </button>
        )}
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
                            "Not needed": "Not needed",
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

export function FollowUpPanel({
  request: r,
  history,
  demo,
  onSent,
}: {
  request: Inquiry;
  history: Update[];
  demo: boolean;
  onSent: (supplier: string, sent: NonNullable<Entry["sent"]>) => Promise<void>;
}) {
  const rows = followUps(r, history);
  if (!rows.length)
    return (
      <p>Nobody has been contacted yet. Send the first message in Suppliers.</p>
    );
  return (
    <>
      <p>
        Suppliers stay here until each quote is complete. You send every
        message.
      </p>
      {!readiness(r, history).ready && (
        <p>
          This request is not ready to quote. Get the buyer’s answers under
          Items before you chase prices.
        </p>
      )}
      {rows.map((f) => (
        <FollowUpCard
          key={f.supplier}
          f={f}
          demo={demo}
          onSent={(sent) => onSent(f.supplier, sent)}
        />
      ))}
    </>
  );
}

function FollowUpCard({
  f,
  demo,
  onSent,
}: {
  f: FollowUp;
  demo: boolean;
  onSent: (sent: NonNullable<Entry["sent"]>) => Promise<void>;
}) {
  const [lang, choose] = useState<Language>("km");
  const days = Math.floor((Date.now() - f.since) / 86400000);
  const ask = f.state === "Declined" ? "" : followUpMessage(f, lang);
  // Only a price that is not in writing yet needs the email.
  const written =
    f.state !== "Declined" && f.offers.some((o) => !o.offer.written)
      ? confirmation(f, lang)
      : "";
  return (
    <article>
      <div className="line">
        <b>{f.supplier}</b>
        <em data-follow={f.state}>{f.state}</em>
        <small>
          {f.answered ? "Replied " : "Asked "}
          {days < 1 ? "today" : days + (days === 1 ? " day ago" : " days ago")}
        </small>
      </div>
      {f.state !== "Declined" && f.missing.length > 0 && (
        <p>
          <strong>Missing</strong> · {f.missing.map((g) => g.en).join(" · ")}
        </p>
      )}
      {(ask || written) && <LanguageChoice lang={lang} choose={choose} />}
      {ask && (
        <details>
          <summary>
            {f.answered ? "Ask for what is missing" : "Send a reminder"}
          </summary>
          <MessageDraft
            key={ask}
            label={"Follow-up for " + f.supplier}
            text={ask}
            lang={lang}
            contact={f.contact}
            demo={demo}
            onSent={(channel) => onSent({ channel, language: lang })}
          />
        </details>
      )}
      {written && (
        <details>
          <summary>Get the price confirmed by email</summary>
          <MessageDraft
            key={written}
            label={"Price confirmation for " + f.supplier}
            text={written}
            lang={lang}
            contact={{ email: f.contact.email }}
            demo={demo}
          />
          <small>
            When the supplier answers, save the offer again in Shortlist with
            their email attached and “in writing” ticked.
          </small>
        </details>
      )}
    </article>
  );
}
