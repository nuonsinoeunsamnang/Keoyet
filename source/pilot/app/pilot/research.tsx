"use client";
import { useState } from "react";
import type { Inquiry } from "@/lib/pilot";
import { summary, draftInquiry } from "@/lib/research";

export default function ResearchPanel({
  request: r,
  onLog,
  editing,
}: {
  request: Inquiry;
  onLog: (supplier: string) => void;
  editing: boolean;
}) {
  const data = r.research;
  const [line, setLine] = useState(0),
    [correct, setCorrect] = useState(false),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  if (!data && !r.queued) return null;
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
  const shown = leads.filter(
    (l) => !line || l.matches.some((m) => m.line === line),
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
            Saving clears old suggestions and queues a new search. Your supplier
            log stays intact.
          </p>
          <button disabled={busy} className="action">
            Save and research again
          </button>
        </form>
      ) : (
        items.map((i, n) => (
          <div className="part" key={n}>
            <b>{summary(i)}</b>
            <small>{i.evidence}</small>
            <p>{i.specs}</p>
            <details>
              <summary>Search terms</summary>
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
                  <a href={m.url} target="_blank" rel="noreferrer">
                    {items[m.line - 1].name} · {new URL(m.url).hostname}
                  </a>
                  <div>{m.listing}</div>
                  <p>{m.check}</p>
                </div>
              ))}
              <details>
                <summary>Review draft inquiry</summary>
                <textarea
                  rows={7}
                  aria-label={"Draft for " + l.supplier}
                  defaultValue={draftInquiry(l, items)}
                />
                <button
                  onClick={async (e) => {
                    const t = e.currentTarget
                      .previousElementSibling as HTMLTextAreaElement;
                    try {
                      await navigator.clipboard.writeText(t.value);
                      e.currentTarget?.blur();
                      setStatus("Draft copied.");
                    } catch {
                      t.select();
                      setStatus("Select and copy the draft manually.");
                    }
                  }}
                >
                  Copy draft
                </button>
              </details>
              {!editing && (
                <button onClick={() => onLog(l.supplier)}>Log reply</button>
              )}
            </article>
          ))}
        </>
      )}
    </div>
  );
}
