"use client";
import { useRef, useState } from "react";
import type { Inquiry } from "@/lib/pilot";
import { summary, draftInquiry, rankedLeads } from "@/lib/research";

import type { Research } from "@/lib/research";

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
}: {
  lead: Research["leads"][number];
  data: Research;
}) {
  const [lang, choose] = useState<"km" | "en">("km");
  const [message, notify] = useState("");
  const fields = useRef<HTMLDivElement>(null);
  const languages = ["km", "en"] as const;
  async function copy() {
    const t = fields.current?.querySelector<HTMLTextAreaElement>(
      "textarea:not([hidden])",
    );
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t.value);
      notify(lang === "km" ? "បានចម្លងហើយ។" : "Draft copied.");
    } catch {
      t.focus();
      t.select();
      notify(
        lang === "km"
          ? "សូមចម្លងអត្ថបទដែលបានជ្រើសរើស។"
          : "Copy the selected text manually.",
      );
    }
  }
  return (
    <details>
      <summary>សំណើសុំសម្រង់តម្លៃ · Supplier inquiry</summary>
      <div className="line" role="group" aria-label="ភាសា / Language">
        {languages.map((code) => (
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
      <div ref={fields}>
        {languages.map((code) => (
          <textarea
            rows={9}
            key={code}
            lang={code}
            aria-label={
              (code === "km" ? "សំណើសុំសម្រង់តម្លៃ · " : "Draft for ") +
              lead.supplier
            }
            hidden={code !== lang}
            defaultValue={draftInquiry(lead, data.items, code)}
            onChange={() => notify("")}
          />
        ))}
      </div>
      <div className="line">
        <button className="action" onClick={copy}>
          {lang === "km" ? "ចម្លងសារ" : "Copy draft"}
        </button>
        <span role="status">{message}</span>
      </div>
      <Pictures data={data} lines={lead.matches.map((m) => m.line)} />
      <small>
        {lang === "km"
          ? "សូមពិនិត្យសារ និងភ្ជាប់រូបភាពដោយខ្លួនឯង មុននឹងផ្ញើ។"
          : "Review the text and attach any images yourself before sending."}
      </small>
    </details>
  );
}

export default function ResearchPanel({
  view,
  request: r,
  onLog,
  editing,
}: {
  view: string;
  request: Inquiry;
  onLog: (supplier: string) => void;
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
            {shown.map((l) => (
              <article key={l.supplier}>
                <div className="bar">
                  <b>{l.supplier}</b>
                  <div className="line">
                    {l.telegram && (
                      <a
                        href={"https://t.me/" + l.telegram.slice(1)}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {l.telegram}
                      </a>
                    )}
                    {l.email && <a href={"mailto:" + l.email}>{l.email}</a>}
                  </div>
                </div>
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
                <Draft data={data} lead={l} key={r.reference + r.checkedAt} />
                {!editing && (
                  <button onClick={() => onLog(l.supplier)}>Log reply</button>
                )}
              </article>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
