"use client";
import { useRef, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import {
  modelKey,
  offer as offerShape,
  paperKinds,
  paperStatuses,
  supplierKey,
  type Entry,
  type Inquiry,
  type Update,
  misfit,
  misfitReasons,
} from "@/lib/pilot";
import { validateFiles } from "@/lib/request";
import { plainUnit, registrationBadge } from "@/lib/research";
import {
  deskGroups,
  deskSuppliers,
  droppedLines,
  isOff,
  leadsFor,
  logosFor,
  memoryText,
  messageKinds,
  messageText,
  nextMessage,
  onlyLines,
  readiness,
  type DeskSupplier,
  type Known,
  type MessageKind,
} from "@/lib/followup";
import {
  hasEvidence,
  money,
  paperHistory,
  papers,
  paperStatus,
  readFacts,
  shortlist,
  target,
  today,
} from "@/lib/shortlist";
import { compose, type Language } from "@/lib/outreach";
import {
  ContactButtons,
  EditContact,
  PhoneField,
  readContact,
  VoiceNote,
} from "./contact";
import { LanguageChoice } from "./followup";
import { isRecording, Recording } from "./listen";
import { Registration } from "./registration";
import { Pictures } from "./research";
import { FileLinks } from "./shortlist";

export type Draft = Pick<Entry, "supplier" | "stage" | "note"> & Partial<Entry>;
// One call saves everything from one step, or nothing.
export type Save = (entries: Draft[], files?: File[]) => Promise<void>;
type Sent = NonNullable<Entry["sent"]>;

const unsaved =
  "Save could not be confirmed. Check the history before retrying.";
const readFiles = (fields: FormData) =>
  fields
    .getAll("file")
    .filter((f): f is File => f instanceof File && f.size > 0);
const day = (created: string) =>
  new Date(created).toLocaleDateString("en-GB", {
    timeZone: "Asia/Phnom_Penh",
    day: "numeric",
    month: "short",
  });

export default function SuppliersPanel({
  request: r,
  history,
  known,
  voiceReady,
  demo,
  save,
}: {
  request: Inquiry;
  // Every request, so earlier suppliers and their papers come back.
  history: Update[];
  known: Map<string, Known>;
  voiceReady: boolean;
  demo: boolean;
  save: Save;
}) {
  const [line, filter] = useState(0);
  const [picked, pick] = useState("");
  // On a phone the list and the supplier take turns.
  const [opened, open] = useState(false);
  const [adding, add] = useState(false);
  const [message, say] = useState("");
  // The supplier just ruled out, while the owner can still add why.
  const [ruled, ask] = useState<Draft>();
  const notify = (text: string, about?: Draft) => {
    say(text);
    ask(about);
  };
  const items = r.research?.items ?? [];
  const all = deskSuppliers(r, history, known);
  const shown = all.filter((s) => !line || s.lines.includes(line));
  const groups = deskGroups
    .map(({ title, states }) => ({
      title,
      rows: shown.filter((s) => states.includes(s.state)),
    }))
    .filter((g) => g.rows.length);
  const order = groups.flatMap((g) => g.rows);
  const row = shown.find((s) => s.key === picked) ?? order[0];
  const choose = (key: string) => {
    pick(key);
    open(true);
    add(false);
    notify("");
  };
  async function sent(s: DeskSupplier, how: Sent, about: string) {
    // An earlier supplier joins this request with its items and contact.
    const joins =
      s.lines.length > 0 && !leadsFor(r, history).get(s.key)?.matches.length;
    const { supplier } = s;
    const note = "Known from an earlier request.";
    await save([
      {
        supplier,
        stage: "Outreach",
        sent: how,
        note:
          messageKinds[how.message as MessageKind] +
          (how.channel === "Phone"
            ? " · Asked by phone"
            : " · Sent by " + how.channel) +
          (about && " · Only about: " + about.slice(0, 2500)),
      },
      ...(joins
        ? [
            {
              supplier,
              stage: "Match" as const,
              items: s.lines.map((n) => items[n - 1].name),
              note,
            },
          ]
        : []),
      ...(joins ? savedContact(s) : []),
    ]);
    const next =
      s.state === "Not asked"
        ? order.find((x) => x.state === "Not asked" && x.key !== s.key)
        : undefined;
    if (next) pick(next.key);
    notify(
      "Logged for " +
        s.supplier +
        "." +
        (next ? " Next: " + next.supplier + "." : ""),
    );
  }
  return (
    <div className={"suppliers" + (opened ? " opened" : "")}>
      <div className="names">
        {items.length > 1 && (
          <select
            aria-label="Show suppliers for"
            value={line}
            onChange={(e) => {
              filter(Number(e.target.value));
              pick("");
            }}
          >
            <option value={0}>All items</option>
            {shortlist(r, history).map(({ item, ready }, n) => (
              <option value={n + 1} key={n}>
                {ready} of {target} · {item.name}
              </option>
            ))}
          </select>
        )}
        {groups.map(({ title, rows }) => (
          <div key={title}>
            <h4>
              {title} · {rows.length}
            </h4>
            {rows.map((s) => (
              <button
                key={s.key}
                aria-pressed={!adding && s === row}
                onClick={() => choose(s.key)}
              >
                <b>{s.supplier}</b>
                <small>
                  {s.standing === "confirmed" &&
                    "✓ Registered · " + (s.talk ? "" : s.vat + " · ")}
                  {status(s) ||
                    s.lines.map((n) => items[n - 1].name).join(", ") ||
                    "No items chosen"}
                </small>
              </button>
            ))}
          </div>
        ))}
        {!order.length && (
          <p>
            {r.queued
              ? "Research has not run yet. Add anyone you already know."
              : "No suppliers here yet."}
          </p>
        )}
        <button
          className="add"
          aria-pressed={adding}
          onClick={() => {
            add(true);
            open(true);
            notify("");
          }}
        >
          <Plus size={17} />
          Add a supplier
        </button>
      </div>
      <div className="supplier">
        <button className="back" onClick={() => open(false)}>
          <ArrowLeft size={17} />
          Back to list
        </button>
        <div role="status">{message}</div>
        {ruled && (
          <div
            className="line"
            role="group"
            aria-label="Why it does not fit"
            style={{ marginBottom: 24 }}
          >
            <span>Why not {ruled.supplier}? (optional)</span>
            {misfitReasons.map((reason) => (
              <button
                key={reason}
                type="button"
                style={{ margin: 0 }}
                onClick={async () => {
                  // One tap, one entry.
                  ask(undefined);
                  try {
                    await save([{ ...ruled, reason }]);
                    say("Saved: " + ruled.supplier + ", " + reason + ".");
                  } catch {
                    say(unsaved);
                  }
                }}
              >
                {reason}
              </button>
            ))}
          </div>
        )}
        {adding ? (
          <AddSupplier
            request={r}
            save={async (name, entries) => {
              if (!all.some((s) => s.key === supplierKey(name)))
                await save(entries);
              filter(0);
              choose(supplierKey(name));
            }}
            cancel={() => {
              add(false);
              open(false);
            }}
          />
        ) : (
          row && (
            <Supplier
              // A new state starts a fresh panel with the right next step.
              key={row.key + row.state}
              request={r}
              history={history}
              s={row}
              voiceReady={voiceReady}
              demo={demo}
              save={save}
              onSent={(how, about) => sent(row, how, about)}
              onOff={() => {
                const rest = order.slice(order.indexOf(row) + 1);
                const next = [...rest, ...order].find(
                  (x) => x.key !== row.key && !isOff(x),
                );
                pick((next ?? row).key);
              }}
              notify={notify}
            />
          )
        )}
      </div>
    </div>
  );
}

// A supplier from an earlier request brings its contact when it joins this one.
const savedContact = ({ supplier, lead }: DeskSupplier): Draft[] => {
  const { email, telegram, phone } = lead;
  return email || telegram || phone
    ? [
        {
          supplier,
          stage: "Contact",
          contact: { email, telegram, phone },
          note: "Known from an earlier request.",
        },
      ]
    : [];
};

function status(s: DeskSupplier) {
  if (!s.talk || s.state === "Declined" || isOff(s)) return "";
  const days = Math.floor((Date.now() - s.talk.since) / 86400000);
  const when =
    (s.talk.answered ? "Replied " : "Asked ") +
    (days < 1 ? "today" : days === 1 ? "yesterday" : days + " days ago");
  const missing = s.talk.missing.length;
  return (
    when + (missing && s.talk.answered ? " · " + missing + " missing" : "")
  );
}

function Supplier({
  request: r,
  history,
  s,
  voiceReady,
  demo,
  save,
  onSent,
  onOff,
  notify,
}: {
  request: Inquiry;
  history: Update[];
  s: DeskSupplier;
  voiceReady: boolean;
  demo: boolean;
  save: Save;
  onSent: (how: Sent, about: string) => Promise<void>;
  // Taken off the list, so the next supplier opens.
  onOff: () => void;
  notify: (message: string, ruled?: Draft) => void;
}) {
  const off = isOff(s);
  const reason = misfit(history, r.reference, s.key)?.reason;
  const waiting = s.state === "Waiting";
  const [view, show] = useState<"message" | "reply" | "">(
    waiting
      ? "reply"
      : off || s.state === "Complete" || s.state === "Declined"
        ? ""
        : "message",
  );
  const [busy, lock] = useState(false);
  // Items left out of the next message.
  const [skipped, skip] = useState<number[]>([]);
  const about = s.lines.filter((n) => !skipped.includes(n));
  const items = r.research?.items ?? [];
  const mine = history.filter(
    (u) =>
      u.reference === r.reference && supplierKey(u.entry.supplier) === s.key,
  );
  const held = papers(
    paperHistory(r.reference, history, s.supplier),
    s.supplier,
  );
  // Papers saved for the same name in another request, not yet counted.
  const reusable = papers(history, s.supplier).filter(
    (p) => p.files.length && !held.find((h) => h.kind === p.kind)?.files.length,
  );
  const memory = s.known?.items.some((i) => i.reference !== r.reference)
    ? memoryText(s.known)
    : "";
  async function reuse() {
    lock(true);
    try {
      await save([
        {
          supplier: s.supplier,
          stage: "Reuse",
          note: "Same business, and it agrees to reuse its papers.",
        },
      ]);
      notify("Saved papers now count here.");
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  const names = s.lines.map((n) => items[n - 1].name);
  async function mark(as: "Closed" | "Fit", away: boolean) {
    const draft: Draft = {
      supplier: s.supplier,
      stage: as,
      ...(as === "Closed"
        ? {
            closed: away,
            note: away ? "Marked closed." : "Marked open again.",
          }
        : {
            fit: !away,
            items: names,
            note: away ? "Not a great fit." : "Put back on the list.",
          }),
    };
    lock(true);
    try {
      await save([draft]);
      notify(
        !away
          ? s.supplier + " is back on your list."
          : as === "Closed"
            ? s.supplier + " is off your lists. To undo, open it under Closed."
            : s.supplier +
              " is off this request. To undo, open it under Not a great fit.",
        as === "Fit" && away ? draft : undefined,
      );
      if (away) onOff();
    } catch {
      notify(unsaved);
      lock(false);
    }
  }
  return (
    <>
      <h3>
        {s.supplier}{" "}
        <em className={"registration " + s.standing}>
          {registrationBadge[s.standing]}
          {s.correction && " · set by you"}
        </em>
      </h3>
      <p>{[status(s), s.vat, memory].filter(Boolean).join(" · ")}</p>
      <Items
        request={r}
        history={history}
        s={s}
        skipped={skipped}
        skip={skip}
        save={save}
        fixed={off || s.state === "Declined"}
      />
      {s.talk &&
        !off &&
        s.state !== "Declined" &&
        s.talk.missing.length > 0 && (
          <p className="missing">
            <b>Still missing:</b>{" "}
            {s.talk.missing
              .map((g) => g.en.replace(/ missing$/, ""))
              .join(" · ")}
          </p>
        )}
      <div className="line">
        {off && (
          <span>
            {s.state === "Closed"
              ? "Closed, so it is off every list."
              : "Not a great fit, so it is off this request." +
                (reason ? " Why: " + reason + "." : "")}
          </span>
        )}
        {(off
          ? s.state === "Closed"
            ? ([["Open again", "Closed"]] as const)
            : ([["Put back", "Fit"]] as const)
          : ([
              ["Not a great fit", "Fit"],
              ["Mark as closed", "Closed"],
            ] as const)
        ).map(([label, as]) => (
          <button
            key={as}
            type="button"
            style={{ margin: 0 }}
            disabled={busy}
            onClick={() => mark(as, !off)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="modes" role="group" aria-label="Next step" hidden={off}>
        <button
          aria-pressed={view === "message"}
          onClick={() => show("message")}
        >
          Write to them
        </button>
        <button aria-pressed={view === "reply"} onClick={() => show("reply")}>
          Add their reply
        </button>
      </div>
      {/* Keep both mounted so switching never loses typed text. */}
      <div hidden={view !== "message"}>
        <Message
          request={r}
          history={history}
          s={
            about.length < s.lines.length ? onlyLines(r, history, s, about) : s
          }
          none={!about.length && s.lines.length > 0}
          voiceReady={voiceReady}
          demo={demo}
          onSent={(how) =>
            onSent(
              how,
              about.length < s.lines.length
                ? about.map((n) => items[n - 1].name).join(", ")
                : "",
            )
          }
          save={save}
        />
      </div>
      <div hidden={view !== "reply"}>
        <Reply
          key={mine.length}
          request={r}
          history={history}
          s={s}
          save={save}
          done={(text) => {
            notify(text);
            show("message");
          }}
        />
      </div>
      {(s.talk?.offers.length || held.some((p) => p.paper)) && (
        <div className="have">
          <h4>What you have</h4>
          {s.talk?.offers.map(({ offer: o, item }) => (
            <div key={modelKey(o)}>
              <b>
                {money(o.unitPrice, o.currency)} / {o.unit}
              </b>{" "}
              · {item.name} · {o.model && o.model + " · "} {o.quantity} {o.unit}
              <small>
                {[
                  ...readFacts(o.facts).map((f) => f.name + ": " + f.value),
                  "VAT: " + o.vat.toLowerCase(),
                  o.delivery,
                  o.payment,
                  o.differs && "Differs: " + o.differs,
                  o.unchecked && "Not checked against the original",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
          ))}
          <div className="line">
            {held.map(({ kind, paper }) => {
              if (!paper) return null;
              const state = paperStatus(kind, paper, today());
              return (
                <em key={kind} data-ok={state.ok}>
                  {state.label.en}
                </em>
              );
            })}
          </div>
        </div>
      )}
      {reusable.length > 0 && (
        <p className="missing">
          Papers saved from an earlier request:{" "}
          {reusable.map((p) => p.kind).join(", ")}.{" "}
          <button type="button" disabled={busy} onClick={reuse}>
            Same business and it agrees · Use them
          </button>
        </p>
      )}
      <details>
        <summary>Details, contact and papers</summary>
        <EditContact
          lead={s.lead}
          source={mine.find((u) => u.entry.contact)?.entry.note}
          save={(supplier, contact, note) =>
            save([{ supplier, stage: "Contact", contact, note }])
          }
        />
        <ItemPicker request={r} s={s} save={save} />
        <Registration
          lead={s.lead}
          correction={s.correction}
          save={(supplier, registration, note) =>
            save([{ supplier, stage: "Registration", registration, note }])
          }
        />
        <PaperForm request={r} history={history} s={s} save={save} />
        {s.lead.matches.map(
          (m, i) =>
            m.url && (
              <div key={i} className="match">
                <a href={m.url} target="_blank" rel="noreferrer">
                  {items[m.line - 1].name} · {new URL(m.url).hostname}
                </a>
                <small>
                  {m.listing} · To check: {m.check}
                </small>
              </div>
            ),
        )}
      </details>
      {mine.length > 0 && (
        <details>
          <summary>History · {mine.length}</summary>
          {mine.map(({ id, created, entry: e }) => (
            <div className="log" key={id}>
              <small>
                {day(created)} · {labels[e.stage] ?? e.stage}
                {e.offer &&
                  " · " +
                    money(e.offer.unitPrice, e.offer.currency) +
                    " · " +
                    e.offer.item +
                    (e.offer.model ? " · " + e.offer.model : "")}
                {e.price &&
                  " · " +
                    money(e.price.unitPrice, e.price.currency) +
                    " · " +
                    e.price.item}
                {e.total && " · USD " + e.total + " full order"}
              </small>
              <div>{e.note}</div>
              <FileLinks files={e.files} />
            </div>
          ))}
        </details>
      )}
    </>
  );
}
const labels: Partial<Record<Entry["stage"], string>> = {
  Outreach: "You wrote",
  "Needs details": "They replied",
  Declined: "Cannot supply",
  Offer: "Price",
  Proof: "Photo and proof",
  Match: "Items",
  Logo: "Logo",
  Closed: "Trading",
  Fit: "Fit",
  Reuse: "Papers reused",
};

// One row for each item: its logo, its price, and what to do with it alone.
function Items({
  request: r,
  history,
  s,
  skipped,
  skip,
  save,
  fixed,
}: {
  request: Inquiry;
  history: Update[];
  s: DeskSupplier;
  skipped: number[];
  skip: (lines: number[]) => void;
  save: Save;
  // Ruled out, so there is nothing to change.
  fixed: boolean;
}) {
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const items = r.research?.items ?? [];
  const { brief } = readiness(r, history);
  const { all, assumed } = logosFor(r, history, s.supplier);
  const dropped = fixed ? [] : droppedLines(r, history, s);
  const { supplier } = s;
  const several = s.lines.length > 1 && !fixed;
  async function store(...entries: Draft[]) {
    lock(true);
    notify("");
    try {
      await save(entries);
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  const supplies = (lines: number[], note: string) =>
    store(
      {
        supplier,
        stage: "Match",
        items: lines.map((n) => items[n - 1].name),
        note,
      },
      ...(leadsFor(r, history).get(s.key)?.matches.length
        ? []
        : savedContact(s)),
    );
  const logo = (name: string, on: boolean) =>
    store({
      supplier,
      stage: "Logo",
      items: on ? [...assumed, name] : assumed.filter((x) => x !== name),
      note:
        (on
          ? "Price with a logo, our assumption: "
          : "Price without a logo: ") + name,
    });
  return (
    <div className="wanted">
      {s.lines.map((n) => {
        const item = items[n - 1];
        const { artwork } = brief.items[n - 1];
        const ours = assumed.includes(item.name);
        const required = all.includes(item.name) && !ours;
        const offers = (s.talk?.offers ?? [])
          .map((o) => o.offer)
          .filter((o) => o.line === n);
        return (
          <div key={n} role="group" aria-label={item.name}>
            <label className="check">
              {several && (
                <input
                  type="checkbox"
                  aria-label={"Write about " + item.name}
                  checked={!skipped.includes(n)}
                  onChange={(e) =>
                    skip(
                      e.target.checked
                        ? skipped.filter((x) => x !== n)
                        : [...skipped, n],
                    )
                  }
                />
              )}
              <span>
                <b>{item.name}</b> ·{" "}
                {item.quantity === null
                  ? "quantity unknown"
                  : item.quantity + " " + plainUnit(item.unit)}
                {offers.map(
                  (o) =>
                    " · " +
                    (o.model ? o.model + " " : "") +
                    money(o.unitPrice, o.currency) +
                    " each" +
                    (o.logo ? " with a logo" : ""),
                )}
                {!offers.length && s.talk && " · No price yet"}
              </span>
            </label>
            <div className="line">
              <em data-ok={ours ? "false" : undefined} data-none={!required}>
                {required
                  ? "Logo or printing: buyer requires it" +
                    (artwork === "Needed" ? ", no artwork yet" : "")
                  : ours
                    ? "Logo: our assumption, buyer did not ask"
                    : artwork === "Not needed"
                      ? "No logo: buyer did not ask"
                      : "No logo mentioned by the buyer"}
              </em>
              {!fixed && !required && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => logo(item.name, !ours)}
                >
                  {ours ? "Price without a logo" : "Price with a logo"}
                </button>
              )}
              {several && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    supplies(
                      s.lines.filter((x) => x !== n),
                      "Cannot supply: " + item.name,
                    )
                  }
                >
                  They can’t supply this
                </button>
              )}
            </div>
          </div>
        );
      })}
      {dropped.map((n) => (
        <div key={n} className="line">
          <small>{items[n - 1].name} · Not from this supplier</small>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              supplies(
                [...s.lines, n].sort((a, b) => a - b),
                "Could supply: " + items[n - 1].name,
              )
            }
          >
            Put back
          </button>
        </div>
      ))}
      <div role="status">{message}</div>
    </div>
  );
}

function Message({
  request: r,
  history,
  s,
  none,
  voiceReady,
  demo,
  onSent,
  save,
}: {
  request: Inquiry;
  history: Update[];
  s: DeskSupplier;
  // Every item is unticked.
  none: boolean;
  voiceReady: boolean;
  demo: boolean;
  onSent: (how: Sent) => Promise<void>;
  save: Save;
}) {
  const [lang, choose] = useState<Language>("km");
  const [chosen, change] = useState<MessageKind>();
  const kind = chosen ?? nextMessage(s);
  const text = (k: MessageKind) => messageText(k, r, history, s, lang);
  const kinds = (Object.keys(messageKinds) as MessageKind[]).filter(
    (k) => k === kind || text(k),
  );
  const gaps =
    kind === "quote"
      ? readiness(r, history).gaps.filter(
          (g) => !g.lines || g.lines.some((n) => s.lines.includes(n)),
        )
      : [];
  if (!r.research?.items.length)
    return <p>Drafts start once this request has a list of items.</p>;
  if (none) return <p>Tick at least one item to write about it.</p>;
  if (!s.lines.length) return <ItemPicker request={r} s={s} save={save} open />;
  return (
    <>
      <div className="line choices">
        <select
          aria-label="Message"
          value={kind}
          onChange={(e) => change(e.target.value as MessageKind)}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {k === "follow" && !s.talk?.answered
                ? "Send a reminder"
                : messageKinds[k]}
            </option>
          ))}
        </select>
        <LanguageChoice lang={lang} choose={choose} />
      </div>
      {gaps.length > 0 && (
        <p className="missing">
          <b>Not in the buyer’s request:</b>{" "}
          {gaps.map((g) => g.en.split(":")[0]).join(" · ")}. You can still send
          this. Tell the buyer what each price assumes.
        </p>
      )}
      {text(kind) ? (
        <Send
          key={text(kind)}
          original={text(kind)}
          lang={lang}
          kind={kind}
          s={s}
          voiceReady={voiceReady}
          demo={demo}
          onSent={onSent}
        />
      ) : (
        <p>Nothing left to ask.</p>
      )}
      {kind === "quote" && <Pictures data={r.research} lines={s.lines} />}
      {kind === "confirm" && (
        <small>
          When they confirm, add their reply with the same price and leave “call
          or voice note” unticked.
        </small>
      )}
    </>
  );
}

// Nothing leaves this page until the owner sends it from their own app.
function Send({
  original,
  lang,
  kind,
  s,
  voiceReady,
  demo,
  onSent,
}: {
  original: string;
  lang: Language;
  kind: MessageKind;
  s: DeskSupplier;
  voiceReady: boolean;
  demo: boolean;
  onSent: (how: Sent) => Promise<void>;
}) {
  const [text, edit] = useState(original);
  const [channel, via] = useState<Sent["channel"]>();
  const [voice, toggle] = useState(false);
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied.");
    } catch {
      field.current?.select();
      notify("Copy the selected text.");
    }
    via(compose("Telegram", s.lead) || !s.lead.email ? "Telegram" : "Email");
  }
  async function log() {
    if (!channel) return;
    lock(true);
    try {
      await onSent({ channel, language: lang, message: kind });
      via(undefined);
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="outreach">
      <textarea
        ref={field}
        aria-label={"Message to " + s.supplier}
        lang={lang}
        rows={Math.min(26, text.split("\n").length + 4)}
        value={text}
        onChange={(e) => {
          edit(e.target.value);
          notify("");
        }}
      />
      <div className="line">
        <ContactButtons
          contact={s.lead}
          text={text}
          lang={lang}
          demo={demo}
          onOpen={via}
        />
        <button className="channel" onClick={copy} disabled={!text.trim()}>
          Copy
        </button>
        <button aria-expanded={voice} onClick={() => toggle(!voice)}>
          Voice
        </button>
        {channel && (
          <button className="action" disabled={busy} onClick={log}>
            {busy ? "Saving…" : channel === "Phone" ? "I called" : "I sent it"}
          </button>
        )}
        <span role="status">{message}</span>
      </div>
      {!s.lead.email && !s.lead.telegram && !s.lead.phone && (
        <small>
          No phone, Telegram or email saved. Copy the message, or add a contact
          under Details.
        </small>
      )}
      {voice && (
        <VoiceNote
          text={text}
          lang={lang}
          ready={voiceReady}
          onExport={() => via("Voice")}
        />
      )}
    </div>
  );
}

// Everything from one reply: the words, files, prices and papers.
function Reply({
  request: r,
  history,
  s,
  save,
  done,
}: {
  request: Inquiry;
  history: Update[];
  s: DeskSupplier;
  save: Save;
  done: (message: string) => void;
}) {
  const items = r.research?.items ?? [];
  const { assumed } = logosFor(r, history, s.supplier);
  const offers = s.talk?.offers.map((o) => o.offer) ?? [];
  const last = offers.at(0);
  // One row for each model they offer. An item starts with one empty row.
  const [prices, price] = useState(() =>
    s.lines.flatMap((line) => {
      const held = offers.filter((o) => o.line === line);
      return (held.length ? held : [undefined]).map((old) => ({
        id: crypto.randomUUID() as string,
        line,
        old,
        value: old ? String(old.unitPrice) : "",
      }));
    }),
  );
  const [ticked, tick] = useState<string[]>([]);
  const [declined, refuse] = useState(false);
  const [spoken, say] = useState(!!last && !last.written);
  const [recordings, record] = useState<File[]>([]);
  const words = useRef<HTMLTextAreaElement>(null);
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const held = papers(
    paperHistory(r.reference, history, s.supplier),
    s.supplier,
  );
  const wanted = paperKinds.filter(
    (kind) =>
      kind !== "Sample invoice" &&
      !paperStatus(kind, held.find((p) => p.kind === kind)?.paper, today()).ok,
  );
  const priced = prices.filter((p) => p.value);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    const files = readFiles(fields);
    const note = text("note") || (files.length ? "Sent files." : "");
    if (validateFiles(files))
      return notify(
        "Attach up to 20 files, 25 MB in all. Empty files and programs are refused.",
      );
    if (!note) return notify("Paste their reply or attach what they sent.");
    if (note.length > 3000)
      return notify("Keep the reply under 3,000 characters.");
    const { supplier } = s;
    const kept = declined ? [] : ticked;
    if (kept.some((k) => k !== "No VAT") && !files.length)
      return notify("Attach the certificate file or photo.");
    const entries: Draft[] = [
      { supplier, note, stage: declined ? "Declined" : "Needs details" },
      ...kept.map((kind): Draft => {
        const none = kind === "No VAT";
        const paper = none ? "VAT" : (kind as (typeof paperKinds)[number]);
        return {
          supplier,
          stage: "Paper",
          note: none ? "Says it is not VAT registered." : paper + " received",
          paper: {
            kind: paper,
            status: none ? "None" : "Received",
            ...(paper === "Patent tax" ? { year: Number(text("year")) } : {}),
          },
        };
      }),
    ];
    for (const { id, line, old, value } of declined ? [] : priced) {
      const item = items[line - 1];
      const offer: NonNullable<Entry["offer"]> = {
        line,
        item: item.name,
        unit: item.unit,
        quantity: Number(text("quantity" + id)),
        unitPrice: Number(value),
        currency: text("currency") as "USD" | "KHR",
        vat: text("vat") as NonNullable<Entry["offer"]>["vat"],
        delivery: text("delivery"),
        payment: text("payment"),
        validUntil: text("validUntil") || undefined,
        written: !spoken,
        differs: text("differs" + id) || undefined,
        model: text("model" + id) || undefined,
        facts:
          text("facts" + id)
            .split("\n")
            .map((f) => f.trim())
            .filter(Boolean)
            .join("\n") || undefined,
        pick: old?.pick,
        out: old?.out,
      };
      // An unchanged price keeps what it was given for.
      if (
        old?.unitPrice === offer.unitPrice
          ? old.logo
          : assumed.includes(item.name)
      )
        offer.logo = true;
      const same =
        old &&
        (Object.keys({ ...old, ...offer }) as (keyof typeof offer)[]).every(
          // Saving words again is not a check of a price Claude read.
          (k) => k === "unchecked" || old[k] === offer[k],
        );
      if (!same)
        entries.push({
          supplier,
          stage: "Offer",
          note: "Price for " + item.name,
          offer,
        });
    }
    const names = entries.flatMap((e) => (e.offer ? modelKey(e.offer) : []));
    if (new Set(names).size < names.length)
      return notify("Give each model of an item its own name.");
    if (
      entries.some(
        (e) =>
          e.offer?.facts &&
          !offerShape.shape.facts.safeParse(e.offer.facts).success,
      )
    )
      return notify(
        "Write each fact on its own line, such as Range: 120 km. Up to 8 lines.",
      );
    lock(true);
    notify("");
    try {
      await save(entries, files);
      done("Reply saved.");
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  return (
    <form className="reply" onSubmit={submit}>
      <label>
        Paste what they wrote
        <textarea ref={words} name="note" rows={4} />
      </label>
      <label>
        Files, photos or voice notes they sent
        <input
          type="file"
          name="file"
          multiple
          onChange={(e) => {
            const heard = [...(e.target.files ?? [])].filter(isRecording);
            record(heard);
            if (heard.length) say(true);
          }}
        />
      </label>
      {recordings.map((f, i) => (
        <Recording
          key={i + f.name + f.lastModified}
          file={f}
          onText={(text) => {
            const box = words.current;
            // The label tells later readers that a computer wrote this.
            if (box)
              box.value = [box.value.trim(), "[Voice note] " + text]
                .filter(Boolean)
                .join("\n");
          }}
        />
      ))}
      <label className="check">
        <input
          type="checkbox"
          checked={declined}
          onChange={(e) => refuse(e.target.checked)}
        />
        They cannot supply this
      </label>
      {!declined && (
        <>
          {s.lines.length > 0 && (
            <fieldset>
              <legend>Prices, if they gave any</legend>
              {prices.map(({ id, line: n, old, value }) => {
                const several =
                  prices.filter((p) => p.line === n).length > 1 || !!old?.model;
                const lastRow = prices.findLast((p) => p.line === n)?.id === id;
                return (
                  <div className="price" key={id}>
                    <span>{items[n - 1].name}</span>
                    <label>
                      Price per {items[n - 1].unit}
                      <input
                        type="number"
                        step="any"
                        min="0.000001"
                        value={value}
                        onChange={(e) =>
                          price(
                            prices.map((p) =>
                              p.id === id ? { ...p, value: e.target.value } : p,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Quantity
                      <input
                        name={"quantity" + id}
                        type="number"
                        step="any"
                        min="0.000001"
                        required={!!value}
                        defaultValue={
                          old?.quantity ?? items[n - 1].quantity ?? ""
                        }
                      />
                    </label>
                    {value && (
                      <>
                        {several && (
                          <label className="differs">
                            Model
                            <input
                              name={"model" + id}
                              maxLength={60}
                              required
                              // A saved name ties new prices to this model.
                              readOnly={!!old?.model}
                              placeholder="1.60 m"
                              defaultValue={old?.model}
                            />
                          </label>
                        )}
                        <label className="differs">
                          Main facts, one on each line
                          <textarea
                            name={"facts" + id}
                            rows={3}
                            placeholder={"Load: 1.5 tons\nRange: 120 km"}
                            defaultValue={old?.facts}
                          />
                        </label>
                        <label className="differs">
                          How it differs from the request, if it does
                          <input
                            name={"differs" + id}
                            maxLength={400}
                            placeholder="84 cm, not 91 cm. The buyer sees this."
                            defaultValue={old?.differs}
                          />
                        </label>
                        {lastRow && (
                          <button
                            type="button"
                            className="channel"
                            onClick={() =>
                              price(
                                prices.flatMap((p) =>
                                  p.id === id
                                    ? [
                                        p,
                                        {
                                          id: crypto.randomUUID(),
                                          line: n,
                                          old: undefined,
                                          value: "",
                                        },
                                      ]
                                    : [p],
                                ),
                              )
                            }
                          >
                            Add another model
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
              {priced.length > 0 && (
                <>
                  <div className="pair">
                    <label>
                      Currency
                      <select name="currency" defaultValue={last?.currency}>
                        <option>USD</option>
                        <option>KHR</option>
                      </select>
                    </label>
                    <label>
                      VAT
                      <select name="vat" defaultValue={last?.vat ?? "Unknown"}>
                        <option value="Unknown">They did not say</option>
                        <option>Included</option>
                        <option>Not included</option>
                        <option>Not charged</option>
                      </select>
                    </label>
                    <label>
                      Delivery
                      <input
                        name="delivery"
                        maxLength={240}
                        placeholder="Time, place and cost"
                        defaultValue={last?.delivery}
                      />
                    </label>
                    <label>
                      Payment terms
                      <input
                        name="payment"
                        maxLength={240}
                        placeholder="50% deposit, 50% on delivery"
                        defaultValue={last?.payment}
                      />
                    </label>
                    <label>
                      Price valid until
                      <input
                        name="validUntil"
                        type="date"
                        defaultValue={last?.validUntil}
                      />
                    </label>
                  </div>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={spoken}
                      onChange={(e) => say(e.target.checked)}
                    />
                    They said this in a call or voice note, not in writing
                  </label>
                </>
              )}
            </fieldset>
          )}
          {wanted.length > 0 && (
            <fieldset>
              <legend>Papers in these files</legend>
              {[...wanted, ...(wanted.includes("VAT") ? ["No VAT"] : [])].map(
                (kind) => (
                  <label className="check" key={kind}>
                    <input
                      type="checkbox"
                      checked={ticked.includes(kind)}
                      // One VAT answer at a time.
                      onChange={(e) =>
                        tick([
                          ...ticked.filter(
                            (k) =>
                              k !== kind &&
                              !(k.endsWith("VAT") && kind.endsWith("VAT")),
                          ),
                          ...(e.target.checked ? [kind] : []),
                        ])
                      }
                    />
                    {kind === "No VAT"
                      ? "They are not VAT registered"
                      : kind + " certificate"}
                  </label>
                ),
              )}
              {ticked.includes("Patent tax") && <Year />}
            </fieldset>
          )}
        </>
      )}
      <div className="line">
        <button className="action" disabled={busy}>
          {busy ? "Saving…" : "Save reply"}
        </button>
        <span role="status">{message}</span>
      </div>
    </form>
  );
}

const Year = () => (
  <label>
    Year on the patent tax certificate
    <input
      required
      name="year"
      type="number"
      min={2020}
      max={2100}
      defaultValue={today().slice(0, 4)}
    />
  </label>
);

function ItemBoxes({
  request: r,
  checked,
}: {
  request: Inquiry;
  checked: number[];
}) {
  return r.research?.items.map((item, n) => (
    <label className="check" key={n}>
      <input
        type="checkbox"
        name="item"
        value={item.name}
        defaultChecked={checked.includes(n + 1)}
      />
      {item.name}
    </label>
  ));
}

function ItemPicker({
  request: r,
  s,
  save,
  open = false,
}: {
  request: Inquiry;
  s: DeskSupplier;
  save: Save;
  open?: boolean;
}) {
  const [editing, edit] = useState(open);
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  if (!r.research?.items.length) return null;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const items = new FormData(event.currentTarget).getAll("item").map(String);
    if (!items.length) return notify("Choose at least one item.");
    lock(true);
    try {
      await save([
        {
          supplier: s.supplier,
          stage: "Match",
          items,
          note: "Could supply: " + items.join(", ").slice(0, 2900),
        },
      ]);
      edit(open);
      notify("");
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  if (!editing)
    return (
      <button type="button" onClick={() => edit(true)}>
        Change items
      </button>
    );
  return (
    <form onSubmit={submit}>
      <b>Which items could they supply?</b>
      <ItemBoxes request={r} checked={s.lines} />
      <div className="line">
        <button className="action" disabled={busy}>
          {busy ? "Saving…" : "Save items"}
        </button>
        {!open && (
          <button type="button" onClick={() => edit(false)}>
            Cancel
          </button>
        )}
        <span role="status">{message}</span>
      </div>
    </form>
  );
}

function AddSupplier({
  request: r,
  save,
  cancel,
}: {
  request: Inquiry;
  save: (name: string, entries: Draft[]) => Promise<void>;
  cancel: () => void;
}) {
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const items = r.research?.items ?? [];
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const supplier = String(fields.get("supplier")).trim();
    const note = String(fields.get("source")).trim();
    const contact = readContact(fields);
    const chosen = fields.getAll("item").map(String);
    if (!contact) return notify("Check the phone, Telegram or email.");
    if (!supplier || !note) return notify("Add a name and where you found it.");
    if (items.length && !chosen.length)
      return notify("Choose at least one item.");
    lock(true);
    try {
      await save(supplier, [
        { supplier, stage: "Match", items: chosen, note },
        ...(contact.email || contact.telegram || contact.phone
          ? [{ supplier, stage: "Contact" as const, contact, note }]
          : []),
      ]);
    } catch {
      notify(unsaved);
      lock(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <h3>Add a supplier</h3>
      <label>
        Name
        <input name="supplier" required maxLength={120} />
      </label>
      <div className="pair">
        <PhoneField />
        <label>
          Telegram username
          <input
            name="telegram"
            maxLength={64}
            placeholder="@username or t.me/username"
          />
        </label>
        <label>
          Email
          <input name="email" type="email" maxLength={160} />
        </label>
      </div>
      <label>
        Where did you find them?
        <input
          name="source"
          required
          maxLength={500}
          placeholder="Facebook page, a friend, the market"
        />
      </label>
      {items.length > 0 && (
        <fieldset>
          <legend>Which items could they supply?</legend>
          <ItemBoxes request={r} checked={items.length === 1 ? [1] : []} />
        </fieldset>
      )}
      <div className="line">
        <button className="action" disabled={busy}>
          {busy ? "Saving…" : "Add supplier"}
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <span role="status">{message}</span>
      </div>
    </form>
  );
}

// Record a check, a problem, or a paper the supplier does not have.
function PaperForm({
  request: r,
  history,
  s,
  save,
}: {
  request: Inquiry;
  history: Update[];
  s: DeskSupplier;
  save: Save;
}) {
  const [editing, edit] = useState(false);
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    const files = readFiles(fields);
    if (validateFiles(files))
      return notify(
        "Attach up to 20 files, 25 MB in all. Empty files and programs are refused.",
      );
    const kind = text("kind") as (typeof paperKinds)[number];
    const status = text("status") as (typeof paperStatuses)[number];
    const entry: Draft = {
      supplier: s.supplier,
      stage: "Paper",
      note: text("note") || kind + " · " + status,
      paper: {
        kind,
        status,
        year: text("year") ? Number(text("year")) : undefined,
        ...(status === "Checked"
          ? { checkedOn: text("checkedOn"), method: text("method") }
          : {}),
      },
    };
    const mine = history.filter((u) => u.reference === r.reference);
    if (!files.length && !hasEvidence(mine, entry as Entry))
      return notify("Attach the certificate file or photo.");
    lock(true);
    try {
      await save([entry], files);
      edit(false);
      notify("");
    } catch {
      notify(unsaved);
    } finally {
      lock(false);
    }
  }
  if (!editing)
    return (
      <button type="button" onClick={() => edit(true)}>
        Mark a paper as checked
      </button>
    );
  return (
    <form onSubmit={submit}>
      <PaperFields />
      <label>
        File or photo
        <input type="file" name="file" multiple />
      </label>
      <label>
        Private note
        <input name="note" maxLength={3000} />
      </label>
      <div className="line">
        <button className="action" disabled={busy}>
          {busy ? "Saving…" : "Save paper"}
        </button>
        <button type="button" onClick={() => edit(false)}>
          Cancel
        </button>
        <span role="status">{message}</span>
      </div>
    </form>
  );
}

function PaperFields() {
  const [kind, setKind] = useState<string>("Registration");
  const [status, setStatus] = useState<string>("Checked");
  const held = status === "Received" || status === "Checked";
  return (
    <>
      <div className="pair">
        <label>
          Paper
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {paperKinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {paperStatuses.map((s) => (
              <option key={s} value={s}>
                {s === "None" ? "Supplier has none" : s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {kind === "Patent tax" && held && <Year />}
      {status === "Checked" && (
        <div className="pair">
          <label>
            Checked on
            <input
              required
              name="checkedOn"
              type="date"
              max={today()}
              defaultValue={today()}
            />
          </label>
          <label>
            How it was checked (the buyer sees this)
            <input
              required
              name="method"
              maxLength={120}
              placeholder="e.g. GDT Check & Track app"
            />
          </label>
        </div>
      )}
    </>
  );
}
