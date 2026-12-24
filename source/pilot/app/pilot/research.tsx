"use client";
import { useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import {
  ContactButtons,
  VoiceNote,
  EditContact,
  type SaveContact,
} from "./contact";
import { Registration, type SaveRegistration } from "./registration";
import type { Language } from "@/lib/outreach";
import {
  correctionFor,
  supplierKey,
  type Inquiry,
  type Entry,
  type Update,
} from "@/lib/pilot";
import {
  summary,
  draftInquiry,
  firstInquiry,
  rankedLeads,
  registrationBadge,
} from "@/lib/research";

import type { Research } from "@/lib/research";
import {
  latestBrief,
  memoryText,
  readiness,
  savedLeads,
  type Known,
} from "@/lib/followup";

function Pictures({ data, lines }: { data: Research; lines: number[] }) {
  const photos = data.photos?.filter((p) => lines.includes(p.line));
  if (!photos?.length) return null;
  return (
    <div className="line photos">
      {photos.map((p, index) => (
        <a
          key={index}
          href={p.data}
          download={"item-" + p.line + "-" + (index + 1)}
          referrerPolicy="no-referrer"
        >
          <img
            loading="lazy"
            src={p.data}
            alt={p.label}
            width={116}
            height={82}
          />
          <span>{p.label}</span>
          <span>ទាញយករូបភាព · Download</span>
        </a>
      ))}
    </div>
  );
}
function Draft({
  lead,
  data,
  demo,
  voiceReady,
  onSent,
  latest,
  brief,
  gaps,
}: {
  lead: Research["leads"][number];
  data: Research;
  demo: boolean;
  voiceReady: boolean;
  onSent: (supplier: string, sent: NonNullable<Entry["sent"]>) => Promise<void>;
  latest?: Update;
  brief?: Entry["brief"];
  // What the buyer still has to answer about this supplier's items.
  gaps: string[];
}) {
  const [lang, choose] = useState<Language>("km");
  // Start with registration. Move to the full quote request once contacted.
  const [first, setFirst] = useState(!latest);
  const [drafts, edit] = useState(() => ({
    first: {
      km: firstInquiry(lead, data.items, "km"),
      en: firstInquiry(lead, data.items, "en"),
    },
    quote: {
      km: draftInquiry(lead, data.items, "km", brief),
      en: draftInquiry(lead, data.items, "en", brief),
    },
  }));
  const step = first ? "first" : "quote";
  const [message, notify] = useState("");
  const [voice, toggle] = useState(false);
  const [anyway, proceed] = useState(false);
  const [opened, setOpened] = useState<NonNullable<Entry["sent"]>>();
  const [busy, lock] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = drafts[step][lang];
  const held = !first && gaps.length > 0 && !anyway;
  const km = lang === "km";
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify(km ? "បានចម្លងហើយ។" : "Draft copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      notify(
        km ? "សូមចម្លងអត្ថបទដែលបានជ្រើសរើស។" : "Copy the selected text manually.",
      );
    }
  }
  async function confirm() {
    if (!opened || busy) return;
    lock(true);
    try {
      await onSent(lead.supplier, opened);
      setOpened(undefined);
      notify("Sent message logged.");
    } catch {
      notify("Save unconfirmed. Check activity before retrying.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="outreach">
      <div className="line">
        <div className="choose-lang" role="group" aria-label="Message">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              aria-pressed={first === value}
              onClick={() => {
                setFirst(value);
                notify("");
              }}
            >
              {value ? "1. Registration first" : "2. Quote request"}
            </button>
          ))}
        </div>
        <div className="choose-lang" role="group" aria-label="ភាសា / Language">
          {(["km", "en"] as const).map((code) => (
            <button
              key={code}
              lang={code}
              aria-pressed={code === lang}
              onClick={() => {
                choose(code);
                notify("");
              }}
            >
              {code === "km" ? "ខ្មែរ" : "English"}
            </button>
          ))}
        </div>
      </div>
      {held && (
        <div className="ask">
          <b>Not ready to quote</b>
          <p>
            Suppliers will come back with questions about: {gaps.join(" · ")}.
            Ask the buyer first, under Items.
          </p>
          <button type="button" onClick={() => proceed(true)}>
            Ask for a price anyway
          </button>
        </div>
      )}
      <div hidden={held}>
        <details>
          <summary>
            {km ? "ពិនិត្យ និងកែសម្រួល · Review draft" : "Review and edit draft"}
          </summary>
          <textarea
            rows={8}
            lang={lang}
            ref={field}
            aria-label={"Draft for " + lead.supplier}
            value={text}
            onChange={(e) => {
              edit({
                ...drafts,
                [step]: { ...drafts[step], [lang]: e.target.value },
              });
              notify("");
            }}
          />
          <Pictures data={data} lines={lead.matches.map((m) => m.line)} />
        </details>
        <div className="line" style={{ marginTop: 12 }}>
          <ContactButtons
            key={step + lang}
            contact={lead}
            lang={lang}
            text={text}
            demo={demo}
            onOpen={(channel) => {
              setOpened({ channel, language: lang });
              notify("");
            }}
          />
          <button
            className="channel"
            aria-expanded={voice}
            onClick={() => toggle(!voice)}
          >
            <Volume2 size={17} />
            Voice
          </button>
          <button onClick={copy} disabled={!text.trim()}>
            {km ? "ចម្លងសារ" : "Copy draft"}
          </button>
        </div>
        <small>
          {!lead.email && !lead.telegram && "No direct contact listed. "}
          Review the draft in your app and attach photos manually. Nothing sends
          automatically.
        </small>
        {voice && (
          <VoiceNote
            text={text}
            lang={lang}
            ready={voiceReady}
            onExport={() => setOpened({ channel: "Voice", language: lang })}
          />
        )}
      </div>
      {opened && (
        <div className="line" style={{ marginTop: 12 }}>
          <button className="action" disabled={busy} onClick={confirm}>
            {busy ? "Saving…" : "I sent it · Log " + opened.channel}
          </button>
          <button disabled={busy} onClick={() => setOpened(undefined)}>
            Dismiss
          </button>
        </div>
      )}
      <div role="status">{message}</div>
      {latest && (
        <small>
          Last sent · {latest.entry.sent?.channel} ·{" "}
          {latest.entry.sent?.language === "km" ? "Khmer" : "English"} ·{" "}
          {new Date(latest.created).toLocaleString("en-GB", {
            timeZone: "Asia/Phnom_Penh",
          })}{" "}
          Phnom Penh
        </small>
      )}
    </div>
  );
}

export default function ResearchPanel({
  view,
  request: r,
  onLog,
  onSent,
  onContact,
  onRegistration,
  history,
  everything,
  known,
  voiceReady,
  editing,
}: {
  view: string;
  request: Inquiry;
  onLog: (supplier: string, price?: boolean) => void;
  onSent: (supplier: string, sent: NonNullable<Entry["sent"]>) => Promise<void>;
  onContact: SaveContact;
  onRegistration: SaveRegistration;
  history: Update[];
  everything: Update[];
  known: Map<string, Known>;
  voiceReady: boolean;
  editing: boolean;
}) {
  const data = r.research;
  const [line, setLine] = useState(0),
    [correct, setCorrect] = useState(false),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  if (!data && !r.queued)
    return <p>No research yet. You can still add a supplier in Replies.</p>;
  if (!data)
    return (
      <article>
        <b>Supplier research queued</b>
        <p>
          The next research run will check this request. You can log replies at
          any time.
        </p>
      </article>
    );
  const { items, leads, questions } = data;
  const shown = rankedLeads(leads, line);
  const missing = readiness(r, history).gaps;
  const latest = latestBrief(r, history);
  const saved = savedLeads(r, known, everything).filter(
    ({ lead }) => !line || lead.matches.some((m) => m.line === line),
  );
  const draft = (l: Research["leads"][number]) => (
    <Draft
      data={data}
      lead={l}
      key={r.reference + r.checkedAt + latest?.id}
      demo={r.reference === "EXAMPLE"}
      voiceReady={voiceReady}
      onSent={onSent}
      brief={latest?.entry.brief}
      gaps={missing
        .filter(
          (g) => !g.lines || l.matches.some((m) => g.lines!.includes(m.line)),
        )
        .map((g) => g.en)}
      latest={history.find(
        (h) => h.entry.sent && h.entry.supplier === l.supplier,
      )}
    />
  );
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const changed = items.map((_, i) => ({
      name: form.get("n" + i),
      quantity: form.get("q" + i) ? Number(form.get("q" + i)) : null,
      unit: form.get("u" + i),
      specs: form.get("s" + i),
    }));
    setBusy(true);
    try {
      const saved = await fetch("/api/research", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: r.reference,
          completed: r.checkedAt,
          items: changed,
        }),
      });
      if (!saved.ok) throw Error();
      setCorrect(false);
      setLine(0);
      setStatus("Corrections saved. Research queued. Refreshing the list…");
    } catch {
      setStatus("Could not save. Check the latest version and try again.");
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = r.reference + "-research.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="sourcing">
      <div hidden={view !== "Items"}>
        <div className="bar">
          <h3>Requested items · {items.length}</h3>
          <div className="line">
            {!r.queued && items.length > 0 && r.reference !== "EXAMPLE" && (
              <button onClick={() => setCorrect(!correct)}>
                {correct ? "Cancel" : "Edit items"}
              </button>
            )}
            <button onClick={download}>Export JSON</button>
          </div>
        </div>
        {correct ? (
          <form onSubmit={save}>
            {items.map((item, i) => (
              <fieldset key={i}>
                <legend>Item {i + 1}</legend>
                <label>
                  Product or service
                  <input
                    name={"n" + i}
                    required
                    maxLength={180}
                    defaultValue={item.name}
                  />
                </label>
                <div className="pair">
                  <label>
                    Quantity
                    <input
                      name={"q" + i}
                      type="number"
                      min="0.000001"
                      step="any"
                      defaultValue={item.quantity ?? ""}
                    />
                  </label>
                  <label>
                    Unit
                    <input
                      name={"u" + i}
                      required
                      maxLength={50}
                      defaultValue={item.unit}
                    />
                  </label>
                </div>
                <label>
                  Specifications
                  <textarea
                    name={"s" + i}
                    rows={4}
                    maxLength={1400}
                    required
                    defaultValue={item.specs}
                  />
                </label>
              </fieldset>
            ))}
            <p>
              Saving clears old suggestions and queues a new search. Your
              supplier log stays intact.
            </p>
            <button disabled={busy} className="action">
              Save and research again
            </button>
          </form>
        ) : (
          items.map((i, n) => (
            <div className="part" key={n}>
              <div className="item-row">
                <Pictures data={data} lines={[n + 1]} />
                <div>
                  <b>{summary(i)}</b>
                  {i.khmer && <div lang="km">{i.khmer.name}</div>}
                  <small>{i.evidence}</small>
                  {r.files.length > 0 &&
                    !data.photos?.some((p) => p.line === n + 1) && (
                      <small>
                        {r.queued
                          ? "Photo review pending"
                          : data.photoLines || data.version === 2
                            ? "No matching product photo found"
                            : "No photo linked yet"}
                      </small>
                    )}
                  <p>{i.specs}</p>
                </div>
              </div>
              <details>
                <summary>Search terms and shop types</summary>
                {i.categories?.length ? (
                  <p>{i.categories.join(" · ")}</p>
                ) : null}
                <p>{i.terms.join(" · ")}</p>
              </details>
            </div>
          ))
        )}
        {questions.length > 0 && (
          <div className="ask">
            <b>To clarify</b>
            <ul>
              {questions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </div>
        )}
        <div role="status">{status}</div>
      </div>
      <div hidden={view !== "Suppliers"}>
        {data.sources?.length ? (
          <details>
            <summary>
              ប្រភពស្រាវជ្រាវ · Sources checked ({data.sources.length})
            </summary>
            {data.sources.map((s, i) => (
              <p key={i}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.source}
                </a>{" "}
                · {s.detail}
              </p>
            ))}
          </details>
        ) : null}
        {r.queued ? (
          <p>Updated research queued.</p>
        ) : (
          <>
            {saved.length > 0 && (
              <>
                <h3>Suppliers you already know · {saved.length}</h3>
                {saved.map(({ lead: l, known: k, registered }) => (
                  <article key={l.supplier}>
                    <div className="line">
                      <b>{l.supplier}</b>
                      {registered && (
                        <em
                          className={
                            "registration " +
                            registered.entry.registration!.status
                          }
                        >
                          {
                            registrationBadge[
                              registered.entry.registration!.status
                            ]
                          }
                        </em>
                      )}
                    </div>
                    <p>{memoryText(k)}</p>
                    <small>
                      Seen before for:{" "}
                      {l.matches.map((m) => items[m.line - 1].name).join(", ")}
                    </small>
                    {draft(l)}
                    {!editing && (
                      <button onClick={() => onLog(l.supplier)}>
                        Log reply
                      </button>
                    )}
                  </article>
                ))}
              </>
            )}
            <div className="bar">
              <h3>Supplier leads · {shown.length}</h3>
              {items.length > 1 && (
                <label>
                  <span>Filter </span>
                  <select
                    aria-label="Filter leads by item"
                    value={line}
                    onChange={(e) => setLine(Number(e.target.value))}
                  >
                    <option value={0}>All items</option>
                    {items.map((i, n) => (
                      <option value={n + 1} key={n}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <small>
              Public listings · {r.checkedAt?.slice(0, 10)} · Confirm stock and
              terms directly. Nothing is sent automatically.
            </small>
            {shown.length === 0 && (
              <p>
                No supplier with supporting evidence found for this selection.
              </p>
            )}
            {shown.map((lead) => {
              const saved = history.find(
                (h) => h.entry.supplier === lead.supplier && h.entry.contact,
              );
              const l = { ...lead, ...saved?.entry.contact };
              const correction = correctionFor(everything, l.supplier);
              const standing =
                (correction?.entry ?? l).registration?.status ?? "unchecked";
              return (
                <article key={l.supplier}>
                  <div className="bar">
                    <div className="line">
                      <b>{l.supplier}</b>
                      <em className={"registration " + standing}>
                        {registrationBadge[standing]}
                        {correction && " · set by you"}
                      </em>
                    </div>
                    <EditContact
                      lead={l}
                      source={saved?.entry.note}
                      save={onContact}
                    />
                  </div>
                  <small>
                    {memoryText(known.get(supplierKey(l.supplier)))}
                  </small>
                  <Registration
                    lead={l}
                    correction={correction}
                    save={onRegistration}
                  />
                  {l.matches.map((m, i) => (
                    <div key={i} className="match">
                      <em>
                        {m.basis === "shop"
                          ? "Shop type · ask first"
                          : m.basis === "model"
                            ? "Model listed"
                            : m.basis === "product"
                              ? "Product family"
                              : "Check fit"}
                      </em>{" "}
                      <a href={m.url} target="_blank" rel="noreferrer">
                        {items[m.line - 1].name} · {new URL(m.url).hostname}
                      </a>
                      <div>{m.listing}</div>
                      <p>{m.check}</p>
                    </div>
                  ))}
                  {draft(l)}
                  {!editing && (
                    <div className="line supplier-actions">
                      <button onClick={() => onLog(l.supplier)}>
                        Log reply
                      </button>
                      <button
                        className="channel"
                        onClick={() => onLog(l.supplier, true)}
                      >
                        Record price
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
