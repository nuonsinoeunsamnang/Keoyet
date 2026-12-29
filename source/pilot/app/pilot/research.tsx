"use client";
import { useState } from "react";
import type { Inquiry } from "@/lib/pilot";
import { summary, type Research } from "@/lib/research";

export function Pictures({ data, lines }: { data: Research; lines: number[] }) {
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

type Version = {
  id: number;
  replaced: string;
  suppliers: number;
  items: number;
};
// Every change keeps what it replaced, so the owner can always go back.
function Versions({
  reference,
  notify,
}: {
  reference: string;
  notify: (text: string) => void;
}) {
  const [list, show] = useState<Version[]>();
  async function load() {
    const got = await fetch("/api/pilot?versions=" + reference);
    if (got.ok) show(await got.json());
    else notify("Could not load earlier versions. Try again.");
  }
  async function restore(v: Version) {
    const saved = await fetch("/api/research", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, restore: v.id }),
    });
    notify(
      saved.ok
        ? "Earlier version is back. Refreshing the list…"
        : "Could not bring it back. Try again.",
    );
    if (saved.ok) load();
  }
  return (
    <details onToggle={(e) => e.currentTarget.open && load()}>
      <summary>Earlier versions</summary>
      {list?.map((v) => (
        <div className="bar" key={v.id}>
          <span>
            Until {new Date(v.replaced).toLocaleString()} · {v.items} items ·{" "}
            {v.suppliers} suppliers
          </span>
          <button onClick={() => restore(v)}>Bring back</button>
        </div>
      ))}
      {list?.length === 0 && <p>Nothing has changed yet.</p>}
    </details>
  );
}

// What the buyer wants. Suppliers for it are in the Suppliers step.
export default function ItemsPanel({ request: r }: { request: Inquiry }) {
  const data = r.research;
  const [correct, setCorrect] = useState(false),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  if (!data)
    return (
      <p>
        {r.queued
          ? "The next research run will list the items and find suppliers. You can add suppliers yourself at any time."
          : "No item list yet. You can still add suppliers yourself."}
      </p>
    );
  const { items, questions } = data;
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
      setStatus("Saved. The next research run will look for more suppliers.");
    } catch {
      setStatus("Could not save. Check the latest version and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sourcing">
      <div className="bar">
        <h3>Requested items · {items.length}</h3>
        {!r.queued && items.length > 0 && r.reference !== "EXAMPLE" && (
          <button onClick={() => setCorrect(!correct)}>
            {correct ? "Cancel" : "Edit items"}
          </button>
        )}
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
            Your suppliers and replies stay, and the next research run adds to
            them. Prices stay too, except for an item you reword.
          </p>
          <button disabled={busy} className="action">
            Save and find more suppliers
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
              {i.categories?.length ? <p>{i.categories.join(" · ")}</p> : null}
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
      {data.sources?.length ? (
        <details>
          <summary>Where research looked ({data.sources.length})</summary>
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
      {r.reference !== "EXAMPLE" && (
        <Versions reference={r.reference} notify={setStatus} />
      )}
      <div role="status">{status}</div>
    </div>
  );
}
